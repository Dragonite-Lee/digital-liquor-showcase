// 인스타 자동 게시 봇. 안내: docs/IG_AUTOPOST.md
// 부르는 곳: 텔레그램 웹훅, 예약 작업(pg_cron), 설치 스크립트. 모두 IG_SECRET으로 확인한다.
import { adminClient } from '../_shared/admin.ts';
import { base64ToBytes, bytesToBase64, json } from '../_shared/http.ts';
import { BUCKET, secretOk } from '../_shared/ig.ts';
import { DEFAULT_STYLES } from '../illustrate-bottle/prompts.ts';
import { ProviderError, providerFor } from '../illustrate-bottle/providers/index.ts';
import { isDue, makeFlow } from './flow.ts';
import { account, publishCarousel } from './instagram.ts';
import { dbStore, type Post } from './store.ts';
import { ask, downloadPhoto, say, tg } from './telegram.ts';
import { readLabel, recommend } from './writer.ts';

// deno-lint-ignore no-explicit-any
declare const EdgeRuntime: any;

const ASSETS = new Set(['base-bottle.jpg', 'base-her.jpg', 'base-his.jpg', 'end.jpg', 'shinyareu-b.ttf', 'resvg-2.6.2.wasm', 'mozjpeg-1.6.0.wasm']);
const KEEP = 'Reminder: exactly one bottle, upright and fully visible, on a flat plain pure white background with nothing else.';
const BLANK =
  'IMPORTANT: the uploaded image is only a rough shape guide, not a real product. Paint a natural, realistic looking bottle of that type. ' +
  'The label must be completely blank: no text, no letters, no logo, no brand, no emblem.';

