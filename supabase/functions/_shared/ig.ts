// 인스타 자동 게시 함수들이 함께 쓰는 것: 비밀값 확인, 저장소 이름.
export const BUCKET = 'ig';

/** 길이가 같을 때만 끝까지 비교한다 (시간 차로 비밀값을 추측하지 못하게) */
export function secretOk(given: string | null, expected = Deno.env.get('IG_SECRET')): boolean {
  if (!expected || !given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
