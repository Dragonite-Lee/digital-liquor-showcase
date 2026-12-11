// 홈에서 떠다니는 병의 가벼운 물리.
// 병마다 정해진 느린 길(sin 두 개)을 따라가고, 서로 닿으면 살짝 튕겨 밀려났다가 스프링처럼 제 길로 돌아온다.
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
  lx: number[]; // 지난 프레임 위치 (속도 계산용)
  ly: number[];
  touch: number[]; // i * n + j: 지금 닿아 있으면 1
  ready: boolean;
};

export type Frame = { x: number[]; y: number[]; r: number[]; hit: number };

/** 스프링 세기·감쇠: 밀려난 병이 1~2초에 걸쳐 부드럽게 제 길로 돌아온다 */
const K = 7;
const C = 3.2;
/** 튕김 정도 (1 = 고무공, 0 = 진흙). 유리병이라 적당히 */
const BOUNCE = 0.55;
/** 앞뒤 거리(깊이)가 이만큼 넘게 차이 나면 같은 높이가 아니라 앞뒤로 지나간다 */
const PLANE = 0.32;
/** 다가오는 속도(px/s)가 이보다 느리면 그냥 기대는 것이라 소리 없음, VMAX에서 가장 크게 */
const VMIN = 5;
const VMAX = 30;

export const emptyPhys = (n: number): Phys => ({
  ox: new Array(n).fill(0),
  oy: new Array(n).fill(0),
  vx: new Array(n).fill(0),
  vy: new Array(n).fill(0),
  lx: new Array(n).fill(0),
  ly: new Array(n).fill(0),
  touch: [],
  ready: false,
});

/** 병 모양 = 세운 캡슐(몸통 반지름 + 위아래 길이). 그림 여백을 빼고 실제 병에 가깝게 */
const radius = (m: Motion) => {
  'worklet';
  return m.w * 0.3;
};
const halfLen = (m: Motion) => {
  'worklet';
  return Math.max(0, m.h * 0.42 - radius(m));
};

