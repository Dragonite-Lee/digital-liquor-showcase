import { useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { clink } from '@/lib/clink';
import { seeded } from '@/lib/seeded';
import type { Bottle } from '@/store';
import { color } from '@/theme';

import { BottleImage } from './BottleImage';

const TAU = Math.PI * 2;

type Body = {
  bottle: Bottle;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number; // 0 = 멀리, 1 = 가까이
  ax: number;
  ay: number;
};

export const bottleRatio = (b: Bottle) =>
  b.width && b.height ? Math.min(0.9, Math.max(0.28, b.width / b.height)) : 0.42;

/** 화면을 느슨한 칸으로 나눠 병의 중심 자리를 정한다. 병이 늘면 조금씩 작아진다. */
function layout(bottles: Bottle[], W: number, H: number): Body[] {
  const n = bottles.length;
  if (!n || !W || !H) return [];
  const cols = Math.max(2, Math.ceil(Math.sqrt((n * W) / (H * 0.62))));
  const rows = Math.ceil(n / cols);
  const cw = W / cols;
  const ch = H / rows;
  const baseH = Math.min(220, ch * 0.95, cw * 2.2);

  // 최근 병이 늘 같은 구석에 몰리지 않게 자리를 섞는다
  const order = bottles
    .map((b, i) => ({ b, k: seeded(b.id, 11), i }))
    .sort((p, q) => p.k - q.k || p.i - q.i);

  return order.map(({ b }, slot) => {
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const depth = seeded(b.id, 7);
    const h = baseH * (0.72 + depth * 0.28);
    const w = h * bottleRatio(b);
    const x = (col + 0.5) * cw + (seeded(b.id, 8) - 0.5) * cw * 0.24;
    const y = (row + 0.5) * ch + (seeded(b.id, 9) - 0.5) * ch * 0.24;
    return {
      bottle: b,
      x,
      y,
      w,
      h,
      depth,
      // 떠다니되 화면 밖으로는 나가지 않게, 가장자리까지 남은 거리로 폭을 제한한다
      ax: Math.max(0, Math.min(cw * 0.42, x - w * 0.6, W - x - w * 0.6)),
      ay: Math.max(0, Math.min(ch * 0.36, y - h * 0.5, H - y - h * 0.5)),
    };
  });
}

/** 병마다 정해진 떠다니는 길 (그리기와 부딪힘 계산이 같은 값을 쓴다) */
type Motion = { x: number; y: number; w: number; h: number; depth: number; ax: number; ay: number; wx: number; wy: number; px: number; py: number };

const motionOf = (body: Body): Motion => {
  const id = body.bottle.id;
  return {
    x: body.x,
    y: body.y,
    w: body.w,
    h: body.h,
    depth: body.depth,
    ax: body.ax,
    ay: body.ay,
    wx: TAU / (17 + seeded(id, 1) * 14),
    wy: TAU / (13 + seeded(id, 2) * 12),
    px: seeded(id, 4) * TAU,
    py: seeded(id, 5) * TAU,
  };
};

type DrifterProps = { body: Body; clock: SharedValue<number>; fresh: boolean; onOpen: (id: string) => void };

const Drifter = memo(function Drifter({ body, clock, fresh, onOpen }: DrifterProps) {
  const id = body.bottle.id;
  // 서로 다른 느린 주기 두 개를 겹쳐 같은 길을 되풀이하지 않는 것처럼 보이게 한다
  const wx = TAU / (17 + seeded(id, 1) * 14);
  const wy = TAU / (13 + seeded(id, 2) * 12);
  const wr = TAU / (19 + seeded(id, 3) * 16);
  const px = seeded(id, 4) * TAU;
  const py = seeded(id, 5) * TAU;
  const spin = 4 + seeded(id, 6) * 7;
  const { ax, ay } = body;

  // 방금 담은 병은 작게 시작해 통 하고 튀어나온다
  const pop = useSharedValue(fresh ? 0.15 : 1);
  useEffect(() => {
    if (fresh) pop.value = withSpring(1, { damping: 9, stiffness: 110 });
  }, [fresh, pop]);

  const drift = useAnimatedStyle(() => {
    const t = clock.value;
    return {
      transform: [
        { translateX: ax * (0.72 * Math.sin(t * wx + px) + 0.28 * Math.sin(t * wx * 2.7 + py)) },
        { translateY: ay * (0.72 * Math.sin(t * wy + py) + 0.28 * Math.sin(t * wy * 2.3 + px)) },
        { rotate: `${spin * Math.sin(t * wr + px + py)}deg` },
        { scale: pop.value },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: body.x - body.w / 2,
          top: body.y - body.h / 2,
          width: body.w,
          height: body.h,
          zIndex: fresh ? 200 : Math.round(body.depth * 100),
          opacity: 0.78 + body.depth * 0.22,
        },
        drift,
      ]}
    >
      <Pressable
        onPress={() => onOpen(id)}
        accessibilityRole="button"
        accessibilityLabel={`${body.bottle.name || '이름 없는 병'} 자세히 보기`}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { opacity: 0.7 }]}
      >
        <BottleImage bottle={body.bottle} style={StyleSheet.absoluteFill} sticker />
      </Pressable>
    </Animated.View>
  );
});

