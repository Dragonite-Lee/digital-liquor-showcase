// 인스타 자동 게시. 텔레그램·인스타·모델은 모두 가짜라 비용이 없고 실제로 올라가지 않는다.
import { deepStrictEqual as eq, ok, rejects } from 'node:assert/strict';

import { secretOk } from '../_shared/ig.ts';
import { type Deps, isDue, isPostDay, makeFlow } from '../ig-bot/flow.ts';
import { PublishError, publishCarousel } from '../ig-bot/instagram.ts';
import type { Post, Settings, Status, Store } from '../ig-bot/store.ts';
import { ACTIVE } from '../ig-bot/store.ts';
import type { Button } from '../ig-bot/telegram.ts';
import { buildCaption, chooseTheme, type Drink, pickGroup, toDrink } from '../ig-bot/writer.ts';
import { findBottle, fitComment, measure, printable, wrap } from '../ig-render/card.ts';

const DRINK: Drink = { name: '테일러 토니 10년', kind: '토니 포트', country: 'Portugal', shape: 'wine', intro: '소개', taste: '견과', pairing: '치즈', fact: '이야기', hintsTasted: ['어땠어요?'], hintsNew: ['기대는?'] };
const CHAT = -100, HER = 1, HIS = 2;

function memory(): Store & { posts: Post[]; s: Settings } {
  const posts: Post[] = [];
  const s: Settings = { chat_id: null, her_id: null, his_id: null };
  const now = () => new Date().toISOString();
  return {
    posts, s,
    settings: async () => ({ ...s }),
    saveSettings: async (p) => void Object.assign(s, p),
    get: async (id) => ({ ...posts.find((p) => p.id === id)! }),
    list: async (st) => posts.filter((p) => st.includes(p.status)).sort((a, b) => (a.approved_at ?? '').localeCompare(b.approved_at ?? '')).map((p) => ({ ...p })),
    recent: async (n) => [...posts].reverse().slice(0, n),
    insert: async (row) => {
      if (posts.some((p) => ACTIVE.includes(p.status))) return null;
      const p = { id: crypto.randomUUID(), status: 'photo', photo_file_id: null, art_path: null, her_comment: null, his_comment: null, her_tasted: null, his_tasted: null, her_prompt: null, his_prompt: null, name_prompt: null, caption_prompt: null, caption: null, slides: null, media_id: null, error: null, approved_at: null, posted_at: null, created_at: now(), updated_at: now(), ...row } as Post;
      posts.push(p);
      return { ...p };
    },
    update: async (id, patch, from, ready = []) => {
      const p = posts.find((x) => x.id === id);
      if (!p || !from.includes(p.status) || ready.some((k) => p[k] === null)) return null;
      Object.assign(p, patch, { updated_at: now() });
      return { ...p };
    },
  };
}

function rig(over: Partial<Deps> = {}) {
  const store = memory();
  const out: { id: number; text: string; buttons: Button[] }[] = [];
  const albums: string[][] = [], published: Post[] = [], drawn: string[] = [], cleaned: string[] = [];
  let n = 100;
  const send = async (_: number, text: string, b?: Button[][] | string) => {
    out.push({ id: ++n, text, buttons: Array.isArray(b) ? b.flat() : [] });
    return { message_id: n, chat: { id: CHAT, type: 'group' } };
  };
  const flow = makeFlow({
    store, code: 'abc123', say: send, ask: send,
    toast: async () => {}, album: async (_, p) => void albums.push(p),
    photo: async () => new Uint8Array([1]),
    recommend: async () => ({ drink: DRINK, theme: 'monet' }),
    readLabel: async (_, g) => g,
    draw: async (p) => (drawn.push(p.theme), 'art.jpg'),
    compose: async () => ['1', '2', '3', 'end'],
    publish: async (p) => (published.push(p), 'media1'),
    clean: async (id) => void cleaned.push(id),
    ...over,
  });
  const chat = { id: CHAT, type: 'group' };
  const text = (from: number, t: string, reply?: number, c = chat) => flow.update({ message: { message_id: ++n, chat: c, from: { id: from }, text: t, ...(reply ? { reply_to_message: { message_id: reply } } : {}) } });
  const photo = () => flow.update({ message: { message_id: ++n, chat, from: { id: HER }, photo: [{ file_id: 's', width: 1, height: 1 }, { file_id: 'big', width: 9, height: 9 }] } });
  const press = (from: number, label: string) => {
    const b = out.flatMap((o) => o.buttons).reverse().find((x) => x.text.includes(label));
    if (!b) throw new Error(`no button ${label}`);
    return flow.update({ callback_query: { id: 'q', from: { id: from }, data: b.callback_data, message: { message_id: 1, chat } } });
  };
  const prompt = (who: string) => out.filter((o) => o.text.startsWith(`✍️ ${who}`)).at(-1)!.id;
  const join = async () => { await text(HER, '/start@x_bot abc123'); await press(HER, 'Her'); await press(HIS, 'His'); };
  const toReview = async () => {
    await text(HER, '/new'); await photo();
    await press(HER, '마셔봤어요'); await press(HIS, '안 마셔봤어요');
    await text(HER, '달고 고소해', prompt('Her')); await text(HIS, '치즈랑 먹고 싶다', prompt('His'));
  };
  return { store, out, albums, published, drawn, cleaned, flow, text, photo, press, prompt, join, toReview };
}

