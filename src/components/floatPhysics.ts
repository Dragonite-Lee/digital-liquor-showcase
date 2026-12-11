// 홈에서 떠다니는 병의 가벼운 물리.
// 병마다 정해진 느린 길(sin 두 개)을 따라가고, 서로 닿으면 튕겨 밀려나며 기우뚱했다가 스프링처럼 제 길로 돌아온다.
// 판정은 이미지와 거의 같은 크기의 기울어진 네모로 한다.
// 소리는 "새로 닿았고, 다가오던 속도가 충분할 때"만 낸다. 그래서 병이 빽빽해 서로 기대어 있으면
// 거의 움직이지 못하고 소리도 잦아든다 (현실에서 꽉 찬 선반이 조용한 것처럼).
// UI 스레드(worklet)에서 매 프레임 돈다. React·RN을 가져오지 않아 node에서 그대로 시험할 수 있다.

export type Motion = {
  x: number; // 길의 중심
  y: number;
  w: number;
  h: number;
  depth: number; // 0 = 멀리(작고 흐림), 1 = 가까이
  ax: number; // 떠다니는 폭
  ay: number;
  wx: number; // 각속도
  wy: number;
  wr: number;
  px: number; // 위상
  py: number;
  spin: number; // 기울기 최대(도)
};

export type Phys = {
  ox: number[]; // 튕겨 밀려난 거리 (제 길에서 벗어난 만큼)
  oy: number[];
  vx: number[]; // 밀려나는 속도
  vy: number[];
  ro: number[]; // 부딪혀 더 기운 각도(도)
  rv: number[]; // 기우는 속도(도/초)
  lx: number[]; // 지난 프레임 위치 (속도 계산용)
  ly: number[];
  touch: number[]; // i * n + j: 지금 닿아 있으면 1
  last: number[]; // i * n + j: 마지막으로 소리 내며 부딪힌 시각(초)
  ready: boolean;
};

export type Frame = { x: number[]; y: number[]; r: number[]; hit: number };

/** 스프링 세기·감쇠: 밀려난 병이 1~2초에 걸쳐 부드럽게 제 길로 돌아온다 */
const K = 3.2;
const C = 1.9;
/** 기울기 스프링: 부딪혀 흔들린 병이 몇 번 까딱이다 바로 선다 */
const KR = 9;
const CR = 2.6;
/** 튕김 정도 (1 = 고무공, 0 = 진흙) */
const BOUNCE = 0.8;
/** 제대로 부딪히면 이만큼(두 병 평균 높이 대비, 초당, 세게 부딪힐수록 크게) 더 튕겨 나간다: 눈에 보이게 톡 */
const KICK = 0.6;
/** 같은 두 병이 다시 "찰그랑" 하려면 이만큼(초) 지나야 한다: 스프링에 끌려와 다시 콩콩 닿는 떨림 방지 */
const COOL = 1.6;
/** 부딪힐 때 기우는 정도(도/초, 엇갈려 맞을수록 크게) */
const TWIST = 70;
/** 판정 상자 = 이미지 크기의 이만큼 (그림 가장자리 약간의 여백만 뺀다) */
const BOX_W = 0.9;
const BOX_H = 0.96;
/** 앞뒤 거리(깊이)가 이만큼 넘게 차이 나면 같은 높이가 아니라 앞뒤로 지나간다 */
const PLANE = 0.32;
/** 다가오는 속도(px/s)가 이보다 느리면 그냥 기대는 것이라 소리·튕김 없음, VMAX에서 가장 크게 */
const VMIN = 8;
const VMAX = 30;

export const emptyPhys = (n: number): Phys => ({
  ox: new Array(n).fill(0),
  oy: new Array(n).fill(0),
  vx: new Array(n).fill(0),
  vy: new Array(n).fill(0),
  ro: new Array(n).fill(0),
  rv: new Array(n).fill(0),
  lx: new Array(n).fill(0),
  ly: new Array(n).fill(0),
  touch: [],
  last: [],
  ready: false,
});

/** 정해진 길 위의 자리 */
const pathX = (b: Motion, t: number) => {
  'worklet';
  return b.x + b.ax * (0.72 * Math.sin(t * b.wx + b.px) + 0.28 * Math.sin(t * b.wx * 2.7 + b.py));
};
const pathY = (b: Motion, t: number) => {
  'worklet';
  return b.y + b.ay * (0.72 * Math.sin(t * b.wy + b.py) + 0.28 * Math.sin(t * b.wy * 2.3 + b.px));
};

