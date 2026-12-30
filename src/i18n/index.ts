import { getLocales } from 'expo-localization';

import { en } from './en';
import { ja } from './ja';
import { ko, type Strings } from './ko';

export type Lang = 'ko' | 'en' | 'ja';
const ALL: Record<Lang, Strings> = { ko, en, ja };

/** 기기에 설정된 언어 순서대로 보고, 지원하는 첫 언어를 쓴다. 하나도 없으면 영어 */
export function pickLang(codes: (string | null)[]): Lang {
  return (codes.find((c) => c !== null && c in ALL) as Lang | undefined) ?? 'en';
}

// iOS는 언어를 바꾸면 앱을 다시 켜므로, 켤 때 한 번만 정한다.
export const lang: Lang = pickLang(getLocales().map((l) => l.languageCode));

/** 지금 언어의 화면 문구 */
export const t: Strings = ALL[lang];
