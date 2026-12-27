// 인스타그램 캐러셀 게시 (Instagram API, 통합 로그인 토큰).
// 문서: developers.facebook.com/documentation/instagram-platform/content-publishing
const API = () => `https://graph.facebook.com/${Deno.env.get('IG_API_VERSION') ?? 'v26.0'}`;
const USERNAME = () => Deno.env.get('IG_USERNAME') ?? 'rest_in_bottle';

/** published가 true일 수도 있으면 다시 올리지 않는다 (같은 글이 두 번 올라가는 걸 막는다) */
export class PublishError extends Error {
  constructor(message: string, public maybePublished = false) {
    super(message);
  }
}

// deno-lint-ignore no-explicit-any
async function graph(method: 'GET' | 'POST', path: string, params: Record<string, string> = {}): Promise<any> {
  const q = new URLSearchParams(params);
  const res = await fetch(`${API()}/${path}${method === 'GET' ? `?${q}` : ''}`, {
    method,
    headers: { Authorization: `Bearer ${Deno.env.get('IG_ACCESS_TOKEN')}` },
    ...(method === 'POST' ? { body: q } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = data.error ?? {};
    throw new PublishError(`${e.error_user_msg ?? e.message ?? 'unknown'} (HTTP ${res.status}, code ${e.code ?? '-'})`);
  }
  return data;
}

/** 토큰으로 게시할 수 있는 계정을 찾는다 */
export async function account(): Promise<{ id: string; username: string }> {
  const { data } = await graph('GET', 'me/assigned_instagram_accounts', { fields: 'id,username' });
  // deno-lint-ignore no-explicit-any
  const found = (data ?? []).find((a: any) => a.username === USERNAME());
  if (!found) throw new PublishError(`토큰에 @${USERNAME()} 계정이 연결돼 있지 않아요`);
  return found;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function publishCarousel(urls: string[], caption: string, wait = sleep): Promise<string> {
  const { id } = await account();
  const children: string[] = [];
  for (const image_url of urls) {
    children.push((await graph('POST', `${id}/media`, { image_url, is_carousel_item: 'true' })).id);
  }
  // AI로 그린 그림이므로 AI 라벨을 붙인다 (묶음에만 넣을 수 있다)
  const box = (await graph('POST', `${id}/media`, {
    media_type: 'CAROUSEL',
    children: children.join(','),
    caption,
    is_ai_generated: 'true',
  })).id;
  let status = '';
  for (let i = 0; i < 20; i++) {
    status = (await graph('GET', box, { fields: 'status_code' })).status_code;
    if (status !== 'IN_PROGRESS') break;
    await wait(5000);
  }
  if (status !== 'FINISHED') throw new PublishError(`인스타가 이미지를 처리하지 못했어요 (${status})`);
  try {
    return (await graph('POST', `${id}/media_publish`, { creation_id: box })).id;
  } catch (e) {
    throw new PublishError(e instanceof Error ? e.message : String(e), true);
  }
}