/** 한 프레임 나아간다. s는 그 자리에서 고친다. W·H = 떠다니는 영역 크기 */
export function step(s: Phys, m: Motion[], t: number, dt: number, W: number, H: number): Frame {
  'worklet';
  const n = m.length;
  const h = Math.min(Math.max(dt, 1 / 240), 1 / 30);
  const X: number[] = [];
  const Y: number[] = [];
  const R: number[] = [];
  const TX: number[] = [];
  const TY: number[] = [];

  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    // 스프링: 밀려난 만큼, 기운 만큼 제자리로 끌려온다
    s.vx[i] = s.vx.at(i)! + (-K * s.ox.at(i)! - C * s.vx.at(i)!) * h;
    s.vy[i] = s.vy.at(i)! + (-K * s.oy.at(i)! - C * s.vy.at(i)!) * h;
    s.ox[i] = s.ox.at(i)! + s.vx.at(i)! * h;
    s.oy[i] = s.oy.at(i)! + s.vy.at(i)! * h;
    s.rv[i] = s.rv.at(i)! + (-KR * s.ro.at(i)! - CR * s.rv.at(i)!) * h;
    s.ro[i] = s.ro.at(i)! + s.rv.at(i)! * h;
    X.push(pathX(b, t) + s.ox.at(i)!);
    Y.push(pathY(b, t) + s.oy.at(i)!);
    R.push(b.spin * Math.sin(t * b.wr + b.px + b.py) + s.ro.at(i)!);
  }
  for (let i = 0; i < n; i++) {
    TX.push(s.ready ? (X.at(i)! - s.lx.at(i)!) / h : 0);
    TY.push(s.ready ? (Y.at(i)! - s.ly.at(i)!) / h : 0);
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
      const gx = X.at(j)! - X.at(i)!, gy = Y.at(j)! - Y.at(i)!;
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
        // 살짝 떨어져야 "다시 닿을 수 있음"으로 친다 (붙었다 떨어졌다 하며 소리가 겹치지 않게)
        if (best < -1.5 && s.touch.at(k) === 1) s.touch[k] = 0;
        continue;
      }
      const ma = a.w * a.h, mb = b.w * b.h, sum = ma + mb;
      // 겹친 만큼 무게 반비례로 나눠 밀어낸다 (큰 병은 덜 밀린다)
      s.ox[i] = s.ox.at(i)! - nx * best * (mb / sum);
      s.oy[i] = s.oy.at(i)! - ny * best * (mb / sum);
      s.ox[j] = s.ox.at(j)! + nx * best * (ma / sum);
      s.oy[j] = s.oy.at(j)! + ny * best * (ma / sum);
      // 서로 다가오던 속도 (음수 = 다가옴)
      const vrel = (TX.at(j)! - TX.at(i)!) * nx + (TY.at(j)! - TY.at(i)!) * ny;
      const fresh = s.touch.at(k) !== 1;
      const hard = s.ready && -vrel > VMIN && t - (s.last.at(k) ?? -99) > COOL;
      const loud = hard ? Math.min(1, (-vrel - VMIN) / (VMAX - VMIN)) : 0;
      if (vrel < 0 || (fresh && hard)) {
        // 튕겨 나갈 속도: 다가온 속도의 BOUNCE배, 제대로 부딪혔으면 최소 KICK만큼은 눈에 보이게
        let want = -BOUNCE * vrel;
        if (fresh && hard) want = Math.max(want, KICK * (a.h + b.h) * 0.5 * (0.35 + 0.65 * loud));
        const J = (want - vrel) / (1 / ma + 1 / mb);
        s.vx[i] = s.vx.at(i)! - (J / ma) * nx;
        s.vy[i] = s.vy.at(i)! - (J / ma) * ny;
        s.vx[j] = s.vx.at(j)! + (J / mb) * nx;
        s.vy[j] = s.vy.at(j)! + (J / mb) * ny;
        if (fresh && hard) {
          // 엇갈려 맞을수록(중심이 비껴 있을수록) 더 기우뚱한다. 서로 반대 방향으로.
          const side = (gx * -ny + gy * nx) / ((a.h + b.h) * 0.5);
          const tw = TWIST * Math.max(-1, Math.min(1, side * 2)) * Math.min(1, -vrel / VMAX + 0.4);
          s.rv[i] = s.rv.at(i)! - tw * (mb / sum);
          s.rv[j] = s.rv.at(j)! + tw * (ma / sum);
        }
      }
      if (fresh) {
        s.touch[k] = 1;
        // 처음 그릴 때 겹쳐 있던 병, 살며시 기대는 병은 소리 없음
        if (hard) {
          s.last[k] = t;
          // 가까이 떠 있는 큰 병일수록 조금 더 크게
          hit = Math.max(hit, loud * (0.6 + (0.4 * (a.depth + b.depth)) / 2));
        }
      }
    }
  }

  // 화면 밖으로 밀려나지 않게: 벽에 닿으면 반쯤 튕겨 돌아온다
  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    const minX = b.w * 0.45, maxX = W - b.w * 0.45, minY = b.h * 0.45, maxY = H - b.h * 0.45;
    const x = pathX(b, t) + s.ox.at(i)!;
    const y = pathY(b, t) + s.oy.at(i)!;
    if (x < minX) {
      s.ox[i] = s.ox.at(i)! + (minX - x);
      s.vx[i] = Math.abs(s.vx.at(i)!) * 0.5;
    } else if (x > maxX) {
      s.ox[i] = s.ox.at(i)! - (x - maxX);
      s.vx[i] = -Math.abs(s.vx.at(i)!) * 0.5;
    }
    if (y < minY) {
      s.oy[i] = s.oy.at(i)! + (minY - y);
      s.vy[i] = Math.abs(s.vy.at(i)!) * 0.5;
    } else if (y > maxY) {
      s.oy[i] = s.oy.at(i)! - (y - maxY);
      s.vy[i] = -Math.abs(s.vy.at(i)!) * 0.5;
    }
    // 밀어낸 뒤의 실제 위치로 그린다
    X[i] = pathX(b, t) + s.ox.at(i)!;
    Y[i] = pathY(b, t) + s.oy.at(i)!;
    s.lx[i] = X.at(i)!;
    s.ly[i] = Y.at(i)!;
  }
  s.ready = true;
  return { x: X, y: Y, r: R, hit };
}
