// 홈에서 떠다니는 병의 가벼운 물리.
// 병마다 자기 자리 없이 화면 어디로든 천천히 떠다닌다. 가고 싶은 방향이 느리게 바뀌고(바람에 떠밀리듯),
// 다른 병이나 화면 가장자리에 부딪히면 튕겨 나가며 기우뚱한다. 튕긴 뒤에는 서서히 다시 제 흐름을 탄다.
// 판정은 이미지와 거의 같은 크기의 기울어진 네모로 한다.
// 소리는 "새로 닿았고, 다가오던 속도가 충분할 때"만 낸다. 병이 빽빽하면 다들 느려져서 소리도 잦아든다.
// UI 스레드(worklet)에서 매 프레임 돈다. React·RN을 가져오지 않아 node에서 그대로 시험할 수 있다.

export type Motion = {
  x: number; // 처음 자리
  y: number;
  w: number;
  h: number;
  depth: number; // 0 = 멀리(작고 흐림), 1 = 가까이
  speed: number; // 떠다니는 빠르기(px/s)
  wa: number; // 방향이 바뀌는 느린 주기 두 개
  wb: number;
  pa: number; // 처음 방향·위상
  pb: number;
  wr: number; // 흔들림 주기
  spin: number; // 흔들림 최대(도)
};

export type Phys = {
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  ro: number[]; // 부딪혀 더 기운 각도(도)
  rv: number[]; // 기우는 속도(도/초)
  touch: number[]; // i * n + j: 지금 닿아 있으면 1
  last: number[]; // i * n + j: 마지막으로 소리 내며 부딪힌 시각(초)
  ready: boolean;
};

export type Frame = { x: number[]; y: number[]; r: number[]; hit: number };

/** 튕긴 뒤 다시 제 흐름(가고 싶은 방향·빠르기)을 타는 정도(1/초). 작을수록 튕긴 방향으로 오래 간다 */
const STEER = 0.35;
/** 기울기 스프링: 부딪혀 흔들린 병이 몇 번 까딱이다 바로 선다 */
const KR = 9;
const CR = 2.6;
/** 튕김 정도 (1 = 고무공, 0 = 진흙) */
const BOUNCE = 0.85;
/** 부딪힐 때 기우는 정도(도/초, 엇갈려 맞을수록 크게) */
const TWIST = 70;
/** 판정 상자 = 이미지 크기의 이만큼 (그림 가장자리 약간의 여백만 뺀다) */
const BOX_W = 0.9;
const BOX_H = 0.96;
/** 앞뒤 거리(깊이)가 이만큼 넘게 차이 나면 같은 높이가 아니라 앞뒤로 지나간다 */
const PLANE = 0.32;
/** 다가오는 속도(px/s)가 이보다 느리면 그냥 기대는 것이라 소리 없음, VMAX에서 가장 크게 */
const VMIN = 11;
const VMAX = 34;
/** 같은 두 병이 다시 "찰그랑" 하려면 이만큼(초) 지나야 한다 */
const COOL = 3;

export const emptyPhys = (n: number): Phys => ({
  x: new Array(n).fill(0),
  y: new Array(n).fill(0),
  vx: new Array(n).fill(0),
  vy: new Array(n).fill(0),
  ro: new Array(n).fill(0),
  rv: new Array(n).fill(0),
  touch: [],
  last: [],
  ready: false,
});

/** 지금 가고 싶은 방향(라디안): 느린 사인 두 개를 겹쳐 같은 길을 되풀이하지 않는다 */
const heading = (b: Motion, t: number) => {
  'worklet';
  return b.pa + 2.2 * Math.sin(t * b.wa + b.pb) + 1.1 * Math.sin(t * b.wb + b.pa * 1.7);
};

