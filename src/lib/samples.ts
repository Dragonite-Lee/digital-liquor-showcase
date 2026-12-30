import { Asset } from 'expo-asset';

import { type Lang, lang } from '@/i18n';

import type { CategoryId } from './categories';
import type { Bottle } from '@/store';

// 개발 빌드에서 화면을 바로 확인하기 위한 더미 병. 실제 병 사진이 아니다.
const SAMPLES: { name: string; category: CategoryId; memo: Record<Lang, string> | null; image: number; sticker: number }[] = [
  { name: 'Maison Lune 12', category: 'whisky', memo: { ko: '아버지 환갑 때 같이 딴 병', en: 'Opened for Dad\'s 60th', ja: '父の還暦祝いに' }, image: require('../../assets/demo/b1.png'), sticker: require('../../assets/demo/b1-sticker.png') },
  { name: 'Blanc de Brume 2021', category: 'wine', memo: { ko: '제주 여행 마지막 밤', en: 'Last night of the trip', ja: '旅の最後の夜に' }, image: require('../../assets/demo/b2.png'), sticker: require('../../assets/demo/b2-sticker.png') },
  { name: 'Château Corbeau 2015', category: 'wine', memo: null, image: require('../../assets/demo/b3.png'), sticker: require('../../assets/demo/b3-sticker.png') },
  { name: 'Casa Solana Añejo', category: 'tequila', memo: { ko: '승진 축하주!', en: 'Promotion night!', ja: '昇進祝い！' }, image: require('../../assets/demo/b4.png'), sticker: require('../../assets/demo/b4-sticker.png') },
  { name: 'Glen Arrow 18', category: 'whisky', memo: { ko: '면세점에서 고민하다 삼', en: 'Duty free, no regrets', ja: '免税店で悩んだ末に' }, image: require('../../assets/demo/b5.png'), sticker: require('../../assets/demo/b5-sticker.png') },
  { name: 'Tsukiyo Junmai', category: 'sake', memo: { ko: '오사카 이자카야', en: 'Izakaya in Osaka', ja: '大阪の居酒屋で' }, image: require('../../assets/demo/b6.png'), sticker: require('../../assets/demo/b6-sticker.png') },
  { name: 'Harbor Blue Gin', category: 'gin', memo: null, image: require('../../assets/demo/b7.png'), sticker: require('../../assets/demo/b7-sticker.png') },
];

/** 더미 병 count개. 진열장이 옆으로 이어지는 것까지 보려면 16개 이상. */
export function sampleBottles(count = 18): Bottle[] {
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => {
    const s = SAMPLES[i % SAMPLES.length];
    return {
      id: `sample-${now.toString(36)}-${i}`,
      name: s.name,
      category: s.category,
      memo: s.memo?.[lang] ?? '',
      image: Asset.fromModule(s.image).uri,
      sticker: Asset.fromModule(s.sticker).uri,
      width: 360,
      height: 900,
      createdAt: now - i * 86400000,
    };
  });
}
