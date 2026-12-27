// 술 고르기·라벨 읽기·본문 쓰기 (Claude)
import { fetchWithRetry } from '../_shared/http.ts';

export type Drink = {
  /** 카드에 들어갈 한국어 제품 이름 */
  name: string;
  /** 브랜드 없는 종류 이름. 사진이 없을 때 쓴다 (예: 토니 포트) */
  kind: string;
  /** 영어 나라 이름 */
  country: string;
  shape: 'wine' | 'spirit';
  intro: string;
  taste: string;
  pairing: string;
  fact: string;
  hintsTasted: string[];
  hintsNew: string[];
  /** 사진 없이 종류만 소개하는 글 */
  generic?: boolean;
};

export const THEMES = ['watercolor', 'monet', 'vangogh', 'crayon'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_KO: Record<Theme, string> = { watercolor: '수채화', monet: '인상주의', vangogh: '유화', crayon: '크레용' };

const FAVORITES = ['포트와인', '데킬라', '피트 위스키', '말벡 와인'];
const OTHERS = ['버번 위스키', '셰리 캐스크 위스키', '아이리시 위스키', '메스칼', '셰리와인', '리슬링', '피노 누아', '스파클링 와인', '럼', '진', '코냑', '칼바도스', '아마로', '베르무트', '한국 전통 증류주', '약주·청주', '사케', '벨기에 맥주'];

const pick = <T>(list: readonly T[], r: number) => list[Math.floor(r * list.length)];

/** 10번 중 7번은 두 분이 좋아하는 계열 */
export function pickGroup(rand = Math.random): string {
  return rand() < 0.7 ? pick(FAVORITES, rand()) : pick(OTHERS, rand());
}

/** 바로 전 테마는 피한다. 모델 제안이 쓸 만하면 그걸 따른다. */
export function chooseTheme(suggested: unknown, last: string | null, rand = Math.random): Theme {
  const open = THEMES.filter((t) => t !== last);
  return open.includes(suggested as Theme) ? (suggested as Theme) : pick(open, rand());
}

export const nextTheme = (t: Theme): Theme => THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 80)).filter(Boolean).slice(0, 3) : []);

// deno-lint-ignore no-explicit-any
export function toDrink(o: any): Drink {
  const d: Drink = {
    name: str(o?.name, 40),
    kind: str(o?.kind, 20),
    country: str(o?.country, 24),
    shape: o?.shape === 'wine' ? 'wine' : 'spirit',
    intro: str(o?.intro, 300),
    taste: str(o?.taste, 200),
    pairing: str(o?.pairing, 120),
    fact: str(o?.fact, 200),
    hintsTasted: list(o?.hintsTasted),
    hintsNew: list(o?.hintsNew),
  };
  if (!d.name || !d.kind || !d.country) throw new Error('drink incomplete');
  return d;
}

export function parseJson(text: string) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no json in reply');
  return JSON.parse(m[0]);
}

// deno-lint-ignore no-explicit-any
async function claude(content: any): Promise<string> {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  const res = await fetchWithRetry('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('IG_WRITER_MODEL') ?? 'claude-sonnet-5-6',
      // 생각하는 토큰까지 포함한 한도라 넉넉히 둔다 (쓴 만큼만 낸다)
      max_tokens: 12000,
      messages: [{ role: 'user', content }],
    }),
  }, { label: 'ig-writer' });
  const data = await res.json();
  if (!res.ok) throw new Error(`claude ${res.status}: ${data?.error?.message ?? ''}`);
  // deno-lint-ignore no-explicit-any
  return (data.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
}

