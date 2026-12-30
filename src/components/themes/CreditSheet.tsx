import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Dimensions, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { CreditThumb } from '@/components/account/CreditCard';
import { buyPack, PACKS, type Pack, packLine, type StorePrices, storePrices } from '@/lib/credits';
import { font, paper } from '@/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * 테마 크레딧 충전 (피그마 "Bottom Sheet" 58:697).
 * 크레딧이 없는데 "그리기"를 눌렀을 때, 그리고 마이페이지의 "충전하기"에서 연다.
 */
export function CreditSheet({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [buying, setBuying] = useState<string | null>(null);
  // 스토어 현지 가격 (아직 못 받았으면 packLine이 언어에 맞게 비우거나 원화로)
  const [prices, setPrices] = useState<StorePrices>({});

  useEffect(() => {
    if (visible) storePrices().then(setPrices);
  }, [visible]);

  // 어두운 배경은 바로 깔리고(짧게 페이드), 시트만 아래에서 올라온다. 닫을 땐 시트가 내려간 뒤 배경이 걷힌다.
  const [mounted, setMounted] = useState(visible);
  const dim = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(Dimensions.get('window').height)).current;
  useEffect(() => {
    const off = Dimensions.get('window').height;
    if (visible) {
      setMounted(true);
      slide.setValue(off);
      Animated.parallel([
        Animated.timing(dim, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.sequence([
        Animated.timing(slide, { toValue: off, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(dim, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]).start(({ finished }) => finished && setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const buy = async (pack: Pack) => {
    setBuying(pack.id);
    try {
      if (await buyPack(pack)) onClose();
    } finally {
      setBuying(null);
    }
  };

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: dim }]}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel={t.close} />
      </Animated.View>
      <Animated.View style={[styles.sheet, { paddingBottom: insets.bottom + 16, transform: [{ translateY: slide }] }]}>
        <View style={styles.handle} />
        <Text style={styles.title} accessibilityRole="header">
          {t.credits.title}
        </Text>

        <View style={styles.list}>
          {PACKS.map((p) => {
            const note = packLine(p, prices);
            const price = note.price;
            return (
              <Pressable
                key={p.id}
                onPress={() => buy(p)}
                disabled={buying !== null}
                accessibilityRole="button"
                accessibilityLabel={t.credits.pack(p.credits, price)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <CreditThumb />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{t.credits.packName(p.credits)}</Text>
                  <View style={styles.rowNote}>
                    {note.each && <Text style={styles.each}>{note.each}</Text>}
                    {note.off && <Text style={styles.off}>{note.off}</Text>}
                  </View>
                </View>
                {buying === p.id ? <ActivityIndicator color={paper.ink} /> : <Text style={styles.price}>{price}</Text>}
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={10}>
          <Text style={styles.later}>{t.credits.later}</Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  fill: { flex: 1 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: paper.cream,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 24,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#C2C2C2', marginTop: 8, marginBottom: -12 },
  title: { fontFamily: font.sansMedium, fontSize: 18, lineHeight: 29, letterSpacing: -0.36, color: paper.ink },
  list: { alignSelf: 'stretch', gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: { fontFamily: font.sansMedium, fontSize: 16, letterSpacing: -0.32, color: paper.ink },
  rowNote: { flexDirection: 'row', gap: 4 },
  each: { fontFamily: font.sans, fontSize: 14, letterSpacing: -0.28, color: paper.ink },
  off: { fontFamily: font.sans, fontSize: 14, letterSpacing: -0.28, color: paper.sale },
  price: { fontFamily: font.sansMedium, fontSize: 16, letterSpacing: -0.32, color: paper.ink },
  later: { fontFamily: font.sansMedium, fontSize: 14, lineHeight: 17, letterSpacing: -0.28, color: paper.ink, opacity: 0.6 },
  pressed: { opacity: 0.55 },
});
