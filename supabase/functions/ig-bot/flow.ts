// 게시물 하나가 지나가는 길:
// 추천 → 사진(또는 사진 없이) → 두 사람 코멘트 + 그림 → 미리보기 → 승인 → 월·수·금 20시 게시
import { fitComment, printable } from '../ig-render/card.ts';
import { PublishError } from './instagram.ts';
import type { Button, Msg, Update } from './telegram.ts';
import { ACTIVE, type Post, type Store } from './store.ts';
import { buildCaption, chooseTheme, type Drink, nextTheme, pickGroup, THEME_KO, type Theme } from './writer.ts';

type Who = 'her' | 'his';
const KO: Record<Who, string> = { her: 'Her', his: 'His' };

export type Deps = {
  store: Store;
  code: string;
  say(chat: number, text: string, buttons?: Button[][]): Promise<Msg>;
  ask(chat: number, text: string, placeholder: string): Promise<Msg>;
  toast(id: string, text?: string): Promise<unknown>;
  album(chat: number, paths: string[]): Promise<unknown>;
  photo(fileId: string): Promise<Uint8Array>;
  recommend(group: string, recent: string[]): Promise<{ drink: Drink; theme: unknown }>;
  readLabel(photo: Uint8Array, guess: Drink): Promise<Drink | null>;
  /** 그림을 그려 저장하고 경로를 돌려준다. photo가 null이면 라벨 없는 병 */
  draw(post: Post, photo: Uint8Array | null): Promise<string>;
  /** 카드 4장을 만들고 경로를 돌려준다 */
  compose(post: Post): Promise<string[]>;
  publish(post: Post): Promise<string>;
  /** 이 글의 이미지를 저장소에서 모두 지운다 */
  clean(id: string): Promise<void>;
};

const btn = (text: string, action: string, id: string): Button => ({ text, callback_data: `${action}:${id}` });
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export function drinkCard(d: Drink): string {
  return [`🍾 ${d.generic ? d.kind : d.name} (${d.country})`, d.intro, `👅 ${d.taste}`, `🧀 ${d.pairing}`, `💬 ${d.fact}`].filter((l) => l.trim().length > 3).join('\n\n');
}

/** 한국 날짜 기준, days일 뒤가 게시일(월·수·금)인지 */
export function isPostDay(now: Date, days = 0): boolean {
  const day = new Date(now.getTime() + 9 * 3600_000 + days * 86400_000).getUTCDay();
  return day === 1 || day === 3 || day === 5;
}

/** 예약 작업은 매시 정각에 부르고, 실제로 할지는 한국 시각으로 여기서 정한다 (DB 시간대 설정에 기대지 않는다) */
export function isDue(action: 'publish' | 'daily', now: Date): boolean {
  const hour = new Date(now.getTime() + 9 * 3600_000).getUTCHours();
  return action === 'publish' ? hour === 20 && isPostDay(now) : hour === 12;
}

