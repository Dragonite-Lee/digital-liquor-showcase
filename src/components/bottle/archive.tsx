import type React from 'react';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Animated, Keyboard, Platform, Pressable, type ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { t } from '@/i18n';
import { HandIcon } from '@/components/HandIcon';
import { CATEGORIES, type CategoryId } from '@/lib/categories';
import { THEMES, themeOf, type ThemeId } from '@/lib/themes';
import { font, paper } from '@/theme';

// 피그마 "술병 진열하기" (79:181 · 79:744 · 79:663 · 79:880): 촬영 뒤 확인과 병 상세가 함께 쓰는 조각들.

const CARD = require('../../../assets/ui/record-card.png');
const PLATE = require('../../../assets/ui/chip.png');
const PLATE_ON = require('../../../assets/ui/chip-on.png');
const FRAME = require('../../../assets/ui/info-frame.png');
// 안내 상자 왼쪽 견본 (배경 없는 병 그림)
const SAMPLES: Record<ThemeId, number> = {
  watercolor: require('../../../assets/themes/samples/watercolor.png'),
  monet: require('../../../assets/themes/samples/monet.png'),
  vangogh: require('../../../assets/themes/samples/vangogh.png'),
  crayon: require('../../../assets/themes/samples/crayon.png'),
};

const SIZE = 50;
const PLATE_W = 90;
const PLATE_GAP = 6;
const STEP = PLATE_W + PLATE_GAP;

// 시안 동그라미 그림 (고른 것은 테두리·그림자 포함이라 조금 크다: 106×104 @2x)
const DOTS: Record<ThemeId | 'original', { on: number; off: number }> = {
  original: { on: require('../../../assets/ui/theme-dots/original-on.png'), off: require('../../../assets/ui/theme-dots/original.png') },
  watercolor: { on: require('../../../assets/ui/theme-dots/watercolor-on.png'), off: require('../../../assets/ui/theme-dots/watercolor.png') },
  monet: { on: require('../../../assets/ui/theme-dots/monet-on.png'), off: require('../../../assets/ui/theme-dots/monet.png') },
  vangogh: { on: require('../../../assets/ui/theme-dots/vangogh-on.png'), off: require('../../../assets/ui/theme-dots/vangogh.png') },
  crayon: { on: require('../../../assets/ui/theme-dots/crayon-on.png'), off: require('../../../assets/ui/theme-dots/crayon.png') },
};

function Dot({
  kind,
  label,
  on,
  busy,
  onPress,
}: {
  kind: ThemeId | 'original';
  label: string;
  on: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, busy }}
      hitSlop={6}
      style={({ pressed }) => [styles.dot, pressed && styles.pressed]}
    >
      <Image source={on ? DOTS[kind].on : DOTS[kind].off} style={on ? styles.dotOn : styles.dotOff} contentFit="contain" />
      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator color={paper.cream} size="small" />
        </View>
      )}
    </Pressable>
  );
}

/** 원본 + 테마 넷. 고른 걸 다시 누르면 원본으로. */
export function ThemeRow({
  value,
  busy,
  onSelect,
}: {
  value: ThemeId | null;
  busy?: ThemeId | null;
  onSelect: (id: ThemeId | null) => void;
}) {
  return (
    <View style={styles.row}>
      <Dot kind="original" label={t.theme.original} on={value === null} onPress={() => onSelect(null)} />
      {THEMES.map((th) => (
        <Dot
          key={th.id}
          kind={th.id}
          label={t.theme.option(th.label)}
          on={value === th.id}
          busy={busy === th.id}
          onPress={() => onSelect(value === th.id ? null : th.id)}
        />
      ))}
    </View>
  );
}

