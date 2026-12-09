import { useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilterChips } from '@/components/FilterChips';
import { FloatingField } from '@/components/FloatingField';
import { sampleBottles } from '@/lib/samples';
import { useCellar } from '@/store';
import { font, paper, space } from '@/theme';

const PAPER = require('../../assets/ui/paper.png');
const CAMERA = require('../../assets/ui/camera.png');
const CABINET = require('../../assets/ui/cabinet.png');
/** 마이페이지 아이콘 (글자 없음) */
const MYPAGE = require('../../assets/ui/icon-mypage.png');

/** 앱 이름 (홈 제목) */
export const APP_TITLE = '호가술병';

const openBottle = (id: string) => router.push({ pathname: '/bottle/[id]', params: { id } });

export default function Home() {
  const insets = useSafeAreaInsets();
  const [camera, askCamera] = useCameraPermissions();

  // 카메라 버튼: 권한이 없으면 화면을 옮기지 않고 그 자리에서 iOS 기본 권한 팝업을 띄운다.
  // 허용하면 바로 촬영 화면으로. 예전에 거절해서 다시 물을 수 없으면 설정으로 안내한다.
  const openCamera = async () => {
    if (camera?.granted) return router.push('/capture');
    if (camera && !camera.canAskAgain) {
      Alert.alert('카메라 권한이 꺼져 있어요', '설정에서 카메라를 켜면 술병을 찍을 수 있어요.', [
        { text: '취소', style: 'cancel' },
        { text: '설정 열기', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    const next = await askCamera();
    if (next.granted) router.push('/capture');
  };
  const bottles = useCellar((s) => s.bottles);
  const filter = useCellar((s) => s.filter);
  const justAdded = useCellar((s) => s.justAdded);
  const clearJustAdded = useCellar((s) => s.clearJustAdded);
  const addMany = useCellar((s) => s.addMany);
  const removeSamples = useCellar((s) => s.removeSamples);
  const added = justAdded ? bottles.find((b) => b.id === justAdded) : undefined;
  const hasSamples = __DEV__ && bottles.some((b) => b.id.startsWith('sample-'));

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(clearJustAdded, 2800);
    return () => clearTimeout(timer);
  }, [justAdded, clearJustAdded]);

  const shown = useMemo(
    () => (filter === 'all' ? bottles : bottles.filter((b) => b.category === filter)),
    [bottles, filter],
  );

  return (
    <View style={styles.screen}>
      <Image source={PAPER} style={StyleSheet.absoluteFill} contentFit="cover" />

      {/* 병은 머리글과 버튼 뒤까지 화면 전체를 떠다닌다 */}
      <View style={[StyleSheet.absoluteFill, { top: insets.top + 96, bottom: insets.bottom + 96 }]}>
        <FloatingField
          bottles={shown}
          freshId={justAdded}
          onOpen={openBottle}
        />
      </View>

      <View style={{ paddingTop: insets.top + space.s }} pointerEvents="box-none">
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {APP_TITLE}
          </Text>
        </View>
        <FilterChips />
      </View>

      {bottles.length === 0 && (
        <View style={styles.empty} pointerEvents="box-none">
          <Text style={styles.emptyBody}>아직 비어있어요{'\n'}기록하고 싶었던 술병을 찍어보세요</Text>
          {__DEV__ && (
            <Pressable onPress={() => addMany(sampleBottles())} accessibilityRole="button" style={styles.dev}>
              <Text style={styles.devLabel}>개발용: 샘플 병 18개 채우기</Text>
            </Pressable>
          )}
        </View>
      )}

      {hasSamples && (
        <Pressable
          onPress={removeSamples}
          accessibilityRole="button"
          style={[styles.dev, styles.devCorner, { bottom: insets.bottom + 34 }]}
        >
          <Text style={styles.devLabel}>샘플 지우기</Text>
        </Pressable>
      )}

      {added && (
        <Animated.View
          key={added.id}
          entering={FadeInDown.duration(260)}
          exiting={FadeOut.duration(400)}
          style={[styles.toast, { top: insets.top + 110 }]}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.toastText} numberOfLines={1}>
            {added.name ? `${added.name}, 진열장에 담았어요` : '진열장에 담았어요'}
          </Text>
        </Animated.View>
      )}

      <View style={[styles.dock, { paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
        <Pressable
          onPress={() => router.push('/cabinet')}
          accessibilityRole="button"
          accessibilityLabel="진열장 열기"
          style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        >
          <Image source={CABINET} style={styles.cabinetIcon} contentFit="contain" />
        </Pressable>

        <Pressable
          onPress={openCamera}
          accessibilityRole="button"
          accessibilityLabel="술병 찍기"
          style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}
        >
          <Image source={CAMERA} style={styles.shutterArt} contentFit="contain" />
        </Pressable>

        <Pressable
          onPress={() => router.push('/login')}
          accessibilityRole="button"
          accessibilityLabel="마이페이지"
          style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        >
          <Image source={MYPAGE} style={styles.mypageIcon} contentFit="contain" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: paper.bg },
  head: { alignItems: 'center', justifyContent: 'center', paddingTop: space.m, paddingBottom: space.xs },
  title: { fontFamily: font.hand, fontSize: 18, color: paper.ink },
  empty: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  // 피그마: Noto Sans Regular 16 / 줄 160% / 자간 -2%
  emptyBody: { fontFamily: font.sans, fontSize: 16, lineHeight: 25.6, letterSpacing: -0.32, color: paper.ink, textAlign: 'center' },
  dev: {
    marginTop: space.l,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: paper.inkSoft,
    borderStyle: 'dashed',
    justifyContent: 'center',
  },
  devCorner: { position: 'absolute', right: space.l, marginTop: 0, zIndex: 3 },
  devLabel: { fontSize: 12, color: paper.inkSoft },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '84%',
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    backgroundColor: paper.ink,
    boxShadow: '0 6px 16px rgba(90,60,30,0.25)',
    zIndex: 4,
  },
  toastText: { fontFamily: font.serifBold, fontSize: 14, color: paper.bg },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.l,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  side: { width: 72, alignItems: 'center' },
  // 글자 없는 아이콘만 (시안: 진열장 44×32, 마이페이지 40×33)
  cabinetIcon: { width: 44, height: 32 },
  mypageIcon: { width: 40, height: 33 },
  shutter: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  shutterArt: { width: 72, height: 72 },
  pressed: { opacity: 0.6 },
});