/** 두 선분 사이 가장 가까운 두 점 */
function closest(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): [number, number, number, number] {
  'worklet';
  const ux = bx - ax, uy = by - ay, vx = dx - cx, vy = dy - cy, wx = ax - cx, wy = ay - cy;
  const a = ux * ux + uy * uy, b = ux * vx + uy * vy, c = vx * vx + vy * vy;
  const d = ux * wx + uy * wy, e = vx * wx + vy * wy;
  const den = a * c - b * b;
  let s = den > 1e-6 ? (b * e - c * d) / den : 0;
  s = Math.max(0, Math.min(1, s));
  let t = c > 1e-6 ? (b * s + e) / c : 0;
  if (t < 0) {
    t = 0;
    s = a > 1e-6 ? Math.max(0, Math.min(1, -d / a)) : 0;
  } else if (t > 1) {
    t = 1;
    s = a > 1e-6 ? Math.max(0, Math.min(1, (b - d) / a)) : 0;
  }
  return [ax + ux * s, ay + uy * s, cx + vx * t, cy + vy * t];
}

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
    // 스프링: 밀려난 만큼 제 길로 끌려온다
    s.vx[i] = s.vx.at(i)! + (-K * s.ox.at(i)! - C * s.vx.at(i)!) * h;
    s.vy[i] = s.vy.at(i)! + (-K * s.oy.at(i)! - C * s.vy.at(i)!) * h;
    s.ox[i] = s.ox.at(i)! + s.vx.at(i)! * h;
    s.oy[i] = s.oy.at(i)! + s.vy.at(i)! * h;
    const bx = b.x + b.ax * (0.72 * Math.sin(t * b.wx + b.px) + 0.28 * Math.sin(t * b.wx * 2.7 + b.py));
    const by = b.y + b.ay * (0.72 * Math.sin(t * b.wy + b.py) + 0.28 * Math.sin(t * b.wy * 2.3 + b.px));
    X.push(bx + s.ox.at(i)!);
    Y.push(by + s.oy.at(i)!);
    R.push(b.spin * Math.sin(t * b.wr + b.px + b.py));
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
      const ra = radius(a), rb = radius(b);
      const la = halfLen(a), lb = halfLen(b);
      // 대충 멀면 건너뛴다
      const gx = X.at(j)! - X.at(i)!, gy = Y.at(j)! - Y.at(i)!;
      const reach = ra + rb + la + lb;
      if (gx * gx + gy * gy > reach * reach) {
        if (s.touch.at(k) === 1) s.touch[k] = 0;
        continue;
      }
      const ta = (R.at(i)! * Math.PI) / 180, tb = (R.at(j)! * Math.PI) / 180;
      const [p1x, p1y, p2x, p2y] = closest(
        X.at(i)! - Math.sin(ta) * la, Y.at(i)! + Math.cos(ta) * la,
        X.at(i)! + Math.sin(ta) * la, Y.at(i)! - Math.cos(ta) * la,
        X.at(j)! - Math.sin(tb) * lb, Y.at(j)! + Math.cos(tb) * lb,
        X.at(j)! + Math.sin(tb) * lb, Y.at(j)! - Math.cos(tb) * lb,
      );
      let nx = p2x - p1x, ny = p2y - p1y;
      const d = Math.sqrt(nx * nx + ny * ny);
      const gap = d - (ra + rb);
      if (gap >= 0) {
        // 살짝 떨어져야 "다시 닿을 수 있음"으로 친다 (붙었다 떨어졌다 하며 소리가 겹치지 않게)
        if (gap > 1.5 && s.touch.at(k) === 1) s.touch[k] = 0;
        continue;
      }
      if (d > 1e-4) {
        nx /= d;
        ny /= d;
      } else {
        nx = gx >= 0 ? 1 : -1;
        ny = 0;
      }
      const ma = a.w * a.h, mb = b.w * b.h, sum = ma + mb;
      // 겹친 만큼 무게 반비례로 나눠 밀어낸다
      const push = -gap;
      s.ox[i] = s.ox.at(i)! - nx * push * (mb / sum);
      s.oy[i] = s.oy.at(i)! - ny * push * (mb / sum);
      s.ox[j] = s.ox.at(j)! + nx * push * (ma / sum);
      s.oy[j] = s.oy.at(j)! + ny * push * (ma / sum);
      // 서로 다가오던 속도 (음수 = 다가옴)
      const vrel = (TX.at(j)! - TX.at(i)!) * nx + (TY.at(j)! - TY.at(i)!) * ny;
      if (vrel < 0) {
        const J = (-(1 + BOUNCE) * vrel) / (1 / ma + 1 / mb);
        s.vx[i] = s.vx.at(i)! - (J / ma) * nx;
        s.vy[i] = s.vy.at(i)! - (J / ma) * ny;
        s.vx[j] = s.vx.at(j)! + (J / mb) * nx;
        s.vy[j] = s.vy.at(j)! + (J / mb) * ny;
      }
      if (s.touch.at(k) !== 1) {
        s.touch[k] = 1;
        // 처음 그릴 때 겹쳐 있던 병, 살며시 기대는 병은 소리 없음
        if (s.ready && -vrel > VMIN) {
          const loud = Math.min(1, (-vrel - VMIN) / (VMAX - VMIN));
          // 가까이 떠 있는 큰 병일수록 조금 더 크게
          hit = Math.max(hit, loud * (0.6 + 0.4 * (a.depth + b.depth) / 2));
        }
      }
    }
  }

  // 화면 밖으로 밀려나지 않게
  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    const minX = b.w * 0.35, maxX = W - b.w * 0.35, minY = b.h * 0.4, maxY = H - b.h * 0.4;
    if (X.at(i)! < minX) {
      s.ox[i] = s.ox.at(i)! + (minX - X.at(i)!);
      s.vx[i] = Math.abs(s.vx.at(i)!) * 0.5;
      X[i] = minX;
    } else if (X.at(i)! > maxX) {
      s.ox[i] = s.ox.at(i)! - (X.at(i)! - maxX);
      s.vx[i] = -Math.abs(s.vx.at(i)!) * 0.5;
      X[i] = maxX;
    }
    if (Y.at(i)! < minY) {
      s.oy[i] = s.oy.at(i)! + (minY - Y.at(i)!);
      s.vy[i] = Math.abs(s.vy.at(i)!) * 0.5;
      Y[i] = minY;
    } else if (Y.at(i)! > maxY) {
      s.oy[i] = s.oy.at(i)! - (Y.at(i)! - maxY);
      s.vy[i] = -Math.abs(s.vy.at(i)!) * 0.5;
      Y[i] = maxY;
    }
  }

  // 밀어낸 뒤의 실제 위치로 다시 그린다
  for (let i = 0; i < n; i++) {
    const b = m.at(i)!;
    const bx = b.x + b.ax * (0.72 * Math.sin(t * b.wx + b.px) + 0.28 * Math.sin(t * b.wx * 2.7 + b.py));
    const by = b.y + b.ay * (0.72 * Math.sin(t * b.wy + b.py) + 0.28 * Math.sin(t * b.wy * 2.3 + b.px));
    X[i] = Math.min(Math.max(bx + s.ox.at(i)!, b.w * 0.35), W - b.w * 0.35);
    Y[i] = Math.min(Math.max(by + s.oy.at(i)!, b.h * 0.4), H - b.h * 0.4);
    s.lx[i] = X.at(i)!;
    s.ly[i] = Y.at(i)!;
  }
  s.ready = true;
  return { x: X, y: Y, r: R, hit };
}
