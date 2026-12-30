import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { HandIcon } from '@/components/HandIcon';
import { font, paper } from '@/theme';

// 피그마 "술병 진열하기" 화면(병 상세·촬영 뒤 확인)이 함께 쓰는 조각들.

const PAPER = require('../../../assets/ui/paper.png');

const CREDIT = require('../../../assets/ui/icon-credit.png');

/** 종이 배경 + 왼쪽 남은 테마 크레딧 + 가운데 제목 + 오른쪽 닫기 */
export function PaperScreen({
  title,
  onClose,
  credits,
  onCredits,
  children,
}: {
  title: string;
  onClose: () => void;
  /** 남은 테마 크레딧. undefined면 왼쪽을 비운다 */
  credits?: number | null;
  onCredits?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <Image source={PAPER} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        {credits === undefined ? (
          <View style={styles.wide} />
        ) : (
          <Pressable
            onPress={onCredits}
            disabled={!onCredits}
            accessibilityRole="button"
            accessibilityLabel={t.credits.left(credits ?? 0)}
            hitSlop={8}
            style={[styles.wide, styles.credit]}
          >
            <Image source={CREDIT} style={styles.creditIcon} contentFit="contain" />
            <Text style={styles.creditText}>{t.credits.count(credits ?? '–')}</Text>
          </Pressable>
        )}
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.close} hitSlop={12} style={[styles.wide, styles.closeSide]}>
          <HandIcon name="close" size={23} />
        </Pressable>
      </View>
      {children}
    </View>
  );
}

export function SmallText({ children, tone = 'ink' }: { children: ReactNode; tone?: 'ink' | 'accent' | 'soft' }) {
  return <Text style={[styles.small, tone === 'accent' && styles.accent, tone === 'soft' && styles.soft]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: paper.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  // 시안 헤더: 좌우 60×23 칸, 가운데 제목
  wide: { width: 60, height: 23, justifyContent: 'center' },
  closeSide: { alignItems: 'flex-end' },
  credit: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 6 },
  // 시안 Icon-credit 54×23: 그림 18.75×17.25 + 손글씨 18
  creditIcon: { width: 24, height: 23 },
  creditText: { fontFamily: font.hand, fontSize: 16, color: paper.ink },
  title: { fontFamily: font.hand, fontSize: 18, color: paper.ink, textAlign: 'center' },
  small: { fontFamily: font.hand, fontSize: 14, color: paper.ink },
  accent: { color: paper.accent },
  soft: { color: paper.inkSoft },
});