export function makeFlow(d: Deps) {
  const { store } = d;

  async function startNew(chat: number, auto = false) {
    const [busy] = await store.list(ACTIVE);
    if (busy) {
      if (!auto) await remind(chat, busy);
      return;
    }
    if (!auto) await d.say(chat, '술을 고르고 있어요. 잠시만요 🍷');
    const recent = await store.recent(40);
    const { drink, theme } = await d.recommend(pickGroup(), recent.map((p) => p.drink.name));
    const post = await store.insert({ drink, theme: chooseTheme(theme, recent[0]?.theme ?? null) });
    if (post) await askPhoto(chat, post);
  }

  const askPhoto = (chat: number, p: Post) =>
    d.say(
      chat,
      `오늘의 술이에요!\n\n${drinkCard(p.drink)}\n\n📷 직접 찍은 병 사진을 이 방에 올려 주세요. 다른 술 사진이어도 라벨을 읽어서 맞춰 드려요.\n(검색한 사진은 저작권 문제가 있어서 안 돼요)`,
      [[btn('🔄 다른 술로', 'swap', p.id)], [btn(`🖍 사진 없이 “${p.drink.kind}”(으)로`, 'nophoto', p.id)]],
    );

  const askTasted = (chat: number, p: Post) =>
    d.say(chat, `각자 눌러 주세요. ${p.drink.generic ? p.drink.kind : p.drink.name}, 마셔봤어요?`, [
      [btn('🥃 마셔봤어요', 'tasted', p.id), btn('👀 안 마셔봤어요', 'fresh', p.id)],
    ]);

  async function askComment(chat: number, p: Post, who: Who) {
    const tasted = p[`${who}_tasted`] !== false;
    const hints = (tasted ? p.drink.hintsTasted : p.drink.hintsNew).map((h) => `· ${h}`).join('\n');
    const m = await d.ask(
      chat,
      `✍️ ${KO[who]} Comment\n이 메시지에 답장으로 써 주세요. (100자 안팎, 6줄까지)\n` +
        (tasted ? '' : '아직 안 마셔봤으니 “이럴 것 같다”는 기대평으로요!\n') +
        (hints ? `\n${hints}` : ''),
      tasted ? '마셔본 느낌을 적어 주세요' : '어떤 맛일 것 같아요?',
    );
    await store.update(p.id, { [`${who}_prompt`]: m.message_id }, ['comment']);
  }

  async function draw(chat: number, p: Post, bytes: Uint8Array | null) {
    try {
      const art = await d.draw(p, bytes);
      // 그리는 사이 테마나 사진을 바꾸거나 버렸으면 이 그림은 쓰지 않는다
      const now = await store.get(p.id);
      if (now?.status === 'dropped') return void (await d.clean(p.id).catch((e) => console.error('[ig clean]', errText(e))));
      if (!now || now.theme !== p.theme || now.photo_file_id !== p.photo_file_id) return;
      if (await store.update(p.id, { art_path: art }, ['comment'])) await tryCompose(chat, p.id);
    } catch (e) {
      console.error('[ig draw]', errText(e));
      await d.say(chat, `그림을 못 그렸어요.\n${errText(e)}`, [[btn('🎨 다시 그리기', 'redraw', p.id), btn('🗑 버리기', 'drop', p.id)]]);
    }
  }

  /** 그림과 코멘트 2개가 다 모였으면 카드를 만들어 보여 준다 */
  async function tryCompose(chat: number, id: string) {
    const p = await store.update(id, { status: 'composing' }, ['comment'], ['art_path', 'her_comment', 'his_comment']);
    if (!p) return;
    try {
      const slides = await d.compose(p);
      const caption = p.caption ?? buildCaption(p.drink);
      const done = await store.update(id, { status: 'review', slides, caption }, ['composing']);
      if (done) await preview(chat, done);
    } catch (e) {
      console.error('[ig compose]', errText(e));
      await store.update(id, { status: 'comment' }, ['composing']);
      await d.say(chat, `카드를 못 만들었어요.\n${errText(e)}`, [[btn('🔁 다시 만들기', 'compose', id), btn('🗑 버리기', 'drop', id)]]);
    }
  }

  async function preview(chat: number, p: Post) {
    await d.album(chat, p.slides!);
    await d.say(chat, `미리보기예요 (${THEME_KO[p.theme]})\n\n——— 본문 ———\n${p.caption}\n————————\n\n술 정보와 그림 속 라벨이 맞는지 한 번 봐 주세요. 둘 중 한 분이 승인하면 돼요.`, [
      [btn('✅ 승인', 'ok', p.id)],
      [btn('🎨 다른 그림으로', 'art', p.id), btn('📝 본문 고치기', 'cap', p.id)],
      [btn('✏️ Her 다시', 'her', p.id), btn('✏️ His 다시', 'his', p.id)],
      [btn('🏷 이름·나라', 'name', p.id), btn('🗑 버리기', 'drop', p.id)],
    ]);
  }

  /** 멈춰 있는 글이 무엇을 기다리는지 알려 준다 */
  async function remind(chat: number, p: Post) {
    if (p.status === 'photo') return void (await askPhoto(chat, p));
    if (p.status === 'review') return void (await preview(chat, p));
    if (p.status === 'composing') {
      // 함수가 도중에 끊겼을 때를 대비해 5분 넘게 멈춰 있으면 되살린다
      if (Date.now() - Date.parse(p.updated_at) > 300_000 && (await store.update(p.id, { status: 'comment' }, ['composing']))) await tryCompose(chat, p.id);
      else await d.say(chat, '카드를 만들고 있어요. 조금만 기다려 주세요.');
      return;
    }
    const missing = (['her', 'his'] as Who[]).filter((w) => !p[`${w}_comment`]);
    if (missing.length) {
      await d.say(chat, `“${p.drink.name}” 글이 ${missing.map((w) => `${KO[w]} 코멘트`).join(', ')}를 기다리고 있어요.`);
      for (const w of missing) if (p[`${w}_tasted`] !== null) await askComment(chat, p, w);
      if (missing.some((w) => p[`${w}_tasted`] === null)) await askTasted(chat, p);
    } else if (!p.art_path) {
      await d.say(chat, '그림을 그리는 중이에요. 몇 분이 지나도 안 오면 다시 그려 주세요.', [[btn('🎨 다시 그리기', 'redraw', p.id), btn('🗑 버리기', 'drop', p.id)]]);
    } else await tryCompose(chat, p.id);
  }

  async function onPhoto(chat: number, m: Msg) {
    // ‘사진 없이’로 시작한 글은 나중에라도 사진을 올리면 그 병으로 바꾼다
    const [p] = (await store.list(ACTIVE)).filter((x) => x.status === 'photo' || x.drink.generic);
    if (!p) return;
    if (p.status === 'composing') return void (await d.say(chat, '카드를 만드는 중이에요. 미리보기가 오면 사진을 다시 올려 주세요.'));
    const late = p.status !== 'photo';
    if (late) await d.say(chat, '사진 받았어요. 이 병으로 바꿀게요 📷');
    const file = m.photo!.at(-1)!.file_id;
    const bytes = await d.photo(file);
    const drink = await d.readLabel(bytes, p.drink);
    if (!drink) return void (await d.say(chat, '사진에서 술병을 못 찾았어요. 병이 잘 보이게 다시 찍어 주세요.'));
    const next = await store.update(p.id, { status: 'comment', photo_file_id: file, drink, art_path: null, caption: null }, late ? ['comment', 'review'] : ['photo']);
    if (!next) return void (late && (await d.say(chat, '방금 다른 작업이 끝나서 못 바꿨어요. 사진을 한 번 더 올려 주세요.')));
    await d.say(chat, `${drinkCard(drink)}\n\n${THEME_KO[next.theme]} 그림을 그리기 시작했어요 🎨`);
    // 이미 물어본 사람에게는 다시 묻지 않는다
    if (next.her_tasted === null || next.his_tasted === null) await askTasted(chat, next);
    await draw(chat, next, bytes);
  }

  async function onReply(chat: number, m: Msg) {
    const to = m.reply_to_message!.message_id;
    const text = (m.text ?? '').trim();
    if (!text) return;
    const [p] = await store.list(['comment', 'review']);
    if (!p) return;
    for (const who of ['her', 'his'] as Who[]) {
      if (p[`${who}_prompt`] !== to || p.status !== 'comment') continue;
      const fit = fitComment(text);
      if (!fit) {
        const again = await d.ask(chat, `카드에 다 안 들어가요 (${[...printable(text)].length}자). 줄여서 이 메시지에 답장해 주세요.`, '조금 더 짧게');
        await store.update(p.id, { [`${who}_prompt`]: again.message_id }, ['comment']);
        return;
      }
      const next = await store.update(p.id, { [`${who}_comment`]: printable(text), [`${who}_prompt`]: null }, ['comment']);
      if (!next) return;
      const waiting = !next.her_comment ? 'Her 코멘트' : !next.his_comment ? 'His 코멘트' : !next.art_path ? '그림' : null;
      await d.say(chat, `${KO[who]} 코멘트 받았어요 👍${waiting ? ` 이제 ${waiting}만 기다리면 돼요.` : ' 카드를 만들게요.'}`);
      return void (await tryCompose(chat, p.id));
    }
    if (m.reply_to_message!.from?.is_bot && m.reply_to_message!.text?.startsWith('✍️')) {
      return void (await d.say(chat, '예전 메시지에 답장하셨어요. 가장 최근 ✍️ 메시지에 답장해 주세요. 안 보이면 /status'));
    }
    if (p.status !== 'review') return;
    if (p.caption_prompt === to) {
      const next = await store.update(p.id, { caption: text.slice(0, 2200), caption_prompt: null }, ['review']);
      if (!next) return;
      await d.say(chat, '본문 바꿨어요 👍 미리보기를 다시 보낼게요.');
      await preview(chat, next);
    } else if (p.name_prompt === to) {
      const [name, country] = text.split('/').map((s) => printable(s).replace(/\n/g, ' ').trim());
      if (!name || !country) return void (await d.say(chat, '“이름 / 영어 나라” 모양으로 같은 메시지에 다시 답장해 주세요. 예: 테일러 토니 10년 / Portugal'));
      const next = await store.update(p.id, { status: 'comment', name_prompt: null, drink: { ...p.drink, name: name.slice(0, 40), country: country.slice(0, 24) } }, ['review']);
      if (next) await tryCompose(chat, p.id);
    }
  }

  async function onButton(q: NonNullable<Update['callback_query']>, chat: number) {
    const [action, id] = (q.data ?? '').split(':');
    const s = await store.settings();
    if (action === 'iam') {
      const who = id as Who;
      await store.saveSettings(who === 'her' ? { her_id: q.from.id } : { his_id: q.from.id });
      await d.toast(q.id, `${KO[who]}로 기억할게요`);
      const now = await store.settings();
      if (now.her_id && now.his_id) await d.say(chat, '준비 끝! /new 를 보내면 첫 술을 골라 드려요.');
      return;
    }
    await d.toast(q.id);
    const p = await store.get(id);
    if (!p) return;

    switch (action) {
      case 'swap':
        if (await store.update(id, { status: 'dropped' }, ['photo'])) await startNew(chat);
        return;
      case 'nophoto': {
        // 브랜드 병이 없으니 종류 이름으로 소개한다
        const next = await store.update(id, { status: 'comment', drink: { ...p.drink, name: p.drink.kind, generic: true } }, ['photo']);
        if (!next) return;
        await d.say(chat, `라벨 없는 병으로 그릴게요 (${THEME_KO[next.theme]}) 🎨\n잘못 누르셨으면 병 사진을 올려 주세요. 그 병으로 바꿔 드려요.`);
        await askTasted(chat, next);
        return void (await draw(chat, next, null));
      }
      case 'tasted':
      case 'fresh': {
        const mine = ([['her', s.her_id], ['his', s.his_id]] as [Who, number | null][]).filter(([, uid]) => uid === q.from.id).map(([w]) => w);
        if (!mine.length) return void (await d.say(chat, '누구인지 아직 몰라요. /start 를 보내고 Her·His를 골라 주세요.'));
        // 한 사람이 둘 다 맡았으면(시험용) 아직 안 쓴 쪽부터
        const who = mine.find((w) => !p[`${w}_comment`]) ?? mine[0];
        if (p[`${who}_comment`]) return;
        // 같은 버튼을 또 눌렀으면 답장 메시지를 새로 만들지 않는다
        if (p[`${who}_prompt`] && p[`${who}_tasted`] === (action === 'tasted')) return;
        const next = await store.update(id, { [`${who}_tasted`]: action === 'tasted' }, ['comment']);
        if (next) await askComment(chat, next, who);
        return;
      }
      case 'her':
      case 'his': {
        const next = await store.update(id, { status: 'comment', [`${action}_comment`]: null }, ['review']);
        if (next) await askComment(chat, next, action);
        return;
      }
      case 'art':
      case 'redraw': {
        const theme: Theme = action === 'art' ? nextTheme(p.theme) : p.theme;
        const next = await store.update(id, { status: 'comment', art_path: null, theme }, action === 'art' ? ['review'] : ['comment']);
        if (!next) return;
        await d.say(chat, `${THEME_KO[theme]} 그림으로 다시 그릴게요 🎨`);
        return void (await draw(chat, next, next.photo_file_id ? await d.photo(next.photo_file_id) : null));
      }
      case 'compose':
        return void (await tryCompose(chat, id));
      case 'cap': {
        if (p.status !== 'review') return;
        await d.say(chat, p.caption!);
        const m = await d.ask(chat, '위 본문을 복사해서 고친 뒤, 이 메시지에 답장으로 전체를 보내 주세요.', '새 본문 전체');
        return void (await store.update(id, { caption_prompt: m.message_id }, ['review']));
      }
      case 'name': {
        if (p.status !== 'review') return;
        const m = await d.ask(chat, `지금: ${p.drink.name} / ${p.drink.country}\n같은 모양으로 답장해 주세요.`, '이름 / 영어 나라');
        return void (await store.update(id, { name_prompt: m.message_id }, ['review']));
      }
      case 'ok': {
        const next = await store.update(id, { status: 'approved', approved_at: new Date().toISOString() }, ['review']);
        if (!next) return;
        const n = (await store.list(['approved'])).length;
        await d.say(chat, `승인했어요 ✅ 월·수·금 저녁 8시에 차례대로 올라가요. (대기 ${n}개)`, [
          [btn('🚀 지금 바로 올리기', 'now', id), btn('↩️ 승인 취소', 'undo', id)],
        ]);
        return;
      }
      case 'undo': {
        if ((await store.list(ACTIVE)).length) return void (await d.say(chat, '만드는 중인 글이 있어서 지금은 되돌릴 수 없어요. 그 글을 먼저 마무리해 주세요.'));
        const next = await store.update(id, { status: 'review', approved_at: null }, ['approved']);
        if (next) await preview(chat, next);
        return;
      }
      case 'now':
        return void (await publish(chat, id, ['approved']));
      case 'retry':
        return void (await publish(chat, id, ['failed']));
      case 'drop': {
        const gone = await store.update(id, { status: 'dropped' }, [...ACTIVE, 'approved', 'failed']);
        if (!gone) return;
        await d.say(chat, '버렸어요. 새 술은 /new');
        return void (await clean(gone));
      }
    }
  }

  async function publish(chat: number, id: string, from: ('approved' | 'failed')[]) {
    const p = await store.update(id, { status: 'publishing', error: null }, from);
    if (!p) return;
    let media: string;
    try {
      media = await d.publish(p);
    } catch (e) {
      const maybe = e instanceof PublishError && e.maybePublished;
      console.error('[ig publish]', errText(e));
      await store.update(id, { status: 'failed', error: errText(e) }, ['publishing']);
      return void (await d.say(
        chat,
        `“${p.drink.name}” 게시에 실패했어요.\n${errText(e)}${maybe ? '\n\n⚠️ 이미 올라갔을 수도 있으니 인스타를 먼저 확인하고 눌러 주세요.' : ''}`,
        [[btn('🔁 다시 올리기', 'retry', id), btn('🗑 버리기', 'drop', id)]],
      ));
    }
    const posted = await store.update(id, { status: 'posted', media_id: media, posted_at: new Date().toISOString() }, ['publishing']);
    await d.say(chat, `“${p.drink.name}” 인스타에 올라갔어요 🎉`);
    if (posted) await clean(posted);
  }

  /**
   * 끝난 글의 이미지를 지운다. 인스타와 텔레그램은 자기 서버에 복사해 두므로 원본은 필요 없다.
   * 실패해도 게시와는 상관없으니 알리지 않고, 매일 확인할 때 다시 지운다.
   */
  async function clean(p: Post) {
    if (!p.art_path && !p.slides) return;
    try {
      await d.clean(p.id);
      await store.update(p.id, { art_path: null, slides: null }, ['posted', 'dropped']);
    } catch (e) {
      console.error('[ig clean]', errText(e));
    }
  }

  async function onMessage(m: Msg) {
    const chat = m.chat.id;
    const s = await store.settings();
    const command = m.text?.match(/^\/(\w+)(?:@\w+)?(?:\s+(\S+))?/);
    if (s.chat_id === null) {
      if (command?.[1] !== 'start') return;
      if (command[2] !== d.code) return void (await d.say(chat, '설치 화면에 나온 “/start 코드”를 그대로 보내 주세요.'));
      await store.saveSettings({ chat_id: chat });
    } else if (s.chat_id !== chat) return;
    if (m.migrate_to_chat_id) return void (await store.saveSettings({ chat_id: m.migrate_to_chat_id }));

    if (command) {
      if (command[1] === 'start') {
        await d.say(chat, '안녕하세요, 호가술병 인스타 담당이에요 🍾\n코멘트 카드에 누구 이름으로 들어갈지 각자 눌러 주세요.', [
          [{ text: '저는 Her', callback_data: 'iam:her' }, { text: '저는 His', callback_data: 'iam:his' }],
        ]);
      } else if (command[1] === 'new') await startNew(chat);
      else if (command[1] === 'status') await status(chat);
      return;
    }
    if (m.reply_to_message && m.text) return onReply(chat, m);
    if (m.photo?.length) return onPhoto(chat, m);
    if (m.document?.mime_type?.startsWith('image/') && (await store.list(['photo'])).length) {
      await d.say(chat, '파일 말고 “사진”으로 보내 주세요.');
    }
  }

  async function status(chat: number) {
    const [ready, active, failed] = await Promise.all([store.list(['approved']), store.list(ACTIVE), store.list(['failed'])]);
    await d.say(chat, `게시 대기 ${ready.length}개${ready.length ? `\n${ready.map((p, i) => `${i + 1}. ${p.drink.name}`).join('\n')}` : ''}${failed.length ? `\n실패 ${failed.length}개` : ''}`,
      ready[0] ? [[btn('🚀 1번 지금 올리기', 'now', ready[0].id)]] : undefined);
    for (const p of failed) await d.say(chat, `실패: ${p.drink.name}\n${p.error ?? ''}`, [[btn('🔁 다시 올리기', 'retry', p.id), btn('🗑 버리기', 'drop', p.id)]]);
    if (active[0]) await remind(chat, active[0]);
  }

  return {
    async update(u: Update) {
      if (u.callback_query) {
        const chat = u.callback_query.message?.chat.id;
        if (chat === undefined || chat !== (await store.settings()).chat_id) return;
        try {
          await onButton(u.callback_query, chat);
        } catch (e) {
          console.error('[ig button]', errText(e));
          await d.say(chat, `문제가 생겼어요. /status 로 이어서 할 수 있어요.\n${errText(e)}`);
        }
      } else if (u.message) {
        try {
          await onMessage(u.message);
        } catch (e) {
          console.error('[ig message]', errText(e));
          if (u.message.chat.id === (await store.settings()).chat_id) await d.say(u.message.chat.id, `문제가 생겼어요. /status 로 이어서 할 수 있어요.\n${errText(e)}`);
        }
      }
    },
    /** 월·수·금 20시 */
    async publishNext() {
      const { chat_id } = await store.settings();
      if (chat_id === null) return;
      const [p] = await store.list(['approved']);
      if (p) await publish(chat_id, p.id, ['approved']);
      else await d.say(chat_id, '승인된 글이 없어서 오늘은 쉬어 갈게요. /new 로 새로 만들 수 있어요.');
    },
    /** 매일 12시: 멈춘 게시 알림, 재고가 없으면 재촉, 만드는 글이 없으면 새 술 추천 */
    async daily(now = new Date()) {
      const { chat_id, her_id, his_id } = await store.settings();
      if (chat_id === null || !her_id || !his_id) return;
      for (const p of await store.list(['publishing'])) {
        if (now.getTime() - Date.parse(p.updated_at) < 600_000) continue;
        await store.update(p.id, { status: 'failed', error: '게시 도중 끊김' }, ['publishing']);
        await d.say(chat_id, `“${p.drink.name}” 게시가 도중에 끊겼어요. 인스타에 올라갔는지 확인하고, 없을 때만 다시 올려 주세요.`, [[btn('🔁 다시 올리기', 'retry', p.id), btn('🗑 버리기', 'drop', p.id)]]);
      }
      // 예전에 올린 글, 지우다 실패한 글의 이미지 정리
      for (const p of await store.list(['posted', 'dropped'])) await clean(p);
      const ready = (await store.list(['approved'])).length;
      const [active] = await store.list(ACTIVE);
      if (!active) {
        if (ready < 2) await startNew(chat_id, true);
      } else if (ready === 0 && (isPostDay(now) || isPostDay(now, 1))) {
        await d.say(chat_id, `⏰ ${isPostDay(now) ? '오늘' : '내일'} 저녁 8시에 올릴 글이 아직 없어요.`);
        await remind(chat_id, active);
      }
    },
  };
}
