import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type Account,
  AuthCancelled,
  appleAvailable,
  currentAccount,
  deleteAccount,
  signOut,
  type Provider,
  signInWithApple,
  signInWithGoogle,
} from '@/lib/auth';
import { CreditCard, CREDIT_ART } from '@/components/account/CreditCard';
import { SocialButtons } from '@/components/account/SocialButtons';
import { HandIcon } from '@/components/HandIcon';
import { CreditSheet } from '@/components/themes/CreditSheet';
import { refreshCredits } from '@/lib/credits';
import { syncNow } from '@/lib/sync';
import { useCellar } from '@/store';
import { font, paper, space } from '@/theme';

const PAPER = require('../../assets/ui/paper.png');
const NAMES: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

/**
 * 마이페이지 겸 로그인: iOS는 Google·Apple, Android는 Google.
 * - 처음 실행(?welcome=1): 제목·그림·로그인 버튼만 (로그인 없이 이용하기 가능)
 * - 홈 오른쪽 위 계정 버튼: 마이페이지 (로그인 전/후)
 */
export default function Login() {
  const insets = useSafeAreaInsets();
  const { welcome } = useLocalSearchParams<{ welcome?: string }>();
  const markOnboarded = useCellar((s) => s.markOnboarded);
  const [apple, setApple] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState<Provider | 'delete' | 'signout' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const credits = useCellar((s) => s.credits);
  /** 로그인으로 방금 받은 테마 크레딧 */
  const [gift, setGift] = useState(0);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    appleAvailable().then(setApple);
    currentAccount()
      .then(setAccount)
      .catch(() => setAccount({ linked: false }));
    refreshCredits();
  }, []);

  const close = () => {
    markOnboarded();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const run = async (provider: Provider) => {
    setError(null);
    setBusy(provider);
    try {
      await (provider === 'apple' ? signInWithApple() : signInWithGoogle());
      setAccount(await currentAccount());
      markOnboarded();
      // 로그인한 계정이면 서버가 이때 첫 테마 크레딧을 준다 (계정마다 한 번)
      const before = useCellar.getState().credits ?? 0;
      const after = await refreshCredits();
      if (after !== null && after > before) setGift(after - before);
      // 이 기기의 진열장을 계정에 올리고, 계정에 있던 병을 받아 온다
      syncNow();
      // 처음 실행 화면에서 로그인했으면 바로 홈으로
      if (welcome) close();
    } catch (e) {
      if (!(e instanceof AuthCancelled)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmSignOut = () =>
    Alert.alert('로그아웃할까요?', '이 폰에서는 남은 테마 크레딧이 보이지 않아요. 같은 계정으로 다시 로그인하면 돌아와요. 진열장의 병은 그대로 남아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        onPress: async () => {
          setBusy('signout');
          setError(null);
          try {
            await signOut();
            setAccount({ linked: false });
            setGift(0);
            useCellar.getState().setCredits(0);
            refreshCredits();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const confirmDelete = () =>
    Alert.alert('계정을 삭제할까요?', '연결된 계정과 서버에 있는 기록·구매 정보가 지워져요. 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          setError(null);
          try {
            await deleteAccount();
            setAccount({ linked: false });
            useCellar.getState().setCredits(0);
            refreshCredits();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const header = (
    <View style={styles.head}>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="돌아가기" hitSlop={12} style={styles.headSide}>
        <HandIcon name="back" size={23} />
      </Pressable>
      <Text style={styles.headTitle} accessibilityRole="header">
        마이페이지
      </Text>
      <View style={styles.headSide} />
    </View>
  );

  const errorText = error ? (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {error}
    </Text>
  ) : null;

  // 처음 실행: 제목·그림·로그인 버튼 (피그마 28:1863)
  if (welcome && !account?.linked) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + space.l }]}>
        <Image source={PAPER} style={StyleSheet.absoluteFill} contentFit="cover" />
        <Text style={[styles.brand, { marginTop: 108 }]} accessibilityRole="header">
          호가술병
        </Text>
        <Image source={CREDIT_ART} style={styles.welcomeArt} contentFit="contain" accessible={false} />
        <View style={styles.bottom}>
          <SocialButtons apple={apple} busy={busy} onPress={run} />
          <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
            <Text style={styles.quiet}>로그인 없이 이용하기</Text>
          </Pressable>
          {errorText}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + space.l }]}>
      <Image source={PAPER} style={StyleSheet.absoluteFill} contentFit="cover" />
      {header}

      {account === null ? (
        <ActivityIndicator color={paper.ink} style={{ marginTop: 120 }} />
      ) : account.linked ? (
        // 로그인됨 (피그마 28:1925)
        <>
          <View style={styles.message}>
            <Text style={styles.lead}>
              {account.providers.length
                ? `${account.providers.map((p) => NAMES[p]).join(' · ')} 계정으로 이용 중입니다`
                : '로그인한 계정으로 이용 중입니다'}
            </Text>
            {gift > 0 && <Text style={styles.sub}>테마 크레딧 {gift}회를 받았어요</Text>}
          </View>
          <View style={styles.cardSlot}>
            <CreditCard count={credits} onCharge={() => setSheet(true)} />
          </View>
          <View style={styles.bottom}>
            <Pressable
              onPress={confirmSignOut}
              disabled={busy !== null}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primary, pressed && styles.dim]}
            >
              {busy === 'signout' ? <ActivityIndicator color={paper.cream} /> : <Text style={styles.primaryLabel}>로그아웃</Text>}
            </Pressable>
            <Pressable onPress={confirmDelete} disabled={busy !== null} accessibilityRole="button" hitSlop={10}>
              {busy === 'delete' ? <ActivityIndicator color={paper.inkSoft} /> : <Text style={styles.quiet}>회원탈퇴</Text>}
            </Pressable>
            {errorText}
          </View>
        </>
      ) : (
        // 로그인 안 함 (피그마 58:215)
        <>
          <View style={styles.message}>
            <Text style={styles.lead}>로그인하고 기록을 저장해 보세요</Text>
            <Text style={styles.sub}>
              앱 삭제 시 이미지 및 남은 크레딧이{'\n'}저장되지 않습니다
            </Text>
          </View>
          <View style={styles.cardSlot}>
            <CreditCard count={credits} onCharge={() => setSheet(true)} />
          </View>
          <View style={styles.bottom}>
            <SocialButtons apple={apple} busy={busy} onPress={run} />
            <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
              <Text style={styles.quiet}>로그인 없이 이용하기</Text>
            </Pressable>
            {errorText}
          </View>
        </>
      )}
      <CreditSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: paper.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10 },
  headSide: { width: 30, alignItems: 'center', paddingLeft: 6 },
  headTitle: { fontFamily: font.hand, fontSize: 18, color: paper.ink },
  brand: { fontFamily: font.hand, fontSize: 40, color: paper.ink, textAlign: 'center' },
  welcomeArt: { alignSelf: 'center', width: 225, height: 223, marginTop: 48 },
  message: { alignItems: 'center', gap: 11, marginTop: 40, marginBottom: 32, paddingHorizontal: 40 },
  lead: { fontFamily: font.sansMedium, fontSize: 18, lineHeight: 29, letterSpacing: -0.36, color: paper.ink, textAlign: 'center' },
  sub: { fontFamily: font.sans, fontSize: 14, lineHeight: 17, letterSpacing: -0.28, color: paper.ink, opacity: 0.8, textAlign: 'center' },
  // 크레딧 카드는 위 안내 문구와 아래 버튼 사이 가운데
  cardSlot: { flex: 1, justifyContent: 'center' },
  bottom: { marginTop: 'auto', paddingHorizontal: 15, gap: 24, alignItems: 'center' },
  primary: {
    alignSelf: 'stretch',
    height: 48,
    borderRadius: 8,
    backgroundColor: paper.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { fontFamily: font.sansMedium, fontSize: 18, letterSpacing: -0.36, color: paper.cream },
  quiet: { fontFamily: font.sansMedium, fontSize: 16, lineHeight: 19, letterSpacing: -0.32, color: paper.ink, opacity: 0.6 },
  error: { textAlign: 'center', fontSize: 13, color: '#9A3B2E', fontFamily: font.sans },
  dim: { opacity: 0.6 },
});
