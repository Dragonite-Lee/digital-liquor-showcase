import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '@/i18n';
import { font, paper } from '@/theme';

export const CREDIT_ART = require('../../../assets/ui/credit-art.png');

/** 카드 두 장이 겹친 모양 (뒤 카드는 3도 기울임). 피그마 "Credit Area" */
export function CreditCard({ count, onCharge }: { count: number | null; onCharge: () => void }) {
  return (
    <View style={styles.area}>
      {/* 앞 카드는 내용에 맞춰 커진다 (184×266). 뒤 카드는 같은 크기로 오른쪽 위에서 3도 기울어 있다 */}
      <View style={styles.front}>
        <View style={[StyleSheet.absoluteFill, styles.back]} />
        <View style={styles.card}>
          <Image source={CREDIT_ART} style={styles.art} contentFit="contain" accessible={false} />
          <View style={styles.texts}>
            <Text style={styles.label}>{t.credits.owned}</Text>
            <Text style={styles.count}>{t.credits.count(count ?? 0)}</Text>
          </View>
          <Pressable onPress={onCharge} accessibilityRole="button" hitSlop={10}>
            {({ pressed }) => <Text style={[styles.charge, pressed && styles.pressed]}>{t.credits.charge}</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** 충전 목록의 작은 썸네일 (같은 겹친 카드, 50×60) */
export function CreditThumb() {
  return (
    <View style={styles.thumbArea}>
      <View style={[styles.thumb, styles.thumbBack]} />
      <View style={styles.thumb}>
        <Image source={CREDIT_ART} style={styles.thumbArt} contentFit="contain" accessible={false} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignSelf: 'center', paddingTop: 16, paddingRight: 17 }, // 뒤 카드가 튀어나온 만큼 (피그마 Credit Area 201×282)
  front: { alignSelf: 'center' },
  // 피그마: 세로 정렬, 위아래 16 · 좌우 32, 사이 20, 둥글기 24, 흰색
  card: {
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: 'center',
    gap: 20,
  },
  back: { borderRadius: 24, backgroundColor: '#F8F9FA', transform: [{ translateX: 10 }, { translateY: -11 }, { rotate: '3deg' }] },
  art: { width: 120, height: 120 },
  texts: { alignItems: 'center' },
  label: { fontFamily: font.sans, fontSize: 14, lineHeight: 22, letterSpacing: -0.28, color: paper.ink },
  count: { fontFamily: font.sansSemiBold, fontSize: 16, lineHeight: 26, letterSpacing: -0.32, color: paper.ink },
  charge: {
    fontFamily: font.sansSemiBold,
    fontSize: 16,
    lineHeight: 26,
    letterSpacing: -0.32,
    color: paper.ink,
    textDecorationLine: 'underline',
  },
  pressed: { opacity: 0.5 },
  thumbArea: { width: 64, height: 65 },
  thumb: {
    position: 'absolute',
    left: 5,
    top: 4,
    width: 50,
    height: 60,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBack: { left: 7, top: 2, backgroundColor: '#F8F9FA', transform: [{ rotate: '3deg' }] },
  thumbArt: { width: 40, height: 40 },
});