Deno.test('추천부터 승인·게시까지 한 바퀴', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  const p = r.store.posts[0];
  eq(p.status, 'review');
  eq(p.photo_file_id, 'big');
  eq(r.albums, [['1', '2', '3', 'end']]);
  ok(!p.caption!.includes('기대평'));
  ok(p.caption!.includes('만 19세 이상'));
  await r.press(HIS, '승인');
  eq(p.status, 'approved');
  eq(r.published.length, 0);
  await r.flow.publishNext();
  eq(p.status, 'posted');
  eq(p.media_id, 'media1');
  await r.flow.publishNext();
  eq(r.published.length, 1);
});

Deno.test('승인 전에는 예약 시각이 와도 올리지 않는다', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  await r.flow.publishNext();
  eq(r.published.length, 0);
  eq(r.store.posts[0].status, 'review');
});

Deno.test('승인·지금 올리기를 동시에 여러 번 눌러도 한 번만 올라간다', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  await Promise.all([r.press(HER, '✅'), r.press(HIS, '✅')]);
  await Promise.all([r.press(HER, '지금 바로'), r.press(HIS, '지금 바로'), r.flow.publishNext()]);
  eq(r.published.length, 1);
});

Deno.test('두 코멘트가 동시에 와도 카드는 한 번만 만든다', async () => {
  let n = 0;
  const r = rig({ compose: async () => (n++, ['1', '2', '3', 'end']) });
  await r.join();
  await r.text(HER, '/new'); await r.photo();
  await r.press(HER, '마셔봤어요'); await r.press(HIS, '마셔봤어요');
  await Promise.all([r.text(HER, 'a', r.prompt('Her')), r.text(HIS, 'b', r.prompt('His'))]);
  eq(n, 1);
  eq(r.store.posts[0].status, 'review');
});

Deno.test('이미지는 게시되거나 버린 뒤에만 지운다', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  await r.press(HER, '✅');
  eq(r.cleaned, []);
  await r.flow.publishNext();
  const [p] = r.store.posts;
  eq([p.status, p.slides, p.art_path, r.cleaned], ['posted', null, null, [p.id]]);
  await r.toReview();
  await r.press(HER, '버리기');
  eq(r.cleaned.length, 2);
});

Deno.test('그리는 도중에 버린 글의 그림도 지운다', async () => {
  let release = () => {};
  const r = rig({ draw: () => new Promise((ok) => { release = () => ok('late.jpg'); }) });
  await r.join();
  await r.text(HER, '/new');
  const slow = r.photo();
  await new Promise((ok) => setTimeout(ok, 5));
  await r.text(HER, '/status');
  r.store.posts[0].status = 'dropped';
  release();
  await slow;
  eq(r.cleaned.length, 1);
});

Deno.test('게시에 실패하면 다시 올릴 수 있게 이미지를 남긴다', async () => {
  const r = rig({ publish: async () => { throw new PublishError('x'); } });
  await r.join();
  await r.toReview();
  await r.press(HER, '✅');
  await r.flow.publishNext();
  eq([r.store.posts[0].status, r.cleaned.length, r.store.posts[0].slides!.length], ['failed', 0, 4]);
});

