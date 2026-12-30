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

import { t } from '@/i18n';
import { clink } from '@/lib/clink';
import { seeded } from '@/lib/seeded';

import { emptyPhys, type Frame, type Motion, step } from './floatPhysics';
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
  speed: number;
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
  // 병이 적으면 조금 더 빨리 떠다니고, 빽빽하면 다들 느려진다 (그만큼 부딪힘도 약하고 조용하다)
  const crowd = Math.min(1.4, Math.max(0.45, 1.5 - n / 30));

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
      // 처음 자리만 칸에 나눠 고르게 흩고, 그 뒤로는 화면 어디로든 떠다닌다. 가까운(큰) 병이 조금 더 빠르다.
      speed: 14 * crowd * (0.75 + depth * 0.5),
    };
  });
}

/** 병마다 떠다니는 성격 (같은 병은 늘 같은 성격) */
const motionOf = (body: Body): Motion => {
  const id = body.bottle.id;
  return {
    x: body.x,
    y: body.y,
    w: body.w,
    h: body.h,
    depth: body.depth,
    speed: body.speed,
    // 가고 싶은 방향이 바뀌는 느린 주기 두 개 (병마다 달라서 같은 길을 함께 가지 않는다)
    wa: TAU / (23 + seeded(id, 1) * 20),
    wb: TAU / (37 + seeded(id, 2) * 26),
    pa: seeded(id, 4) * TAU,
    pb: seeded(id, 5) * TAU,
    wr: TAU / (19 + seeded(id, 3) * 16),
    spin: 4 + seeded(id, 6) * 7,
  };
};

type DrifterProps = { body: Body; index: number; pose: SharedValue<Frame>; fresh: boolean; onOpen: (id: string) => void };

const Drifter = memo(function Drifter({ body, index, pose, fresh, onOpen }: DrifterProps) {
  const id = body.bottle.id;

  // 방금 담은 병은 작게 시작해 통 하고 튀어나온다
  const pop = useSharedValue(fresh ? 0.15 : 1);
  useEffect(() => {
    if (fresh) pop.value = withSpring(1, { damping: 9, stiffness: 110 });
  }, [fresh, pop]);

  // 위치는 물리 계산(floatPhysics)이 매 프레임 정한다. 아직 없거나 움직임 줄이기 설정이면 제자리.
  const drift = useAnimatedStyle(() => {
    const f = pose.value;
    const x = f.x.at(index);
    const y = f.y.at(index);
    const r = f.r.at(index);
    return {
      transform: [
        { translateX: x == null ? 0 : x - body.x },
        { translateY: y == null ? 0 : y - body.y },
        { rotate: `${r ?? 0}deg` },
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
        accessibilityLabel={t.home.detail(body.bottle.name || t.unnamed)}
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

  // 튕김 상태와 이번 프레임 위치. 병 구성이 바뀌면 처음부터.
  const phys = useSharedValue(emptyPhys(0));
  const pose = useSharedValue<Frame>({ x: [], y: [], r: [], hit: -1 });
  useEffect(() => {
    phys.value = emptyPhys(motions.length);
    pose.value = { x: [], y: [], r: [], hit: -1 };
  }, [motions, phys, pose]);

  const W = size.w;
  const H = size.h;
  // 홈이 보일 때만 소리를 낸다 (UI 스레드에서 바로 확인)
  const live = useSharedValue(true);
  const frames = useFrameCallback((frame) => {
    const dt = (frame.timeSincePreviousFrame ?? 0) / 1000;
    // 프레임 간격을 더해 간다: 다시 켜져도(홈으로 돌아오면) 병이 제자리로 튀지 않게
    const t = clock.value + dt;
    clock.value = t;
    if (!motions.length) return;
    const s = phys.value;
    if (s.x.length !== motions.length) return;
    const f = step(s, motions, t, dt || 1 / 60, W, H);
    phys.value = s;
    pose.value = f;
    if (f.hit >= 0 && live.value) runOnJS(clink)(f.hit);
  }, false);

  // useFrameCallback의 두 번째 인자는 처음 한 번만 먹힌다. 다른 화면(촬영·마이페이지·진열장)으로 가면
  // 직접 멈춰야 움직임도 소리도 멈춘다.
  useEffect(() => {
    const on = !still && focused;
    live.value = on;
    frames.setActive(on);
  }, [frames, still, focused, live]);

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
      {bodies.map((body, i) => (
        <Drifter key={body.bottle.id} body={body} index={i} pose={pose} fresh={body.bottle.id === freshId} onOpen={onOpen} />
      ))}
    </View>
  );
}
