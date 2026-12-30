import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { lang, t } from '@/i18n';
import { categoryLabel } from '@/lib/categories';
import { usedCategories, useCellar } from '@/store';
import { font, paper, space } from '@/theme';

const CHIP = require('../../assets/ui/chip.png');
const CHIP_ON = require('../../assets/ui/chip-on.png');

/** 모은 술에 있는 종류만 필터로 나온다. 병이 하나도 없으면 숨긴다. 피그마: 황동 명패 90×20, 사이 6 */
export function FilterChips() {
  const bottles = useCellar((s) => s.bottles);
  const filter = useCellar((s) => s.filter);
  const setFilter = useCellar((s) => s.setFilter);
  const used = usedCategories(bottles);

  if (used.length === 0) return null;

  const chips = [{ id: 'all' as const, label: t.home.all, count: bottles.length }].concat(
    used.map((u) => ({ id: u.id as never, label: categoryLabel(u.id), count: u.count })),
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {chips.map((chip) => {
        const on = filter === chip.id;
        return (
          <Pressable
            key={chip.id}
            onPress={() => setFilter(chip.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.home.chip(chip.label, chip.count)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <Image source={on ? CHIP_ON : CHIP} style={StyleSheet.absoluteFill} contentFit="fill" />
            <Text style={[styles.label, !on && styles.labelOff]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {chip.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  row: { paddingHorizontal: 16, gap: 6, paddingVertical: space.s },
  chip: { width: 90, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  // 가타카나 다섯 글자(ウイスキー)가 명패 안에 들어가게 일본어는 작게
  label: { fontFamily: font.hand, fontSize: lang === 'ja' ? 12 : 15, lineHeight: 20, color: paper.ink },
  labelOff: { opacity: 0.6 },
  pressed: { opacity: 0.7 },
});