const DUST = Array.from({ length: 16 }, (_, i) => `dust${i}`);

function Dust({ id, clock }: { id: string; clock: SharedValue<number> }) {
  const w = TAU / (3 + seeded(id, 1) * 5);
  const p = seeded(id, 2) * TAU;
  const size = 1.5 + seeded(id, 3) * 2;
  const twinkle = useAnimatedStyle(() => ({ opacity: 0.08 + 0.4 * (0.5 + 0.5 * Math.sin(clock.value * w + p)) }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: `${seeded(id, 4) * 100}%`,
          top: `${seeded(id, 5) * 100}%`,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: color.glow,
        },
        twinkle,
      ]}
    />
  );
}

type FieldProps = { bottles: Bottle[]; freshId: string | null; onOpen: (id: string) => void };

export function FloatingField({ bottles, freshId, onOpen }: FieldProps) {
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // 홈이 보일 때만 움직이고 소리를 낸다 (진열장·마이페이지로 가 있는 동안은 멈춤)
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const bodies = useMemo(() => layout(bottles, size.w, size.h), [bottles, size.w, size.h]);
  const motions = useMemo(() => bodies.map(motionOf), [bodies]);

  // 병 두 개가 지금 닿아 있는지 (i * n + j). 닿기 시작하는 순간에만 소리를 낸다.
  const touching = useSharedValue<number[]>([]);
  const primed = useSharedValue(false);
  useEffect(() => {
    touching.value = [];
    primed.value = false;
  }, [motions, touching, primed]);

  useFrameCallback((frame) => {
    // 프레임 간격을 더해 간다: 다시 켜져도(홈으로 돌아오면) 병이 제자리로 튀지 않게
    const t = clock.value + (frame.timeSincePreviousFrame ?? 0) / 1000;
    clock.value = t;
    const m = motions;
    const n = m.length;
    if (n < 2) return;
    const cx: number[] = [];
    const cy: number[] = [];
    for (let i = 0; i < n; i++) {
      const b = m.at(i)!;
      cx.push(b.x + b.ax * (0.72 * Math.sin(t * b.wx + b.px) + 0.28 * Math.sin(t * b.wx * 2.7 + b.py)));
      cy.push(b.y + b.ay * (0.72 * Math.sin(t * b.wy + b.py) + 0.28 * Math.sin(t * b.wy * 2.3 + b.px)));
    }
    const first = !primed.value;
    let hit = -1;
    // 바깥 변수(hit)를 바꿔야 해서 modify 대신 복사본을 고쳐 다시 넣는다
    const flags = touching.value.slice();
    for (let i = 0; i < n; i++) {
      const a = m.at(i)!;
      for (let j = i + 1; j < n; j++) {
        const b = m.at(j)!;
        // 병 그림에는 여백이 있어 상자보다 조금 안쪽에서 닿은 걸로 본다
        const near =
          Math.abs(cx.at(i)! - cx.at(j)!) < (a.w + b.w) * 0.5 * 0.62 &&
          Math.abs(cy.at(i)! - cy.at(j)!) < (a.h + b.h) * 0.5 * 0.7;
        const k = i * n + j;
        const was = flags.at(k) === 1;
        if (near && !was) {
          flags[k] = 1;
          // 처음 그릴 때 이미 겹쳐 있던 병은 소리 없이 넘어간다
          if (!first) hit = Math.max(hit, (a.depth + b.depth) / 2);
        } else if (!near && was) {
          flags[k] = 0;
        }
      }
    }
    touching.value = flags;
    primed.value = true;
    if (hit >= 0) runOnJS(clink)(hit);
  }, !still && focused);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {DUST.map((id) => (
          <Dust key={id} id={id} clock={clock} />
        ))}
      </View>
      {bodies.map((body) => (
        <Drifter key={body.bottle.id} body={body} clock={clock} fresh={body.bottle.id === freshId} onOpen={onOpen} />
      ))}
    </View>
  );
}
