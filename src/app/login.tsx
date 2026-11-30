import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { router } from 'expo-router';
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
import { CreditSheet } from '@/components/themes/CreditSheet';
import { refreshCredits, WELCOME_CREDITS } from '@/lib/credits';
import { syncNow } from '@/lib/sync';
import { useCellar } from '@/store';
import { font, paper, space } from '@/theme';

const PAPER = require('../../assets/ui/paper.png');
const ART = require('../../assets/icon.png');
const NAMES: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

/**
 * 계정 연결: iOS는 Apple·Google, Android는 Google.
 * 처음 실행 때 한 번 뜨고(나중에 하기 가능), 홈 오른쪽 위 계정 버튼으로 다시 연다.
 */
export default function Login() {
  const insets = useSafeAreaInsets();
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

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.l }]}>
      <Image source={PAPER} style={StyleSheet.absoluteFill} contentFit="cover" />

      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">
          호가술병
        </Text>
        {account === null ? null : account.linked ? (
          <>
            <Text style={styles.body}>
              {account.providers.map((p) => NAMES[p]).join(' · ') || '계정'}에 연결돼 있어요
              {account.email ? `\n${account.email}` : ''}
            </Text>
            {gift > 0 && <Text style={styles.gift}>테마 크레딧 {gift}개를 받았어요</Text>}
          </>
        ) : (
          <Text style={styles.body}>
            계정을 연결해 두면{'\n'}폰을 바꿔도 이어서 쓸 수 있어요{'\n'}
            <Text style={styles.gift}>로그인하면 테마 크레딧 {WELCOME_CREDITS}개를 드려요</Text>
          </Text>
        )}
      </View>

      <Image source={ART} style={styles.art} contentFit="contain" accessible={false} />

      <View style={styles.actions}>
        {account === null ? (
          <ActivityIndicator color={paper.ink} />
        ) : account.linked ? (
          <>
            <Pressable
              onPress={() => setSheet(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.google, pressed && styles.pressed]}
            >
              <Text style={styles.creditsLabel}>남은 테마 크레딧 {credits ?? 0}개 · 충전하기</Text>
            </Pressable>
            <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text style={styles.primaryLabel}>확인</Text>
            </Pressable>
            <View style={styles.footerLinks}>
              <Pressable onPress={confirmSignOut} disabled={busy !== null} accessibilityRole="button" hitSlop={10}>
                {busy === 'signout' ? <ActivityIndicator color={paper.inkSoft} /> : <Text style={styles.delete}>로그아웃</Text>}
              </Pressable>
              <Pressable onPress={confirmDelete} disabled={busy !== null} accessibilityRole="button" hitSlop={10}>
                {busy === 'delete' ? <ActivityIndicator color={paper.inkSoft} /> : <Text style={styles.delete}>계정 삭제</Text>}
              </Pressable>
            </View>
          </>
        ) : (
          <>
            {apple && (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={14}
                style={[styles.apple, busy !== null && styles.dim]}
                onPress={() => busy === null && run('apple')}
              />
            )}
            <Pressable
              onPress={() => run('google')}
              disabled={busy !== null}
              accessibilityRole="button"
              accessibilityLabel="Google로 계속하기"
              style={({ pressed }) => [styles.google, (pressed || (busy !== null && busy !== 'google')) && styles.pressed]}
            >
              {busy === 'google' ? (
                <ActivityIndicator color={paper.ink} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={paper.ink} />
                  <Text style={styles.googleLabel}>Google로 계속하기</Text>
                </>
              )}
            </Pressable>
            <Pressable onPress={close} accessibilityRole="button" hitSlop={12} style={styles.later}>
              <Text style={styles.laterLabel}>나중에 할게요</Text>
            </Pressable>
          </>
        )}
        {busy === 'apple' && <ActivityIndicator color={paper.ink} />}
        {error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
      </View>
      <CreditSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: paper.bg, paddingHorizontal: space.xl, justifyContent: 'space-between' },
  top: { marginTop: '14%', alignItems: 'center', gap: space.m },
  art: { alignSelf: 'center', width: 230, height: 230, borderRadius: 40, opacity: 0.95 },
  title: { fontFamily: font.hand, fontSize: 44, color: paper.ink },
  body: { fontFamily: font.hand, fontSize: 19, lineHeight: 27, color: paper.ink, textAlign: 'center' },
  gift: { fontFamily: font.hand, fontSize: 18, color: paper.accent, textAlign: 'center' },
  creditsLabel: { fontFamily: font.hand, fontSize: 18, color: paper.ink },
  actions: { gap: space.m, alignItems: 'stretch' },
  apple: { height: 52, width: '100%' },
  google: {
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FFFDF9',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(58,47,42,0.35)',
  },
  googleLabel: { fontSize: 17, fontWeight: '600', color: paper.ink },
  primary: { height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: paper.ink },
  primaryLabel: { fontSize: 17, fontWeight: '600', color: paper.bg },
  later: { alignSelf: 'center', paddingVertical: space.xs },
  laterLabel: { fontFamily: font.hand, fontSize: 18, color: paper.inkSoft },
  delete: { alignSelf: 'center', fontSize: 14, color: paper.inkSoft, textDecorationLine: 'underline' },
  footerLinks: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  error: { textAlign: 'center', fontSize: 13, color: '#9A3B2E' },
  pressed: { opacity: 0.6 },
  dim: { opacity: 0.5 },
});
