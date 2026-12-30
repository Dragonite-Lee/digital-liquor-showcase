import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { paintMessage, RecordCard, SaveBar, ThemeInfo, ThemeRow, useKeyboardLift } from '@/components/bottle/archive';
import { PaperScreen, SmallText } from '@/components/bottle/parts';
import { CreditSheet } from '@/components/themes/CreditSheet';
import { illustrateEnabled } from '@/lib/illustrate';
import { themeOf } from '@/lib/themes';
import type { Capture, Cut, GuessState } from '@/lib/useCapture';
import { useCellar } from '@/store';
import { font, paper } from '@/theme';

const HINT: Record<GuessState, string> = {
  reading: t.bottle.reading,
  found: '',
  missed: t.bottle.missed,
  off: t.bottle.typeIt,
};

/** 찍은 병을 확인하고 테마·이름·주종·기록을 정해 담는 단계 (병 상세와 같은 "술병 진열하기" 화면) */
export function Review({ capture, cut, onSaved }: { capture: Capture; cut: Cut; onSaved: () => void }) {
  const insets = useSafeAreaInsets();
  const { scroll, keyboardOpen } = useKeyboardLift();
  const { draft, guess } = capture;
  const reading = guess === 'reading';
  const credits = useCellar((s) => s.credits);
  const [sheet, setSheet] = useState(false);

  // 그리기: 테마 크레딧이 없는 게 확실하면 서버에 묻지 않고 충전 화면
  const drawChosen = () => {
    if (!capture.theme) return;
    if (credits === 0) return setSheet(true);
    capture.draw(capture.theme);
  };
  // 그림이 오면 그림, 아니면 누끼(또는 사진)
  const shown = capture.art ?? cut;
  const plain = !capture.art && !cut.lifted;
  const painting = capture.paint === 'painting';

  return (
    <PaperScreen title={t.bottle.screen} onClose={() => router.back()} credits={credits} onCredits={() => setSheet(true)}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.stage}>
            <Image
              source={{ uri: shown.uri }}
              style={[styles.bottle, plain && styles.plain]}
              contentFit={plain ? 'cover' : 'contain'}
              transition={400}
              accessibilityLabel={capture.art && capture.theme ? t.bottle.paintedAlt(themeOf(capture.theme).label) : t.bottle.shotAlt}
            />
            {painting && capture.theme && (
              <View style={styles.painting}>
                <ActivityIndicator color={paper.cream} size="small" />
                <Text style={styles.paintingText}>{t.bottle.painting(themeOf(capture.theme).label)}</Text>
              </View>
            )}
          </View>

          <View style={styles.body}>
            {!cut.lifted && (
              <SmallText tone="soft">{t.bottle.notLifted}</SmallText>
            )}
            {__DEV__ && cut.liftError && <SmallText tone="accent">개발용 — 원인: {cut.liftError}</SmallText>}

            {illustrateEnabled && (
              <View style={styles.themes}>
                <ThemeRow value={capture.theme} busy={capture.painting} onSelect={capture.choose} />
                <ThemeInfo
                  theme={capture.theme}
                  drawn={!!capture.art}
                  painting={painting}
                  error={paintMessage(capture.paintError, capture.limitHit)}
                  onApply={drawChosen}
                />
              </View>
            )}

            <View>
              <RecordCard
                name={draft.name}
                onName={capture.setName}
                nameBusy={reading}
                namePlaceholder={reading ? t.bottle.readingName : t.bottle.name}
                memo={draft.memo}
                onMemo={capture.setMemo}
                date={Date.now()}
                category={draft.category}
                categorySet={draft.category !== 'etc'}
                onCategory={capture.setCategory}
              />
              {HINT[guess] !== '' && <SmallText tone={guess === 'missed' ? 'accent' : 'ink'}>{HINT[guess]}</SmallText>}
              {__DEV__ && capture.guessError && <SmallText tone="accent">개발용 — 라벨: {capture.guessError}</SmallText>}
            </View>

            {capture.saveError && <SmallText tone="accent">{t.bottle.saveError}</SmallText>}
          </View>
        </ScrollView>
        <SaveBar
          bottom={keyboardOpen ? 12 : insets.bottom + 16}
          saving={capture.saving}
          onSave={async () => {
            if (await capture.save()) onSaved();
          }}
          onDelete={capture.reset}
        />
      </KeyboardAvoidingView>
      <CreditSheet
        visible={sheet || capture.noCredits}
        onClose={() => {
          setSheet(false);
          capture.clearNoCredits();
        }}
      />
    </PaperScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 24 },
  // 시안: 헤더 아래 16, 병 그림 200×200, 아래 24
  stage: { height: 200, marginTop: 16, alignItems: 'center', justifyContent: 'flex-end' },
  bottle: { width: 200, height: 200 },
  plain: { width: 150, borderRadius: 8 },
  body: { paddingHorizontal: 16, paddingTop: 24, gap: 24 },
  themes: { gap: 12 },
  painting: {
    position: 'absolute',
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 30,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: 'rgba(65,56,54,0.8)',
  },
  paintingText: { fontFamily: font.hand, fontSize: 14, color: paper.cream },
});