function build() {
  const admin = adminClient();
  if (!admin) throw new Error('server not configured');
  const files = admin.storage.from(BUCKET);
  const secret = Deno.env.get('IG_SECRET')!;
  const base = Deno.env.get('SUPABASE_URL')!;
  const url = (path: string) => files.getPublicUrl(path).data.publicUrl;
  const store = dbStore(admin);

  async function render(job: Record<string, unknown>) {
    let last = '';
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(`${base}/functions/v1/ig-render`, {
          method: 'POST',
          headers: { 'x-ig-secret': secret, 'content-type': 'application/json' },
          body: JSON.stringify(job),
        });
        if (res.ok) return void (await res.body?.cancel());
        last = `${res.status} ${(await res.text()).slice(0, 200)}`;
      } catch (e) {
        last = String(e);
      }
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
    throw new Error(`카드 그리기 실패: ${last}`);
  }

  const flow = makeFlow({
    store,
    code: secret.slice(0, 6),
    say,
    ask,
    // 오래된 버튼은 응답할 수 없다. 흐름을 막지 않는다.
    toast: (id, text) => tg('answerCallbackQuery', { callback_query_id: id, ...(text ? { text } : {}) }).catch(() => {}),
    album: (chat, paths) => tg('sendMediaGroup', { chat_id: chat, media: paths.map((p) => ({ type: 'photo', media: url(p) })) }),
    photo: downloadPhoto,
    recommend,
    readLabel: (bytes, guess) => readLabel(bytesToBase64(bytes), guess),
    async draw(post: Post, photo) {
      // 새 그림마다 새 경로: 텔레그램·인스타가 예전 그림을 기억해 두지 않게
      const dir = `${post.id}/${crypto.randomUUID()}`;
      let image: string;
      if (photo) image = bytesToBase64(photo);
      else {
        await render({ kind: 'shape', shape: post.drink.shape, to: `${dir}/shape.jpg` });
        const { data, error } = await files.download(`${dir}/shape.jpg`);
        if (error || !data) throw new Error('밑그림을 읽지 못했어요');
        image = bytesToBase64(new Uint8Array(await data.arrayBuffer()));
      }
      const style = Deno.env.get(`PROMPT_${post.theme.toUpperCase()}`) ?? DEFAULT_STYLES[post.theme];
      const prompt = [style, KEEP, photo ? '' : `${BLANK} The drink is: ${post.drink.kind}.`].join(' ');
      let art;
      try {
        art = await providerFor(post.theme).generate({ image, mediaType: 'image/jpeg', prompt });
      } catch (e) {
        if (e instanceof ProviderError && e.code === 'flagged') throw new Error('그림 모델이 이 사진을 거부했어요. 다시 그리거나 다른 술로 해 주세요.');
        throw e;
      }
      const raw = `${dir}/raw`;
      const { error } = await files.upload(raw, base64ToBytes(art.image), { contentType: 'image/png' });
      if (error) throw new Error(`그림 저장 실패: ${error.message}`);
      await render({ kind: 'art', from: raw, to: `${dir}/art.jpg` });
      await files.remove([raw, `${dir}/shape.jpg`]);
      return `${dir}/art.jpg`;
    },
    async compose(p) {
      const dir = `${p.id}/${crypto.randomUUID()}`;
      await Promise.all([
        render({ kind: 'bottle', art: p.art_path, name: p.drink.name, country: p.drink.country, to: `${dir}/1.jpg` }),
        render({ kind: 'her', text: p.her_comment, to: `${dir}/2.jpg` }),
        render({ kind: 'his', text: p.his_comment, to: `${dir}/3.jpg` }),
      ]);
      return [`${dir}/1.jpg`, `${dir}/2.jpg`, `${dir}/3.jpg`, 'assets/end.jpg'];
    },
    publish: (p) => publishCarousel(p.slides!.map(url), p.caption!),
    async clean(id) {
      // 글 폴더(uuid)만 지운다. 카드 재료가 있는 assets/는 건드리지 않는다.
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad post id');
      const ls = async (path: string) => {
        const { data, error } = await files.list(path, { limit: 1000 });
        if (error) throw new Error(`list: ${error.message}`);
        return data.map((f) => `${path}/${f.name}`);
      };
      const paths = (await Promise.all((await ls(id)).map(ls))).flat();
      if (!paths.length) return;
      const { error } = await files.remove(paths);
      if (error) throw new Error(`remove: ${error.message}`);
    },
  });

  async function setup() {
    const ig = await account();
    const { error } = await admin!.rpc('ig_install_cron', { p_url: `${base}/functions/v1/ig-bot`, p_secret: secret });
    if (error) throw new Error(`cron: ${error.message}`);
    await tg('setMyCommands', { commands: [{ command: 'new', description: '새 술 추천받기' }, { command: 'status', description: '진행 상황 보기' }, { command: 'start', description: 'Her·His 정하기' }] });
    await tg('setWebhook', { url: `${base}/functions/v1/ig-bot`, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
    const bot = await tg('getMe');
    return { instagram: ig.username, bot: bot.username, connected: (await store.settings()).chat_id !== null };
  }

  return { flow, setup, files };
}

/** 응답을 먼저 보내고 뒤에서 일한다 (텔레그램이 같은 메시지를 다시 보내지 않게) */
function later(work: Promise<unknown>): Response {
  EdgeRuntime.waitUntil(work.catch((e) => console.error('[ig-bot]', e instanceof Error ? e.message : e)));
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const telegram = req.headers.get('x-telegram-bot-api-secret-token');
  if (!secretOk(telegram ?? req.headers.get('x-ig-secret'))) return json({ error: 'forbidden' }, 403);
  try {
    const app = build();
    if (telegram) return later(app.flow.update(await req.json()));

    const asset = new URL(req.url).searchParams.get('asset');
    if (asset) {
      if (!ASSETS.has(asset)) return json({ error: 'unknown asset' }, 400);
      const type = asset.endsWith('.jpg') ? 'image/jpeg' : asset.endsWith('.wasm') ? 'application/wasm' : 'font/ttf';
      const { error } = await app.files.upload(`assets/${asset}`, await req.arrayBuffer(), { contentType: type, upsert: true });
      return error ? json({ error: error.message }, 500) : json({ ok: true });
    }
    const { action } = await req.json();
    if ((action === 'publish' || action === 'daily') && !isDue(action, new Date())) return json({ ok: true, skipped: true });
    if (action === 'publish') return later(app.flow.publishNext());
    if (action === 'daily') return later(app.flow.daily());
    if (action === 'setup') return json(await app.setup());
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('[ig-bot]', message);
    return json({ error: message }, 500);
  }
});