const SHAPE = `{
  "name": "한국어 제품 이름 (14자 안팎, 연산이 있으면 포함)",
  "kind": "브랜드 없는 종류 이름, 한국어 (예: 토니 포트, 아르헨티나 말벡)",
  "country": "산지 나라, 영어 (예: Portugal)",
  "shape": "와인처럼 목이 긴 병이면 wine, 위스키·데킬라 같은 병이면 spirit",
  "intro": "어떤 술인지 2문장",
  "taste": "맛과 향 1~2문장",
  "pairing": "어울리는 안주 2~3가지",
  "fact": "이야깃거리 1문장",
  "hintsTasted": ["마셔본 사람에게 던질 짧은 질문 2개"],
  "hintsNew": ["안 마셔본 사람이 기대평을 쓰게 도울 짧은 질문 2개"],
  "theme": "이 병에 어울리는 그림: watercolor | monet | vangogh | crayon"
}`;
const CARE = '확실히 아는 사실만 써. 도수·연도·수상 경력처럼 틀리기 쉬운 숫자는 확신이 없으면 빼. 건강에 좋다거나 많이 마시라는 말은 쓰지 마. 모든 설명은 편한 존댓말. JSON만 답해.';

export async function recommend(group: string, recent: string[]): Promise<{ drink: Drink; theme: unknown }> {
  const o = parseJson(await claude(
    `한국의 두 사람이 인스타에 술을 하나씩 소개한다. "${group}" 계열에서, 실제로 있고 한국에서 살 수 있는 잘 알려진 제품 하나를 골라 줘.\n` +
      `최근에 나온 것은 빼: ${recent.join(', ') || '없음'}\n${CARE}\n${SHAPE}`,
  ));
  return { drink: toDrink(o), theme: o.theme };
}

/** 보내 준 사진의 라벨을 읽어 실제 병 기준으로 정보를 맞춘다. 술병이 아니면 null */
export async function readLabel(base64: string, guess: Drink): Promise<Drink | null> {
  const o = parseJson(await claude([
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
    {
      type: 'text',
      text: `사진 속 술병이 무엇인지 라벨을 읽어 줘. 추천했던 술은 "${guess.name}"인데 다른 병일 수도 있다. 사진에 보이는 병을 기준으로 답해.\n` +
        `술병이 없으면 {"none": true}만 답해. 이름을 확실히 못 읽으면 종류 이름을 name에 써.\n${CARE}\n${SHAPE}`,
    },
  ]));
  return o.none ? null : toDrink(o);
}

export type CaptionInput = { drink: Drink; her: string; his: string; herTasted: boolean; hisTasted: boolean };

/** 본문 = 모델이 쓴 소개 + 코드가 붙이는 고정 안내 */
export function assembleCaption(body: string, tags: string[]): string {
  const clean = tags.map((t) => t.replace(/[^0-9A-Za-z가-힣_]/g, '')).filter(Boolean);
  const all = [...new Set(['호가술병', ...clean])].slice(0, 8).map((t) => `#${t}`).join(' ');
  return [
    body.trim().slice(0, 900),
    '다 마신 술병, 그림으로 남겨요\n📱 App Store에서 ‘호가술병’ 검색',
    '만 19세 이상',
    all,
  ].filter(Boolean).join('\n\n');
}

export async function writeCaption(i: CaptionInput): Promise<string> {
  const d = i.drink;
  const o = parseJson(await claude(
    `인스타 게시물 본문을 써 줘. 술: ${d.generic ? `${d.kind} (특정 브랜드 이름은 쓰지 마)` : d.name}, ${d.country}\n` +
      `소개: ${d.intro}\n맛: ${d.taste}\n안주: ${d.pairing}\n이야깃거리: ${d.fact}\n` +
      `<her tasted="${i.herTasted}">${i.her}</her>\n<his tasted="${i.hisTasted}">${i.his}</his>\n` +
      '친한 친구에게 말하듯 편한 반말로 2~4문장. 첫 문장은 눈길을 끌게. 과장·광고 말투·이모지 남발 금지, 이모지는 많아야 1개. ' +
      'tasted가 false인 사람은 안 마셔봤으니 마신 것처럼 쓰지 마. 부고·장례 콘셉트는 쓰지 마. ' +
      '위 자료에 없는 사실을 지어내지 마. JSON만: {"body": "...", "tags": ["해시태그 5개, # 없이"]}',
  ));
  return assembleCaption(str(o.body, 900) || d.intro, list5(o.tags));
}
const list5 = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 6) : []);
