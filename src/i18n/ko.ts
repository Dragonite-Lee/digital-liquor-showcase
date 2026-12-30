// 한국어 문구. 다른 언어 파일은 이 모양(Strings)을 그대로 따라야 타입 검사를 통과한다.

/** "수채화로", "크레용으로": 받침이 있으면(ㄹ 받침 제외) "으로", 없으면 "로" */
function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}(으)로`;
  const jong = code % 28;
  return `${word}${jong === 0 || jong === 8 ? '로' : '으로'}`;
}
const two = (n: number) => String(n).padStart(2, '0');

export const ko = {
  appName: '호가술병',
  /** 인트로에 한 줄씩 써지는 문구 (4줄) */
  intro: ['호랑이는 죽어서', '가죽을 남기고', '술은 죽어서', '병을 남긴다'],
  introSkip: '눌러서 시작하기',

  back: '돌아가기',
  cancel: '취소',
  close: '닫기',
  openSettings: '설정 열기',
  unnamed: '이름 없는 병',
  /** 시안 날짜 표기: "2026년 12월 02일" */
  date: (d: Date) => `${d.getFullYear()}년 ${two(d.getMonth() + 1)}월 ${two(d.getDate())}일`,

  camera: {
    offTitle: '카메라 권한이 꺼져 있어요',
    offBody: '설정에서 카메라를 켜면 술병을 찍을 수 있어요.',
    lifting: '병만 떼어 내는 중…',
    guide: '라벨이 보이게 한 병만 촬영해 주세요',
    album: '앨범에서 고르기',
    shoot: '병 찍기',
  },

  home: {
    empty: '아직 비어있어요\n기록하고 싶었던 술병을 찍어보세요',
    added: (name: string) => (name ? `${name}, 진열장에 담았어요` : '진열장에 담았어요'),
    openCabinet: '진열장 열기',
    shoot: '술병 찍기',
    all: '전체',
    chip: (label: string, n: number) => `${label} ${n}병`,
    detail: (name: string) => `${name} 자세히 보기`,
  },

  cabinet: {
    title: '진열장',
    home: '홈으로 돌아가기',
    reset: '전체 보기',
    move: '옮길 자리를 누르세요. 다른 병을 누르면 자리를 바꿔요.',
    moveCancel: '그만두기',
    moveHint: '길게 누르면 자리를 옮길 수 있어요',
    swap: (name: string) => `${name}와 자리 바꾸기`,
    put: '이 빈자리에 놓기',
  },

  bottle: {
    screen: '술병 진열하기',
    gone: '진열장에서 뺀 병이에요.',
    removeTitle: '진열장에서 뺄까요?',
    removeBody: '사진과 기록이 함께 지워져요.',
    keep: '그대로 두기',
    remove: '삭제하기',
    save: '저장',
    name: '병 이름',
    editName: '이름 고치기',
    memo: '기록',
    memoHint: '기록을 남겨주세요',
    noteHint: '누구와, 어디서, 어떤 맛이었는지',
    category: (label: string) => `주종 ${label}`,
    painting: (theme: string) => `${withRo(theme)} 그리는 중…`,
    paintedAlt: (theme: string) => `${withRo(theme)} 그린 병`,
    shotAlt: '방금 찍은 병',
    notLifted: '병만 떼어 내지 못해 사진 그대로 담아요. 병을 화면 가운데에 두고 다시 찍으면 잘 돼요.',
    readingName: '라벨을 읽는 중…',
    reading: '라벨을 읽고 있어요',
    missed: '라벨을 읽지 못했어요. 이름을 적어 주세요',
    typeIt: '이름과 주종을 적어 주세요',
    saveError: '병을 저장하지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요.',
  },

  theme: {
    original: '원본',
    option: (label: string) => `${label} 테마`,
    originalInfo: '촬영한 병의 원본입니다',
    need: (n: number) => `필요한 테마 크레딧 ${n}개`,
    sample: (label: string) => `${label} 견본`,
    apply: '적용하기',
    owned: '구매 완료',
    failed: '그리지 못했어요. 잠시 뒤 다시 눌러 주세요.',
    dailyLimit: '오늘은 더 그릴 수 없어요. 내일 다시 그려 주세요.',
    names: { watercolor: '수채화', monet: '인상주의', vangogh: '유화', crayon: '크레용' },
    blurbs: {
      watercolor: '맑은 물감이 번진 손그림',
      monet: '빛이 부서지는 인상파 유화',
      vangogh: '소용돌이치는 두꺼운 붓질',
      crayon: '크레용으로 꾹꾹 눌러 그린 그림',
    },
  },

  credits: {
    title: '테마 크레딧 충전하기',
    owned: '보유한 테마 크레딧',
    charge: '충전하기',
    later: '다음에 구매할래요',
    /** 화면 왼쪽 위의 좁은 칸(약 30pt)에도 들어간다 */
    count: (n: number | string) => `${n}회`,
    /** 충전 목록의 묶음 이름 */
    packName: (n: number) => `${n}회`,
    left: (n: number) => `남은 테마 크레딧 ${n}회, 충전하기`,
    pack: (n: number, price: string) => `테마 크레딧 ${n}회, ${price}`,
    each: (price: string) => `1회 당 ${price}`,
    none: '테마 크레딧이 없어요',
    storeOffTitle: '결제를 열 수 없어요',
    failedTitle: '결제하지 못했어요',
    tryLater: '잠시 뒤 다시 시도해 주세요.',
    pendingTitle: '충전을 반영하는 중이에요',
    pendingBody: '결제는 완료됐어요. 잠시 뒤 다시 열면 크레딧이 들어와 있어요.',
  },

  account: {
    title: '마이페이지',
    using: (names: string) => `${names} 계정으로 이용 중입니다`,
    usingUnknown: '로그인한 계정으로 이용 중입니다',
    gift: (n: number) => `테마 크레딧 ${n}회를 받았어요`,
    invite: '로그인하고 기록을 저장해 보세요',
    inviteNote: '앱 삭제 시 이미지 및 남은 크레딧이\n저장되지 않습니다',
    skip: '로그인 없이 이용하기',
    google: 'Google로 계속하기',
    apple: 'Apple로 계속하기',
    signOut: '로그아웃',
    signOutTitle: '로그아웃할까요?',
    signOutBody:
      '이 폰에서는 남은 테마 크레딧이 보이지 않아요. 같은 계정으로 다시 로그인하면 돌아와요. 진열장의 병은 그대로 남아요.',
    remove: '회원탈퇴',
    removeTitle: '계정을 삭제할까요?',
    removeBody: '연결된 계정과 서버에 있는 기록·구매 정보가 지워져요. 되돌릴 수 없어요.',
    removeYes: '삭제',
    failed: '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    removeFailed: '계정을 지우지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  },

  categories: {
    whisky: '위스키',
    wine: '와인',
    champagne: '샴페인',
    tequila: '데킬라',
    beer: '맥주',
    sake: '사케',
    soju: '소주',
    makgeolli: '막걸리',
    gin: '진',
    rum: '럼',
    vodka: '보드카',
    brandy: '브랜디',
    liqueur: '리큐르',
    etc: '기타',
  },
};

export type Strings = typeof ko;
