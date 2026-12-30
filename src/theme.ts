import { lang } from '@/i18n';

// 밤의 백바: 병 유리의 짙은 녹색, 선반 뒤 조명의 크림빛, 황동 프레임.
export const color = {
  ink: '#07110E',
  glass: '#0F231D',
  glassHi: '#1B3A30',
  glassLine: '#2A4E42',
  brass: '#C9A257',
  brassDeep: '#8C6B2F',
  glow: '#F4E4B8',
  glowDeep: '#E3C98A',
  label: '#F7F0DF',
  labelInk: '#2B2417',
  mist: '#8FA69C',
  wine: '#8A2433',
} as const;

// 수채화 종이: 스플래시·홈·진열장
export const paper = {
  bg: '#FBEEE0',
  ink: '#413836',
  /** 강조("한 번 무료" 등) */
  accent: '#522213',
  /** 촬영 화면 위 밝은 글씨 */
  cream: '#FEF4E7',
  /** 할인율 */
  sale: '#923026',
  inkSoft: '#6E5D52',
  line: 'rgba(58,47,42,0.22)',
  wash: 'rgba(251,238,224,0.86)',
} as const;

const base = {
  serif: 'GowunBatang_400Regular',
  serifBold: 'GowunBatang_700Bold',
  pen: 'NanumPenScript_400Regular',
  /** 손글씨 흘림체 — 스플래시 문구, 홈·진열장 제목과 안내 (한글 2,780자 범위라 사용자가 쓴 글에는 쓰지 않는다) */
  hand: 'SongleSongeul',
  /** 본문·버튼 (피그마 Noto Sans). 한글 11,172자 + 기본 문장부호만 담은 부분 글꼴 */
  sans: 'NotoSansKR',
  sansMedium: 'NotoSansKRMedium',
  sansSemiBold: 'NotoSansKRSemiBold',
};

/** 위 글꼴들에는 가나와 한자가 없다. 일본어 화면은 iOS에 들어 있는 히라기노를 쓰고, 손글씨만 Klee One 부분 글꼴을 싣는다. */
const japanese: typeof base = {
  serif: 'HiraMinProN-W3',
  serifBold: 'HiraMinProN-W6',
  pen: 'KleeOneJa',
  hand: 'KleeOneJa',
  sans: 'HiraginoSans-W3',
  sansMedium: 'HiraginoSans-W6',
  sansSemiBold: 'HiraginoSans-W6',
};

export const font = lang === 'ja' ? japanese : base;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 40 } as const;