Deno.test('지우기에 실패해도 게시는 성공이고, 다음 날 다시 지운다', async () => {
  let down = true, n = 0;
  const r = rig({ clean: async () => { if (down) throw new Error('storage'); n++; } });
  await r.join();
  await r.toReview();
  await r.press(HER, '✅');
  await r.flow.publishNext();
  eq(r.store.posts[0].status, 'posted');
  down = false;
  await r.flow.daily();
  await r.flow.daily();
  eq([n, r.store.posts[0].slides], [1, null]);
});

Deno.test('코드가 틀리거나 다른 방이면 아무것도 못 한다', async () => {
  const r = rig();
  await r.text(9, '/start wrong');
  eq(r.store.s.chat_id, null);
  await r.join();
  await r.text(9, '/new', undefined, { id: 777, type: 'group' });
  eq(r.store.posts.length, 0);
});

Deno.test('잡담은 코멘트로 들어가지 않는다', async () => {
  const r = rig();
  await r.join();
  await r.text(HER, '/new'); await r.photo();
  await r.press(HER, '마셔봤어요');
  await r.text(HER, '오늘 저녁 뭐 먹지');
  eq(r.store.posts[0].her_comment, null);
});

Deno.test('너무 긴 코멘트는 다시 묻고, 줄인 답장을 받는다', async () => {
  const r = rig();
  await r.join();
  await r.text(HER, '/new'); await r.photo();
  await r.press(HER, '마셔봤어요');
  await r.text(HER, '아주 긴 코멘트 '.repeat(60), r.prompt('Her'));
  eq(r.store.posts[0].her_comment, null);
  await r.text(HER, '짧게', r.out.at(-1)!.id);
  eq(r.store.posts[0].her_comment, '짧게');
});

Deno.test('사진 없이 하면 종류 이름으로 소개한다', async () => {
  let photo: unknown = 'x';
  const r = rig({ draw: async (_, b) => ((photo = b), 'a.jpg') });
  await r.join();
  await r.text(HER, '/new');
  await r.press(HER, '사진 없이');
  eq(photo, null);
  eq(r.store.posts[0].drink.name, '토니 포트');
  eq(r.store.posts[0].drink.generic, true);
});

Deno.test('‘사진 없이’를 잘못 눌러도 사진을 올리면 그 병으로 바뀌고 코멘트는 남는다', async () => {
  for (const stage of ['comment', 'review']) {
    const r = rig({ readLabel: async () => ({ ...DRINK, name: '진짜 병' }) });
    await r.join();
    await r.text(HER, '/new');
    await r.press(HER, '사진 없이');
    await r.press(HER, '마셔봤어요'); await r.press(HIS, '마셔봤어요');
    await r.text(HER, 'a', r.prompt('Her'));
    if (stage === 'review') await r.text(HIS, 'b', r.prompt('His'));
    const p = r.store.posts[0];
    eq(p.status, stage);
    await r.photo();
    eq([p.drink.name, p.drink.generic, p.photo_file_id, p.her_comment], ['진짜 병', undefined, 'big', 'a']);
    if (stage === 'comment') await r.text(HIS, 'b', r.prompt('His'));
    eq(p.status, 'review');
  }
});

Deno.test('사진으로 만든 글은 잡담 사진에 바뀌지 않는다', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  await r.photo();
  eq([r.store.posts[0].status, r.drawn.length], ['review', 1]);
});

Deno.test('사진을 바꾸기 전에 그리던 그림은 버린다', async () => {
  let release = () => {};
  const r = rig({ draw: (_, b) => (b ? Promise.resolve('new.jpg') : new Promise((ok) => { release = () => ok('old.jpg'); })) });
  await r.join();
  await r.text(HER, '/new');
  const slow = r.press(HER, '사진 없이');
  await new Promise((ok) => setTimeout(ok, 5));
  await r.photo();
  release();
  await slow;
  eq(r.store.posts[0].art_path, 'new.jpg');
});

