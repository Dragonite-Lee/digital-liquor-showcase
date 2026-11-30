import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { AppState, Platform } from 'react-native';

import { type Bottle, bottleFiles, syncable, useCellar } from '@/store';

import { accessToken, supabase } from './supabase';

/**
 * 진열장 계정 동기화. Apple·Google로 로그인한 사용자만 쓴다 (익명은 기기에만 저장).
 * - 병 정보: cellar_bottles 표 한 줄 = 병 하나 (Bottle 객체를 그대로 jsonb로)
 * - 이미지: cellar 저장소 {user_id}/{파일명 확장자만 .webp}. 올릴 때 WebP(품질 80%)로 줄이고,
 *   받을 때는 기기의 원래 파일명으로 저장한다 (expo-image는 내용으로 형식을 알아본다).
 * - 바뀐 병은 store의 dirty, 지운 병은 tombstones에 쌓였다가 몇 초 뒤 올라간다.
 * - 받을 때는 updatedAt이 더 새로운 쪽을 남긴다.
 */

const BUCKET = 'cellar';
const DIR = 'bottles';
const PUSH_DELAY = 2500;

const localFile = (name: string) => new File(Paths.document, DIR, name);
const contentType = (name: string) => (name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
/** 서버에 두는 이름: 확장자만 .webp */
const remoteName = (name: string) => `${name.replace(/\.(png|jpe?g)$/i, '')}.webp`;
const WEBP_QUALITY = 0.8;

/** WebP로 줄인 바이트. 실패하면 null (원본을 올린다) */
async function webpBytes(file: File): Promise<ArrayBuffer | null> {
  try {
    const image = await ImageManipulator.manipulate(file.uri).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress: WEBP_QUALITY });
    const out = new File(saved.uri);
    const bytes = await out.arrayBuffer();
    if (out.exists) out.delete();
    return bytes;
  } catch {
    return null;
  }
}

async function linkedUserId(): Promise<string | null> {
  if (!supabase || Platform.OS === 'web') return null;
  await accessToken();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user && !user.is_anonymous ? user.id : null;
}

let running: Promise<void> | null = null;
let again = false;

/** 지금 동기화한다 (받기 → 올리기). 이미 돌고 있으면 끝난 뒤 한 번 더. 실패해도 앱은 그대로. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        const uid = await linkedUserId();
        if (!uid) return;
        useCellar.getState().adoptUser(uid);
        await pull(uid);
        await push(uid);
      } while (again);
    } catch (e) {
      console.warn('[sync]', e instanceof Error ? e.message : e);
    } finally {
      running = null;
    }
  })();
  return running;
}

let started = false;

/** 앱 시작 때 한 번: 바뀐 병이 생기면 잠시 뒤 올리고, 앱으로 돌아올 때마다 받는다. */
export function startSync() {
  if (started || Platform.OS === 'web') return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  useCellar.subscribe((state, prev) => {
    if (state.dirty === prev.dirty && state.tombstones === prev.tombstones) return;
    if (!state.dirty.length && !state.tombstones.length) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => syncNow(), PUSH_DELAY);
  });
  AppState.addEventListener('change', (s) => {
    if (s === 'active') syncNow();
  });
  syncNow();
}

type Row = { id: string; data: Bottle | null; deleted: boolean; updated_at: string };

async function pull(uid: string) {
  const client = supabase!;
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from('cellar_bottles')
      .select('id,data,deleted,updated_at')
      .eq('user_id', uid)
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }

  const { bottles, dirty, tombstones } = useCellar.getState();
  const upserts: Bottle[] = [];
  const removed: string[] = [];
  const present: string[] = [];

  for (const row of rows) {
    const remoteAt = Date.parse(row.updated_at);
    const local = bottles.find((b) => b.id === row.id);
    const localAt = local?.updatedAt ?? 0;
    // 이 기기에서 더 나중에 바꿨거나 지운 병은 곧 올라갈 것이니 그대로 둔다
    if (tombstones.includes(row.id)) continue;
    if (local && dirty.includes(row.id) && localAt >= remoteAt) continue;

    if (row.deleted || !row.data) {
      if (local && localAt <= remoteAt) removed.push(row.id);
      continue;
    }
    if (local && localAt >= remoteAt) continue;

    const files = bottleFiles(row.data);
    if (!(await downloadMissing(uid, files))) continue; // 이미지를 못 받으면 다음 기회에
    present.push(...files);
    upserts.push({ ...row.data, updatedAt: remoteAt });
  }

  if (upserts.length || removed.length) useCellar.getState().applyRemote(upserts, removed);
  if (present.length) useCellar.getState().markSynced({ ids: [], tombstones: [], files: present });
}

