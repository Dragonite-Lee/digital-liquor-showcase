import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { lang, t } from '@/i18n';
import { font, paper } from '@/theme';

// 손글씨 글꼴엔 é·ñ나 한자가 없고 작은 글씨의 영어 필기체는 읽기 어렵다. 한국어가 아니면 본문 글꼴로.
// 본문 글꼴은 y·j 꼬리가 아래로 길어 크기를 줄이고 줄 높이를 넉넉히 둔다.
const plain = lang !== 'ko';
const plateFont = plain ? font.sans : font.hand;

const PLATE = require('../../../assets/ui/nameplate.png');
const RATIO = 164 / 46;

// 손글씨 글자 폭 어림 (한글·가나·한자는 거의 정사각, 영문·숫자·공백은 절반쯤)
const textWidth = (text: string, size: number) =>
  [...text].reduce((w, ch) => w + size * (/[\u3040-\uD79D\uFF01-\uFF60]/.test(ch) ? 0.95 : 0.52), 0);

/**
 * 선반 원목 띠에 붙은 흰 종이 이름표 (피그마 80×21, 손글씨 / 자간 -2% / #413836). 메모는 병 상세에서 본다.
 * 한 줄에 들어가면 크게 한 줄, 넘치면 작게 두 줄로 가운데 정렬.
 */
export const NamePlate = memo(function NamePlate({ name, width, height = width / RATIO }: { name: string; width: number; height?: number }) {
  const text = name || t.unnamed;
  const pad = width * 0.08;
  const one = height * (plain ? 0.62 : 0.76);
  const fitsOne = textWidth(text, one) <= width - pad * 2;
  const size = fitsOne ? one : height * (plain ? 0.37 : 0.44);
  return (
    <View style={[styles.plate, { width, height }]}>
      <Image source={PLATE} style={StyleSheet.absoluteFill} contentFit="fill" />
      <Text
        style={[
          styles.name,
          { fontSize: size, lineHeight: fitsOne ? (plain ? height : undefined) : size * (plain ? 1.22 : 0.9), letterSpacing: -0.02 * size, paddingHorizontal: pad },
        ]}
        numberOfLines={fitsOne ? 1 : 2}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {text}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  plate: { alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: plateFont, color: paper.ink, textAlign: 'center' },
});