Deno.test('미리보기에서 그림·코멘트·이름·본문을 고칠 수 있다', async () => {
  const r = rig();
  await r.join();
  await r.toReview();
  const p = r.store.posts[0];
  await r.press(HER, '다른 그림');
  eq(p.theme, 'vangogh');
  eq(p.status, 'review');
  await r.press(HER, 'Her 다시');
  eq(p.status, 'comment');
  await r.text(HER, '새 코멘트', r.prompt('Her'));
  eq([p.status, p.her_comment], ['review', '새 코멘트']);
  await r.press(HIS, '이름·나라');
  await r.text(HIS, '새 이름 / Spain', p.name_prompt!);
  eq([p.status, p.drink.name, p.drink.country], ['review', '새 이름', 'Spain']);
  await r.press(HIS, '본문 고치기');
  await r.text(HIS, '고친 본문', p.caption_prompt!);
  eq([p.status, p.caption], ['review', '고친 본문']);
});

Deno.test('그림이 실패하면 다시 그릴 수 있고, 코멘트는 남는다', async () => {
  let fail = true;
  const r = rig({ draw: async () => { if (fail) throw new Error('모델 오류'); return 'a.jpg'; } });
  await r.join();
  await r.toReview();
  eq(r.store.posts[0].status, 'comment');
  fail = false;
  await r.press(HER, '다시 그리기');
  eq(r.store.posts[0].status, 'review');
});

Deno.test('게시 실패는 저절로 다시 올리지 않고, 올라갔을 수 있으면 경고한다', async () => {
  let calls = 0;
  const r = rig({ publish: async () => { calls++; throw new PublishError('timeout', true); } });
  await r.join();
  await r.toReview();
  await r.press(HER, '✅');
  await r.flow.publishNext();
  await r.flow.publishNext();
  eq(calls, 1);
  eq(r.store.posts[0].status, 'failed');
  ok(r.out.some((o) => o.text.includes('이미 올라갔을 수도')));
});

Deno.test('매일 정오: 만드는 글이 없으면 추천하고, 게시 전날엔 재촉한다', async () => {
  const r = rig();
  await r.join();
  await r.flow.daily(new Date('2026-12-27T03:00:00Z'));
  eq(r.store.posts.length, 1);
  await r.flow.daily(new Date('2026-12-27T03:00:00Z')); // 일요일 → 내일이 월요일
  eq(r.store.posts.length, 1);
  ok(r.out.some((o) => o.text.includes('내일 저녁 8시')));
});

Deno.test('게시일은 한국 시간 월~금', () => {
  const days = [27, 28, 29, 30, 31].map((d) => isPostDay(new Date(`2026-12-${d}T11:00:00Z`)));
  eq(days, [false, true, true, true, true]);
  eq([1, 2, 3].map((d) => isPostDay(new Date(`2027-01-0${d}T11:00:00Z`))), [true, false, false]); // 금·토·일
  eq(isPostDay(new Date('2026-12-27T16:00:00Z')), true); // UTC 일요일 = 한국 월요일 새벽
});

Deno.test('매시간 불려도 한 주에 게시는 평일 20시 다섯 번, 확인은 평일 12시', () => {
  const start = Date.parse('2026-12-27T15:00:00Z'); // 한국 월요일 0시
  const at = (a: 'publish' | 'daily') => Array.from({ length: 168 }, (_, h) => h).filter((h) => isDue(a, new Date(start + h * 3600_000 + 4000)));
  eq(at('publish'), [20, 44, 68, 92, 116]);
  eq(at('daily'), [12, 36, 60, 84, 108]); // 토·일은 조용히
});

Deno.test('테마는 바로 전과 겹치지 않고, 좋아하는 계열이 약 70%', () => {
  for (let i = 0; i < 50; i++) ok(chooseTheme('monet', 'monet') !== 'monet');
  eq(chooseTheme('crayon', 'monet'), 'crayon');
  let fav = 0;
  for (let i = 0; i < 4000; i++) if (['포트와인', '데킬라', '피트 위스키', '말벡 와인'].includes(pickGroup())) fav++;
  ok(fav > 2600 && fav < 3000, String(fav));
});

Deno.test('글자: 이모지는 빼고, 줄은 상자를 넘지 않고, 줄바꿈은 지킨다', () => {
  eq(printable('좋아🍷 Rosé!'), '좋아 Rose!');
  const t = '아주긴단어'.repeat(20) + ' 그리고 다음 말';
  for (const l of wrap(t, 64, 680)) ok(measure(l, 64) <= 680, l);
  eq(fitComment('첫 줄\n둘째 줄')!.lines, ['첫 줄', '둘째 줄']);
  eq(fitComment('🍷'), null);
});