async function downloadMissing(uid: string, files: string[]): Promise<boolean> {
  const missing = files.filter((f) => !localFile(f).exists);
  if (!missing.length) return true;
  const dir = new Directory(Paths.document, DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const bucket = supabase!.storage.from(BUCKET);
  // WebP로 올린 파일을 먼저 찾고, 없으면 원래 이름(압축 전에 올린 파일)으로
  const first = await bucket.createSignedUrls(
    missing.map((f) => `${uid}/${remoteName(f)}`),
    600,
  );
  if (first.error || !first.data) return false;
  const urls = new Map<string, string>();
  const retry: string[] = [];
  missing.forEach((f, i) => {
    const item = first.data[i];
    if (item?.signedUrl && !item.error) urls.set(f, item.signedUrl);
    else retry.push(f);
  });
  if (retry.length) {
    const second = await bucket.createSignedUrls(
      retry.map((f) => `${uid}/${f}`),
      600,
    );
    retry.forEach((f, i) => {
      const item = second.data?.[i];
      if (item?.signedUrl && !item.error) urls.set(f, item.signedUrl);
    });
  }
  if (urls.size < missing.length) return false;
  try {
    for (const [name, url] of urls) {
      await File.downloadFileAsync(url, localFile(name), { idempotent: true });
    }
    return true;
  } catch (e) {
    console.warn('[sync] download', e instanceof Error ? e.message : e);
    return false;
  }
}

async function push(uid: string) {
  const client = supabase!;
  const { bottles, dirty, tombstones, uploaded } = useCellar.getState();
  const sent = new Set(uploaded);
  const doneIds: string[] = [];
  const doneTombs: string[] = [];
  const files: string[] = [];

  for (const id of tombstones) {
    const { error } = await client
      .from('cellar_bottles')
      .upsert({ user_id: uid, id, data: null, deleted: true, updated_at: new Date().toISOString() });
    if (error) continue;
    // 그 병의 이미지 (파일명이 병 id로 시작한다)
    const listed = await client.storage.from(BUCKET).list(uid, { search: id, limit: 100 });
    const names = (listed.data ?? []).map((f) => f.name).filter((n) => n.startsWith(id));
    if (names.length) await client.storage.from(BUCKET).remove(names.map((n) => `${uid}/${n}`));
    doneTombs.push(id);
  }

  for (const id of dirty) {
    const bottle = bottles.find((b) => b.id === id);
    if (!bottle || !syncable(bottle)) {
      doneIds.push(id);
      continue;
    }
    try {
      for (const name of bottleFiles(bottle)) {
        if (sent.has(name)) continue;
        const file = localFile(name);
        if (!file.exists) continue;
        const webp = await webpBytes(file);
        const { error } = webp
          ? await client.storage
              .from(BUCKET)
              .upload(`${uid}/${remoteName(name)}`, webp, { contentType: 'image/webp', upsert: true })
          : await client.storage
              .from(BUCKET)
              .upload(`${uid}/${name}`, await file.arrayBuffer(), { contentType: contentType(name), upsert: true });
        if (error) throw error;
        sent.add(name);
        files.push(name);
      }
      const { error } = await client.from('cellar_bottles').upsert({
        user_id: uid,
        id,
        data: bottle,
        deleted: false,
        updated_at: new Date(bottle.updatedAt ?? bottle.createdAt).toISOString(),
      });
      if (error) throw error;
      doneIds.push(id);
    } catch (e) {
      console.warn('[sync] push', id, e instanceof Error ? e.message : e);
    }
  }

  if (doneIds.length || doneTombs.length || files.length) {
    useCellar.getState().markSynced({ ids: doneIds, tombstones: doneTombs, files });
  }
}
