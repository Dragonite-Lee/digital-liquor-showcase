import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { isAvailable, liftSubject } from 'subject-lift';

import { t } from '@/i18n';
import { useCellar } from '@/store';

import { NoCreditsError } from './credits';
import { authHeaders } from './supabase';
import type { ThemeId } from './themes';

const CLASSIFY_URL = process.env.EXPO_PUBLIC_CLASSIFY_URL;
// 분류 함수와 같은 Supabase 프로젝트에 있는 그림 함수
const URL = process.env.EXPO_PUBLIC_ILLUSTRATE_URL ?? CLASSIFY_URL?.replace('classify-bottle', 'illustrate-bottle');

/** 그림 모델이 받는 입력 이미지의 최대 크기(px) */
const INPUT_SIDE = 512;

export const illustrateEnabled = !!URL && Platform.OS !== 'web';

export type Art = { uri: string; stickerUri?: string; width: number; height: number };

/** 서버 안전장치(하루 퓨즈)에 닿았다. 정상 사용이면 닿지 않는다 */
export class DailyLimitError extends Error {
  constructor(public limit: number) {
    super(t.theme.dailyLimit);
  }
}

type Options = {
  /** 투명 배경 누끼(PNG)를 보낼 때 true. 원본 사진은 JPEG로 보낸다. */
  png?: boolean;
  /** 서버 기록용 병 id */
  bottleId?: string;
  /** 마음에 안 들어 다시 그리기: 서버 캐시를 건너뛴다 */
  redraw?: boolean;
};

/**
 * 병 사진을 테마(수채화·인상주의·유화·크레용) 그림으로 다시 그린다.
 * 받은 그림(흰 배경)에서 다시 병만 떼어 내 투명 배경으로 만든다. 떼어 내기를 못 하면 흰 배경 그림 그대로.
 * 같은 사진·같은 테마는 서버가 저장해 둔 그림을 돌려준다 (redraw가 아니면). 새로 그리면 하루 한도를 쓴다.
 */
export async function illustrateBottle(
  uri: string,
  width: number,
  height: number,
  theme: ThemeId,
  { png = false, bottleId, redraw = false }: Options = {},
): Promise<Art> {
  if (!URL) throw new Error('그림 함수 주소가 없어요 (.env)');

  const size = width >= height ? { width: INPUT_SIDE } : { height: INPUT_SIDE };
  const rendered = await ImageManipulator.manipulate(uri).resize(size).renderAsync();
  const input = await rendered.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!input.base64) throw new Error('사진을 줄이지 못했어요');

  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ image: input.base64, mediaType: png ? 'image/png' : 'image/jpeg', theme, bottleId, redraw }),
  });
  if (res.status === 401) throw new Error('서버 로그인이 안 됐어요 — 네트워크를 확인하고 다시 시도해 주세요');
  if (res.status === 402) {
    useCellar.getState().setCredits(0);
    throw new NoCreditsError();
  }
  if (res.status === 429) {
    const body = await res.json().catch(() => ({}));
    throw new DailyLimitError(typeof body?.limit === 'number' ? body.limit : 200);
  }
  if (res.status === 422) throw new Error(`그림 모델의 안전 필터가 이 병을 막았어요 — ${(await res.text()).slice(0, 240)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  if (typeof data?.image !== 'string') throw new Error('그림을 받지 못했어요');
  if (typeof data.balance === 'number') useCellar.getState().setCredits(data.balance);

  const raw = new File(Paths.cache, `paint-${Date.now().toString(36)}.png`);
  raw.create({ overwrite: true });
  await raw.write(data.image.replace(/^data:image\/\w+;base64,/, ''), { encoding: 'base64' });

  if (isAvailable()) {
    try {
      return await liftSubject(raw.uri);
    } catch {
      // 흰 배경 그대로 쓴다
    }
  }
  return { uri: raw.uri, width: 640, height: 1024 };
}
