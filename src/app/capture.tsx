import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '@/i18n';
import { HandIcon } from '@/components/HandIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Review } from '@/components/capture/Review';
import { useCapture } from '@/lib/useCapture';
import { font, paper, space } from '@/theme';

const SHUTTER = require('../../assets/ui/button-camera.png');
const ALBUM = require('../../assets/ui/icon-plus.png');

// 누끼가 선명하도록 원본은 높은 화질로 받는다 (분류 서버로는 줄여서 보낸다)
const PHOTO_QUALITY = 0.85;

export default function Capture() {
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const capture = useCapture();
  const lifting = capture.stage === 'lifting';

  const shoot = async () => {
    const shot = await camera.current?.takePictureAsync({ quality: PHOTO_QUALITY });
    if (shot) await capture.process(shot.uri, shot.width, shot.height);
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: PHOTO_QUALITY });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) await capture.process(asset.uri, asset.width, asset.height);
  };

  // 권한이 없으면 따로 안내 화면 없이: 물어볼 수 있으면 iOS 기본 팝업, 거절하면 홈으로.
  // 설정에서 꺼서 다시 물을 수 없으면 설정 안내 알림을 띄우고 홈으로 돌아간다.
  useEffect(() => {
    if (!permission || permission.granted) return;
    if (permission.canAskAgain) {
      requestPermission().then((next) => {
        if (!next.granted) router.back();
      });
      return;
    }
    Alert.alert(t.camera.offTitle, t.camera.offBody, [
      { text: t.cancel, style: 'cancel', onPress: () => router.back() },
      {
        text: t.openSettings,
        onPress: () => {
          router.back();
          Linking.openSettings();
        },
      },
    ]);
    // 권한 상태가 정해졌을 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permission?.granted, permission?.canAskAgain, permission == null]);

  if (capture.stage === 'review' && capture.cut) {
    return (
      <>
        <StatusBar style="dark" />
        <Review capture={capture} cut={capture.cut} onSaved={() => router.back()} />
      </>
    );
  }

  const close = (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel={t.close}
      hitSlop={12}
      style={[styles.close, { top: insets.top + 18 }]}
    >
      <HandIcon name="close" size={23} tint={paper.cream} />
    </Pressable>
  );

  if (!permission) return <View style={styles.camera} />;

  if (!permission.granted) return <View style={styles.camera} />;

  return (
    <View style={styles.camera}>
      <StatusBar style="light" />
      {lifting && capture.photo ? (
        <Image source={{ uri: capture.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      )}

      {lifting ? (
        <View style={[StyleSheet.absoluteFill, styles.center, styles.dim]}>
          <ActivityIndicator size="large" color={paper.cream} />
          <Text style={styles.working}>{t.camera.lifting}</Text>
        </View>
      ) : (
        <>
          {close}
          <View style={[styles.guide, { top: insets.top + 40 }]} pointerEvents="none">
            <Text style={styles.guideText}>{t.camera.guide}</Text>
          </View>

          <View style={[styles.controls, { bottom: insets.bottom + 24 }]}>
            <Pressable
              onPress={pick}
              accessibilityRole="button"
              accessibilityLabel={t.camera.album}
              hitSlop={8}
              style={({ pressed }) => [styles.album, pressed && styles.pressed]}
            >
              <Image source={ALBUM} style={styles.albumIcon} contentFit="contain" />
            </Pressable>
            <Pressable
              onPress={shoot}
              accessibilityRole="button"
              accessibilityLabel={t.camera.shoot}
              style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}
            >
              <Image source={SHUTTER} style={styles.shutter} contentFit="contain" />
            </Pressable>
            <View style={styles.album} />
          </View>
        </>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.l },
  dim: { backgroundColor: 'rgba(65,56,54,0.6)' },
  working: { fontFamily: font.hand, fontSize: 18, color: paper.cream, marginTop: space.m },
  close: { position: 'absolute', right: 16, zIndex: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  // 피그마 "Guide": #413836 80% 띠(높이 30, 둥글기 6, 좌우 24) 위 Noto Sans Medium 16 / 자간 -2% 크림색
  guide: {
    position: 'absolute',
    alignSelf: 'center',
    height: 30,
    paddingHorizontal: 24,
    borderRadius: 6,
    justifyContent: 'center',
    backgroundColor: 'rgba(65,56,54,0.8)',
  },
  guideText: { fontFamily: font.sansMedium, fontSize: 16, letterSpacing: -0.32, color: paper.cream, textAlign: 'center' },
  // 촬영 버튼(80)이 가운데, 앨범(48)이 왼쪽 36에서 같은 높이 중심
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 36,
  },
  album: { width: 48, height: 48 },
  albumIcon: { width: 48, height: 48 },
  shutter: { width: 80, height: 80 },
  pressed: { opacity: 0.6 },
});