Deno.test('본문은 고정 문구 + 해시태그, 사진이 없으면 제품 이름을 쓰지 않는다', () => {
  eq(buildCaption({ ...DRINK, tags: ['피노 셰리', '#스페인와인', '호가술병'] }),
    '다 마신 술병, 그림으로 남겨요\n📱 App Store에서 ‘호가술병’ 검색\n\n만 19세 이상\n\n#호가술병 #피노셰리 #스페인와인');
  ok(!buildCaption({ ...DRINK, generic: true, tags: ['테일러'] }).includes('테일러'));
  ok(buildCaption(DRINK).includes('#토니포트')); // 예전에 만든 글에는 tags가 없다
});

Deno.test('병 찾기: 모서리 얼룩은 무시하고, 떨어진 뚜껑은 병에 넣는다', () => {
  const w = 160, h = 240, px = new Uint8Array(w * h * 4).fill(255);
  const fill = (x: number, y: number, ww: number, hh: number) => {
    for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) px.fill(60, (j * w + i) * 4, (j * w + i) * 4 + 3);
  };
  fill(50, 60, 60, 160); // 병
  fill(70, 30, 20, 25); // 밝은 띠로 끊긴 뚜껑
  fill(0, 0, 7, 9); // 왼쪽 위 얼룩
  fill(150, 232, 10, 8); // 오른쪽 아래 얼룩
  const b = findBottle(px, w, h, w, h);
  eq([b.x, b.y, b.w, b.h], [50, 30, 60, 190]);
});

Deno.test('추천 답이 모자라면 거른다', () => {
  let threw = false;
  try { toDrink({ name: 'x' }); } catch { threw = true; }
  ok(threw);
});

Deno.test('비밀값이 없거나 다르면 막는다', () => {
  eq([secretOk(null, 'a'), secretOk('', ''), secretOk('b', 'a'), secretOk('a', undefined), secretOk('a', 'a')], [false, false, false, false, true]);
});

function fakeGraph(handler: (method: string, path: string, p: URLSearchParams) => unknown) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (u: string, init: RequestInit) => {
    const url = new URL(u);
    const p = init.method === 'GET' ? url.searchParams : (init.body as URLSearchParams);
    const body = handler(init.method!, url.pathname.replace(/^\/v[\d.]+\//, ''), p) as Record<string, unknown>;
    return new Response(JSON.stringify(body), { status: body.error ? 400 : 200 });
  }) as typeof fetch;
  return () => (globalThis.fetch = original);
}

Deno.test('인스타: 이미지 4장 → 묶음(AI 표시) → 처리 대기 → 게시', async () => {
  const log: string[] = [];
  let polls = 0;
  const restore = fakeGraph((m, path, p) => {
    log.push(`${m} ${path} ${p.get('media_type') ?? ''}`.trim());
    if (path.endsWith('assigned_instagram_accounts')) return { data: [{ id: '7', username: 'rest_in_bottle' }] };
    if (p.get('is_carousel_item')) { eq(p.get('is_ai_generated'), null); return { id: `c${log.length}` }; }
    if (p.get('media_type') === 'CAROUSEL') { eq(p.get('children')!.split(',').length, 4); eq(p.get('is_ai_generated'), 'true'); return { id: 'box' }; }
    if (path === 'box') return { status_code: polls++ ? 'FINISHED' : 'IN_PROGRESS' };
    if (path === '7/media_publish') { eq(p.get('creation_id'), 'box'); return { id: 'done' }; }
    return { error: { message: 'unexpected' } };
  });
  try { eq(await publishCarousel(['a', 'b', 'c', 'd'], '글', async () => {}), 'done'); } finally { restore(); }
  eq(log.at(-1), 'POST 7/media_publish');
});

Deno.test('인스타: 이미지 처리가 실패하면 게시하지 않는다', async () => {
  const restore = fakeGraph((_, path) => path.endsWith('accounts') ? { data: [{ id: '7', username: 'rest_in_bottle' }] } : path === 'x' ? { status_code: 'ERROR' } : path.endsWith('media_publish') ? { error: { message: '게시되면 안 됨' } } : { id: 'x' });
  try { await rejects(() => publishCarousel(['a'], '글', async () => {}), (e: PublishError) => !e.maybePublished && /ERROR/.test(e.message)); } finally { restore(); }
});
export type _S = Status;
