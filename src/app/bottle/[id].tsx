import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Image } from 'expo-image';

import { t } from '@/i18n';
import { paintMessage, RecordCard, SaveBar, ThemeInfo, ThemeRow, useKeyboardLift } from '@/components/bottle/archive';
import { PaperScreen } from '@/components/bottle/parts';
import { CreditSheet } from '@/components/themes/CreditSheet';
import { DailyLimitError, illustrateBottle, illustrateEnabled } from '@/lib/illustrate';
import { imageUri, keepImage } from '@/lib/images';
import { NoCreditsError } from '@/lib/credits';
import { themeOf, type ThemeId } from '@/lib/themes';
import { useCellar } from '@/store';
import { font, paper } from '@/theme';

/** 병 상세 (피그마 "술병 진열하기") */
export default function BottleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { scroll, keyboardOpen } = useKeyboardLift();
  const bottle = useCellar((s) => s.bottles.find((b) => b.id === id));
  const update = useCellar((s) => s.update);
  const showTheme = useCellar((s) => s.showTheme);
  const putArt = useCellar((s) => s.putArt);
  const remove = useCellar((s) => s.remove);
  const credits = useCellar((s) => s.credits);
  const [painting, setPainting] = useState<ThemeId | null>(null);
  const [paintError, setPaintError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  // 고른 테마 (아직 안 그렸으면 견본과 "그리기" 버튼만). 처음엔 지금 보여 주는 그림의 테마
  const [chosen, setChosen] = useState<ThemeId | null>(() => bottle?.theme ?? null);
  const [sheet, setSheet] = useState(false);
  // 이름·기록·주종은 "저장"을 눌러야 반영 (닫기는 그대로 둔다). 그린 그림은 크레딧을 쓴 것이라 바로 병에 남긴다.
  const [form, setForm] = useState(() => ({ name: bottle?.name ?? '', memo: bottle?.memo ?? '', category: bottle?.category ?? 'etc' }));

  if (!bottle) {
    return (
      <PaperScreen title={t.bottle.screen} onClose={() => router.back()}>
        <View style={styles.gone}>
          <Text style={styles.goneText}>{t.bottle.gone}</Text>
        </View>
      </PaperScreen>
    );
  }

  const drawn = Object.keys(bottle.arts ?? {}) as ThemeId[];

  /** 고른 테마로 그린다 (redraw면 서버 캐시를 건너뛰고 새로). 원본 사진이 남아 있으면 그걸로, 없으면 누끼로. */
  const paint = async (theme: ThemeId, redraw = false) => {
    if (painting) return;
    setChosen(theme);
    setPainting(theme);
    setPaintError(null);
    try {
      const opts = { bottleId: bottle.id, redraw };
      const art = bottle.photo
        ? await illustrateBottle(imageUri(bottle.photo), 1024, 1024 * (bottle.height / bottle.width || 1), theme, opts)
        : await illustrateBottle(imageUri(bottle.image), bottle.width, bottle.height, theme, { ...opts, png: !!bottle.sticker });
      const stamp = Date.now().toString(36);
      putArt(bottle.id, theme, {
        art: keepImage(art.uri, `${bottle.id}-art-${theme}-${stamp}`),
        artSticker: art.stickerUri ? keepImage(art.stickerUri, `${bottle.id}-art-sticker-${theme}-${stamp}`) : undefined,
      });
    } catch (e) {
      if (e instanceof NoCreditsError) setSheet(true);
      else {
        setPaintError(e instanceof Error ? e.message : String(e));
        setLimitHit(e instanceof DailyLimitError);
      }
    } finally {
      setPainting(null);
    }
  };

  // 고르기만 한다. 이미 그린 테마면 위 그림이 바로 바뀐다(무료). 진열장에 보이는 그림은 "저장"에서 바뀐다.
  const pickTheme = (theme: ThemeId | null) => {
    if (painting) return;
    setPaintError(null);
    setChosen(theme);
  };

  const shownTheme = chosen && drawn.includes(chosen) ? chosen : null;
  const changed =
    form.name !== (bottle.name ?? '') ||
    form.memo !== (bottle.memo ?? '') ||
    form.category !== bottle.category ||
    shownTheme !== (bottle.theme ?? null);

  const save = () => {
    update(bottle.id, form);
    showTheme(bottle.id, shownTheme);
    router.back();
  };

  // 고른 테마를 그렸으면 그 그림, 아니면 원본(누끼)
  const shownArt = chosen ? bottle.arts?.[chosen]?.art : undefined;
  const shownUri = imageUri(shownArt ?? bottle.image);

  const confirmRemove = () => {
    const go = () => {
      router.back();
      remove(bottle.id);
    };
    if (Platform.OS === 'web') return go();
    Alert.alert(t.bottle.removeTitle, t.bottle.removeBody, [
      { text: t.bottle.keep, style: 'cancel' },
      { text: t.bottle.remove, style: 'destructive', onPress: go },
    ]);
  };

  return (
    <PaperScreen title={t.bottle.screen} onClose={() => router.back()} credits={credits} onCredits={() => setSheet(true)}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.stage}>
            <Image
              source={{ uri: shownUri }}
              style={styles.bottle}
              contentFit="contain"
              contentPosition="bottom"
              transition={300}
              accessibilityLabel={form.name || t.unnamed}
            />
            {painting && (
              <View style={styles.painting}>
                <ActivityIndicator color={paper.cream} size="small" />
                <Text style={styles.paintingText}>{t.bottle.painting(themeOf(painting).label)}</Text>
              </View>
            )}
          </View>

          <View style={styles.body}>
            {illustrateEnabled && (
              <View style={styles.themes}>
                <ThemeRow value={chosen} busy={painting} onSelect={pickTheme} />
                <ThemeInfo
                  theme={chosen}
                  drawn={!!chosen && drawn.includes(chosen)}
                  painting={!!painting}
                  error={paintMessage(paintError, limitHit)}
                  onApply={() => {
                    if (!chosen) return;
                    if (credits === 0) setSheet(true);
                    else paint(chosen);
                  }}
                />
              </View>
            )}

            <RecordCard
              name={form.name}
              onName={(name) => setForm((f) => ({ ...f, name }))}
              memo={form.memo}
              onMemo={(memo) => setForm((f) => ({ ...f, memo }))}
              date={bottle.createdAt}
              category={form.category}
              onCategory={(category) => setForm((f) => ({ ...f, category }))}
            />
          </View>
        </ScrollView>
        <SaveBar bottom={keyboardOpen ? 12 : insets.bottom + 16} onSave={save} disabled={!changed} onDelete={confirmRemove} />
      </KeyboardAvoidingView>
      <CreditSheet visible={sheet} onClose={() => setSheet(false)} />
    </PaperScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 24 },
  // 시안: 헤더 아래 16, 병 그림 200×200, 아래 24
  stage: { height: 200, marginTop: 16, alignItems: 'center', justifyContent: 'flex-end' },
  bottle: { width: 200, height: 200 },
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
  body: { paddingHorizontal: 16, paddingTop: 24, gap: 24 },
  themes: { gap: 12 },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  goneText: { fontFamily: font.hand, fontSize: 16, color: paper.ink },
});