/** 동그라미 아래 상자: 원본 안내, 또는 고른 테마 견본 + 필요한 크레딧 + 적용하기/구매 완료 */
export function ThemeInfo({
  theme,
  drawn,
  painting,
  error,
  onApply,
}: {
  theme: ThemeId | null;
  /** 고른 테마를 이 병에 이미 그렸는지 */
  drawn: boolean;
  painting: boolean;
  error?: string | null;
  onApply: () => void;
}) {
  if (!theme) {
    return (
      <View style={[styles.info, styles.infoCenter]}>
        <Image source={FRAME} style={StyleSheet.absoluteFill} contentFit="fill" />
        <Text style={styles.infoTitle}>{t.theme.originalInfo}</Text>
        <Text style={styles.need}>{t.theme.need(0)}</Text>
      </View>
    );
  }
  const chosen = themeOf(theme);
  return (
    <View>
      <View style={[styles.info, styles.infoRow]}>
        <Image source={FRAME} style={StyleSheet.absoluteFill} contentFit="fill" />
        <Image source={SAMPLES[theme]} style={styles.sample} contentFit="contain" accessibilityLabel={t.theme.sample(chosen.label)} />
        <View style={styles.infoText}>
          <Text style={styles.infoTitle}>{chosen.label}</Text>
          <Text style={styles.need}>{t.theme.need(drawn ? 0 : 1)}</Text>
        </View>
        <Pressable
          onPress={onApply}
          disabled={drawn || painting}
          accessibilityRole="button"
          accessibilityState={{ disabled: drawn, busy: painting }}
          style={({ pressed }) => [styles.apply, drawn && styles.applyDone, pressed && styles.pressed]}
        >
          {painting ? (
            <ActivityIndicator color={paper.cream} size="small" />
          ) : (
            <Text style={styles.applyLabel}>{drawn ? t.theme.owned : t.theme.apply}</Text>
          )}
        </Pressable>
      </View>
      {error ? <Text style={[styles.need, styles.error]}>{error}</Text> : null}
    </View>
  );
}

/** 종이 카드: 병 이름(연필로 고치기) · 기록 · 담은 날 · 주종 이름표 가로 줄 */
export function RecordCard({
  name,
  onName,
  nameBusy,
  namePlaceholder = t.bottle.name,
  memo,
  onMemo,
  date,
  category,
  categorySet = true,
  onCategory,
}: {
  name: string;
  onName: (v: string) => void;
  nameBusy?: boolean;
  namePlaceholder?: string;
  memo: string;
  onMemo: (v: string) => void;
  date: number;
  category: CategoryId;
  /** false면 아직 안 고른 것: 모든 이름표를 같은 밝기로 */
  categorySet?: boolean;
  onCategory: (id: CategoryId) => void;
}) {
  const nameInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  return (
    <View style={styles.card}>
      <Image source={CARD} style={StyleSheet.absoluteFill} contentFit="fill" />
      <View style={styles.cardText}>
        <View style={styles.titleRow}>
          <TextInput
            ref={nameInput}
            value={name}
            onChangeText={onName}
            placeholder={namePlaceholder}
            placeholderTextColor={paper.ink}
            style={styles.name}
            accessibilityLabel={t.bottle.name}
            // 긴 이름은 두 줄까지 보이고 카드가 그만큼 길어진다. 줄바꿈 키는 완료로.
            multiline
            scrollEnabled={false}
            returnKeyType="done"
            submitBehavior="blurAndSubmit"
          />
          {nameBusy ? (
            <ActivityIndicator color={paper.ink} size="small" />
          ) : (
            <Pressable onPress={() => nameInput.current?.focus()} accessibilityRole="button" accessibilityLabel={t.bottle.editName} hitSlop={10}>
              <HandIcon name="pen" size={24} />
            </Pressable>
          )}
        </View>
        <TextInput
          value={memo}
          onChangeText={onMemo}
          placeholder={t.bottle.memoHint}
          placeholderTextColor={paper.ink}
          style={styles.memo}
          multiline
          textAlignVertical="top"
          scrollEnabled
          accessibilityLabel={t.bottle.memo}
          maxLength={500}
        />
        <Text style={styles.date}>{t.date(new Date(date))}</Text>
      </View>

      <CategoryDial value={category} set={categorySet} onChange={onCategory} />
    </View>
  );
}

