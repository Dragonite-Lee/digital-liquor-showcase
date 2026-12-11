import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

// 홈에서 떠다니는 병끼리 닿을 때 나는 "찰그랑" (유리잔 두 개가 부딪히는 소리, 직접 합성한 음원 3가지)
const SOURCES = [
  require('../../assets/sounds/clink-1.m4a'),
  require('../../assets/sounds/clink-2.m4a'),
  require('../../assets/sounds/clink-3.m4a'),
];

/** 소리 사이 최소 간격: 여러 병이 한꺼번에 닿아도 시끄럽지 않게 */
const GAP_MS = 260;

let players: AudioPlayer[] | null = null;
let last = 0;
let turn = 0;

function ready() {
  if (players) return players;
  // 무음 스위치를 켜 두면 소리 내지 않고, 듣던 음악은 끊지 않고 섞어서 낸다
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  players = SOURCES.map((s) => createAudioPlayer(s));
  return players;
}

/** strength 0~1: 가까이 떠 있는(큰) 병끼리 닿을수록 조금 더 크게 */
export function clink(strength: number) {
  const now = Date.now();
  if (now - last < GAP_MS) return;
  last = now;
  try {
    const list = ready();
    const p = list[turn++ % list.length];
    p.volume = 0.2 + 0.45 * Math.max(0, Math.min(1, strength));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // 소리는 꾸밈이라 실패해도 조용히 넘어간다
  }
}
