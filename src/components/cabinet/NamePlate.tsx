import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, paper } from '@/theme';

const PLATE = require('../../../assets/ui/nameplate.png');
const RATIO = 164 / 46;

/** 선반 원목 띠에 붙은 흰 종이 이름표 (피그마 80×21, 손글씨 14 / 자간 -2% / #413836). 메모는 병 상세에서 본다. */
export const NamePlate = memo(function NamePlate({ name, width, height = width / RATIO }: { name: string; width: number; height?: number }) {
  return (
    <View style={[styles.plate, { width, height }]}>
      <Image source={PLATE} style={StyleSheet.absoluteFill} contentFit="fill" />
      <Text
        style={[styles.name, { fontSize: Math.max(8, height * 0.67), letterSpacing: -0.02 * height * 0.67, paddingHorizontal: width * 0.08 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {name || '이름 없는 병'}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  plate: { alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.hand, color: paper.ink, textAlign: 'center' },
});