/**
 * 주종 다이얼: 아이폰 카메라 모드 고르기처럼 넘기면 가운데 이름표에 딱 멈추고 그게 골라진다.
 * 가운데는 진한 이름표로 조금 크게, 양옆은 멀어질수록 작고 흐리게. 이름표를 눌러도 가운데로 온다.
 */
function CategoryDial({ value, set, onChange }: { value: CategoryId; set: boolean; onChange: (id: CategoryId) => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const list = useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const start = Math.max(0, CATEGORIES.findIndex((c) => c.id === value));
  // 가운데 있는 이름표 (아직 안 골랐으면 손대기 전까지 -1: 진한 이름표 없음)
  const [active, setActive] = useState(set ? start : -1);
  const touched = useRef(set);
  const placed = useRef(false);

  const activeRef = useRef(active);
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    const id = x.addListener(({ value: v }) => {
      if (!touched.current) return;
      const i = Math.min(CATEGORIES.length - 1, Math.max(0, Math.round(v / STEP)));
      if (activeRef.current === i) return;
      activeRef.current = i;
      setActive(i);
      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
      change.current(CATEGORIES[i].id);
    });
    return () => x.removeListener(id);
  }, [x]);

  const side = Math.max(0, (width - PLATE_W) / 2);

  return (
    <Animated.ScrollView
      ref={list}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={STEP}
      decelerationRate="fast"
      style={styles.dial}
      contentContainerStyle={[styles.dialInner, { paddingHorizontal: side }]}
      scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
      onScrollBeginDrag={() => {
        touched.current = true;
      }}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        if (placed.current) return;
        placed.current = true;
        requestAnimationFrame(() => list.current?.scrollTo({ x: start * STEP, animated: false }));
      }}
    >
      {CATEGORIES.map((c, i) => {
        const range = [(i - 2) * STEP, (i - 1) * STEP, i * STEP, (i + 1) * STEP, (i + 2) * STEP];
        const scale = x.interpolate({ inputRange: range, outputRange: [0.8, 0.9, 1.1, 0.9, 0.8], extrapolate: 'clamp' });
        const opacity = x.interpolate({ inputRange: range, outputRange: [0.25, 0.55, 1, 0.55, 0.25], extrapolate: 'clamp' });
        const on = i === active;
        return (
          <Animated.View key={c.id} style={{ transform: [{ scale }], opacity }}>
            <Pressable
              onPress={() => {
                touched.current = true;
                list.current?.scrollTo({ x: i * STEP, animated: true });
              }}
              accessibilityRole="button"
              accessibilityLabel={t.bottle.category(c.label)}
              accessibilityState={{ selected: on }}
              hitSlop={{ top: 8, bottom: 8 }}
              style={styles.plate}
            >
              <Image source={on ? PLATE_ON : PLATE} style={StyleSheet.absoluteFill} contentFit="fill" />
              <Text style={styles.plateLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{c.label}</Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </Animated.ScrollView>
  );
}

/** 하단: 저장 버튼 + 삭제하기 */
export function SaveBar({
  onSave,
  saving,
  disabled,
  onDelete,
  bottom,
}: {
  onSave: () => void;
  saving?: boolean;
  /** 바뀐 게 없으면 저장 버튼을 흐리게(50%) 막는다 */
  disabled?: boolean;
  onDelete: () => void;
  bottom: number;
}) {
  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      <Pressable
        onPress={onSave}
        disabled={saving || disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!(saving || disabled) }}
        style={({ pressed }) => [styles.save, disabled && styles.saveOff, (pressed || saving) && styles.pressed]}
      >
        {saving ? <ActivityIndicator color={paper.cream} /> : <Text style={styles.saveLabel}>{t.bottle.save}</Text>}
      </Pressable>
      <Pressable onPress={onDelete} accessibilityRole="button" hitSlop={8} style={styles.deleteHit}>
        {({ pressed }) => <Text style={[styles.delete, pressed && styles.pressed]}>{t.bottle.remove}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.5 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  dotOn: { width: 53, height: 52 },
  dotOff: { width: SIZE, height: SIZE },
  busy: {
    borderRadius: SIZE / 2,
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(65,56,54,0.45)',
  },

  info: { minHeight: 83, paddingVertical: 16 },
  infoCenter: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  sample: { width: 40, height: 56 },
  infoText: { flex: 1, gap: 4 },
  infoTitle: { fontFamily: font.sans, fontSize: 14, lineHeight: 22.4, letterSpacing: -0.28, color: paper.ink },
  need: { fontFamily: font.sans, fontSize: 13, lineHeight: 20.8, letterSpacing: -0.26, color: paper.sale },
  error: { marginTop: 6 },
  apply: {
    height: 24,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(65,56,54,0.8)',
  },
  applyDone: { opacity: 0.5 },
  applyLabel: { fontFamily: font.sansSemiBold, fontSize: 12, letterSpacing: -0.24, color: paper.cream },

  // 시안 172. 이름이 두 줄이면 한 줄만큼 길어진다
  card: { minHeight: 172 },
  // 종이 그림의 찢긴 가장자리(좌우 6·위 9·아래 7pt) 안쪽으로 12씩
  cardText: { paddingTop: 21, paddingHorizontal: 18, paddingBottom: 51, gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minHeight: 24 },
  name: { flex: 1, minWidth: 0, maxHeight: 22.4 * 2, fontFamily: font.sansMedium, fontSize: 14, lineHeight: 22.4, letterSpacing: -0.28, color: paper.ink, padding: 0, margin: 0 },
  memo: { height: 20.8 * 2, fontFamily: font.sans, fontSize: 13, lineHeight: 20.8, letterSpacing: -0.26, color: paper.ink, opacity: 0.8, padding: 0, margin: 0 },
  date: { fontFamily: font.sans, fontSize: 13, lineHeight: 20.8, letterSpacing: -0.26, color: paper.ink, opacity: 0.8, textAlign: 'right' },

  // 이름표 90×20, 사이 6 (홈 필터와 같은 크기)
  dial: { position: 'absolute', bottom: 15, left: 6, right: 6, height: 28 },
  dialInner: { gap: PLATE_GAP, alignItems: 'center' },
  plate: { width: PLATE_W, height: 20, alignItems: 'center', justifyContent: 'center' },
  plateLabel: { fontFamily: font.hand, fontSize: 13, color: '#000000' },

  bar: { paddingHorizontal: 15, paddingTop: 8, gap: 24, alignItems: 'stretch' },
  save: { paddingVertical: 12, paddingHorizontal: 16, minHeight: 49, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: paper.ink },
  saveOff: { opacity: 0.5 },
  saveLabel: { fontFamily: font.sansSemiBold, fontSize: 18, letterSpacing: -0.36, color: paper.cream },
  deleteHit: { alignSelf: 'stretch', alignItems: 'center' },
  delete: { fontFamily: font.sansMedium, fontSize: 16, lineHeight: 19.2, letterSpacing: -0.32, color: paper.ink, opacity: 0.6 },
});

/** 그리기 실패 안내 (하루 한도면 서버 문구 그대로) */
export function paintMessage(error: string | null | undefined, limitHit?: boolean): string | null {
  if (!error) return null;
  if (limitHit) return error;
  return `${t.theme.failed}${__DEV__ ? `\n개발용 — ${error}` : ''}`;
}

/**
 * 이름·기록을 고칠 때: 키보드가 올라오면 저장 버튼 줄은 키보드 바로 위로 붙고(아래 여백 줄임),
 * 화면은 맨 아래로 스크롤해서 기록 카드가 버튼 줄 위에 통째로 보이게 한다.
 */
export function useKeyboardLift() {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const shown = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd({ animated: true }));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      shown.remove();
      hide.remove();
    };
  }, []);
  return { scroll, keyboardOpen: open };
}
