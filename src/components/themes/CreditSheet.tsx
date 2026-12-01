import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreditThumb } from '@/components/account/CreditCard';
import { buyPack, PACKS, type Pack, packNote, storePrices } from '@/lib/credits';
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
  // 스토어 현지 가격 (못 받으면 코드에 적힌 가격)
  const [prices, setPrices] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) storePrices().then(setPrices);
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="닫기" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <Text style={styles.title} accessibilityRole="header">
          테마 크레딧 충전하기
        </Text>

        <View style={styles.list}>
          {PACKS.map((p) => {
            const note = packNote(p);
            const price = prices[p.id] ?? p.price;
            return (
              <Pressable
                key={p.id}
                onPress={() => buy(p)}
                disabled={buying !== null}
                accessibilityRole="button"
                accessibilityLabel={`테마 크레딧 ${p.credits}회, ${price}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <CreditThumb />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{p.credits}회</Text>
                  <View style={styles.rowNote}>
                    <Text style={styles.each}>{note.each}</Text>
                    {note.off && <Text style={styles.off}>{note.off}</Text>}
                  </View>
                </View>
                {buying === p.id ? <ActivityIndicator color={paper.ink} /> : <Text style={styles.price}>{price}</Text>}
              </Pressable>
            );
          })}
        </View>

        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={10}>
          <Text style={styles.later}>다음에 구매할래요</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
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