/** 한 프레임 나아간다. s는 그 자리에서 고친다. W·H = 떠다니는 영역 크기 */
export function step(s: Phys, m: Motion[], t: number, dt: number, W: number, H: number): Frame {
  'worklet';
  const n = m.length;
  const h = Math.min(Math.max(dt, 1 / 240), 1 / 30);

  if (!s.ready) {
    for (let i = 0; i < n; i++) {
      const b = m.at(i)!;
      const a = heading(b, t);
      s.x[i] = b.x;
      s.y[i] = b.y;
      s.vx[i] = Math.cos(a) * b.speed;
      s.vy[i] = Math.sin(a) * b.speed;
    }
  }

  const R: number[] = [];
  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    // 제 흐름 타기: 가고 싶은 속도로 천천히 맞춘다 (부딪혀 튕긴 방향은 몇 초에 걸쳐 풀린다)
    const a = heading(b, t);
    s.vx[i] = s.vx.at(i)! + (Math.cos(a) * b.speed - s.vx.at(i)!) * STEER * h;
    s.vy[i] = s.vy.at(i)! + (Math.sin(a) * b.speed - s.vy.at(i)!) * STEER * h;
    s.x[i] = s.x.at(i)! + s.vx.at(i)! * h;
    s.y[i] = s.y.at(i)! + s.vy.at(i)! * h;
    s.rv[i] = s.rv.at(i)! + (-KR * s.ro.at(i)! - CR * s.rv.at(i)!) * h;
    s.ro[i] = s.ro.at(i)! + s.rv.at(i)! * h;
    R.push(b.spin * Math.sin(t * b.wr + b.pa + b.pb) + s.ro.at(i)!);
  }

  let hit = -1;
  for (let i = 0; i < n; i++) {
    const a = m.at(i)!;
    for (let j = i + 1; j < n; j++) {
      const b = m.at(j)!;
      const k = i * n + j;
      // 앞뒤로 떨어진 병은 부딪히지 않고 앞·뒤로 지나간다
      if (Math.abs(a.depth - b.depth) > PLANE) continue;
      // 판정 상자: 이미지와 거의 같은 크기의 기울어진 네모 (분리축 검사)
      const hwa = (a.w * BOX_W) / 2, hha = (a.h * BOX_H) / 2;
      const hwb = (b.w * BOX_W) / 2, hhb = (b.h * BOX_H) / 2;
      const gx = s.x.at(j)! - s.x.at(i)!, gy = s.y.at(j)! - s.y.at(i)!;
      const reach = Math.sqrt(hwa * hwa + hha * hha) + Math.sqrt(hwb * hwb + hhb * hhb);
      if (gx * gx + gy * gy > reach * reach) {
        if (s.touch.at(k) === 1) s.touch[k] = 0;
        continue;
      }
      const ta = (R.at(i)! * Math.PI) / 180, tb = (R.at(j)! * Math.PI) / 180;
      const ca = Math.cos(ta), sa = Math.sin(ta), cb = Math.cos(tb), sb = Math.sin(tb);
      // 네 축: 각 상자의 가로·세로 방향. 가장 덜 겹친 축이 밀어낼 방향.
      const axes = [ca, sa, -sa, ca, cb, sb, -sb, cb];
      let best = 1e9;
      let nx = 0, ny = 0;
      for (let q = 0; q < 4; q++) {
        const lx = axes.at(q * 2)!, ly = axes.at(q * 2 + 1)!;
        const rA = hwa * Math.abs(ca * lx + sa * ly) + hha * Math.abs(-sa * lx + ca * ly);
        const rB = hwb * Math.abs(cb * lx + sb * ly) + hhb * Math.abs(-sb * lx + cb * ly);
        const dist = gx * lx + gy * ly;
        const over = rA + rB - Math.abs(dist);
        if (over < best) {
          best = over;
          nx = dist >= 0 ? lx : -lx;
          ny = dist >= 0 ? ly : -ly;
        }
      }
      if (best <= 0) {
        // 살짝 떨어져야 "다시 닿을 수 있음"으로 친다
        if (best < -1.5 && s.touch.at(k) === 1) s.touch[k] = 0;
        continue;
      }
      const ma = a.w * a.h, mb = b.w * b.h, sum = ma + mb;
      // 겹친 만큼 무게 반비례로 나눠 밀어낸다 (큰 병은 덜 밀린다). 처음 그릴 때 겹친 병도 이렇게 풀린다.
      s.x[i] = s.x.at(i)! - nx * best * (mb / sum);
      s.y[i] = s.y.at(i)! - ny * best * (mb / sum);
      s.x[j] = s.x.at(j)! + nx * best * (ma / sum);
      s.y[j] = s.y.at(j)! + ny * best * (ma / sum);
      // 서로 다가오던 속도 (음수 = 다가옴)
      const vrel = (s.vx.at(j)! - s.vx.at(i)!) * nx + (s.vy.at(j)! - s.vy.at(i)!) * ny;
      if (vrel >= 0) continue;
      const J = (-(1 + BOUNCE) * vrel) / (1 / ma + 1 / mb);
      s.vx[i] = s.vx.at(i)! - (J / ma) * nx;
      s.vy[i] = s.vy.at(i)! - (J / ma) * ny;
      s.vx[j] = s.vx.at(j)! + (J / mb) * nx;
      s.vy[j] = s.vy.at(j)! + (J / mb) * ny;
      const fresh = s.touch.at(k) !== 1;
      s.touch[k] = 1;
      const hard = fresh && s.ready && -vrel > VMIN && t - (s.last.at(k) ?? -99) > COOL;
      if (!hard) continue;
      s.last[k] = t;
      const loud = Math.min(1, (-vrel - VMIN) / (VMAX - VMIN));
      // 엇갈려 맞을수록(중심이 비껴 있을수록) 더 기우뚱한다. 서로 반대 방향으로.
      const side = (gx * -ny + gy * nx) / ((a.h + b.h) * 0.5);
      const tw = TWIST * Math.max(-1, Math.min(1, side * 2)) * (0.4 + 0.6 * loud);
      s.rv[i] = s.rv.at(i)! - tw * (mb / sum);
      s.rv[j] = s.rv.at(j)! + tw * (ma / sum);
      // 가까이 떠 있는 큰 병일수록 조금 더 크게
      hit = Math.max(hit, loud * (0.6 + (0.4 * (a.depth + b.depth)) / 2));
    }
  }

  // 화면 가장자리: 벽에 닿으면 튕겨 돌아온다 (소리는 병끼리만)
  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    const minX = b.w * 0.45, maxX = W - b.w * 0.45, minY = b.h * 0.45, maxY = H - b.h * 0.45;
    if (s.x.at(i)! < minX) {
      s.x[i] = minX;
      s.vx[i] = Math.abs(s.vx.at(i)!) * BOUNCE;
    } else if (s.x.at(i)! > maxX) {
      s.x[i] = maxX;
      s.vx[i] = -Math.abs(s.vx.at(i)!) * BOUNCE;
    }
    if (s.y.at(i)! < minY) {
      s.y[i] = minY;
      s.vy[i] = Math.abs(s.vy.at(i)!) * BOUNCE;
    } else if (s.y.at(i)! > maxY) {
      s.y[i] = maxY;
      s.vy[i] = -Math.abs(s.vy.at(i)!) * BOUNCE;
    }
  }
  s.ready = true;
  return { x: s.x.slice(), y: s.y.slice(), r: R, hit };
}
