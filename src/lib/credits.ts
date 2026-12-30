import { Alert, Platform } from 'react-native';
import Purchases, { type PurchasesError, type PurchasesPackage } from 'react-native-purchases';

import { lang, t } from '@/i18n';
import { useCellar } from '@/store';

import { authHeaders, currentUserId } from './supabase';

const URL = process.env.EXPO_PUBLIC_CLASSIFY_URL?.replace(/classify-bottle$/, 'credits');

/**
 * 테마 크레딧: 그림 한 장 = 1개. 잔액의 정본은 서버(credits 테이블)이고 앱은 사본만 들고 있다.
 * - 로그인(Apple·Google)하면 계정마다 한 번 10개 (credits 함수가 지급)
 * - 충전은 소모성 인앱 상품. RevenueCat 웹훅이 서버 잔액을 올린다.
 *
 * 결제: RevenueCat. 앱 사용자 id = Supabase 사용자 id (웹훅이 그 id로 서버 잔액을 올린다).
 */

/** RevenueCat iOS 공개 키 (앱에 들어가도 되는 키). 비밀 키(sk_)는 절대 넣지 않는다 */
const RC_IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? 'appl_UrbLtWPwrKGHsaRcIXNXQSSDsPY';

export type Pack = {
  /** App Store Connect 제품 ID (소모성) */
  id: string;
  credits: number;
  /** 한국 스토어 가격(원). 스토어 가격을 못 받았을 때 한국어 화면에서만 쓴다 */
  won: number;
};

export const WELCOME_CREDITS = 10;

export const PACKS: Pack[] = [
  { id: 'kr.dragonite.suljang.credits.10', credits: 10, won: 2200 },
  { id: 'kr.dragonite.suljang.credits.20', credits: 20, won: 3300 },
  { id: 'kr.dragonite.suljang.credits.50', credits: 50, won: 7700 },
  { id: 'kr.dragonite.suljang.credits.100', credits: 100, won: 15000 },
];

/** 스토어가 주는 현지 가격 */
export type StorePrice = { text: string; amount: number; currency: string };
export type StorePrices = Record<string, StorePrice>;

/** 통화에 맞춘 표기. 한국어 화면의 원화는 "2,200원" */
function money(amount: number, currency: string): string {
  if (currency === 'KRW' && lang === 'ko') return `${Math.round(amount).toLocaleString('ko-KR')}원`;
  try {
    return new Intl.NumberFormat(lang, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/**
 * 충전 목록 한 줄: 가격, "1회 당 165원", 할인율 "-25%" (10회짜리는 할인 없음).
 * 스토어 가격을 아직 못 받았으면 한국어 화면은 원화 가격을, 다른 언어는 빈 값을 돌려준다 (틀린 통화를 보여 주지 않게).
 */
export function packLine(p: Pack, store: StorePrices): { price: string; each: string | null; off: string | null } {
  const own = store[p.id];
  const first = store[PACKS[0].id];
  const real = own && first && own.currency === first.currency;
  if (!own && lang !== 'ko') return { price: '', each: null, off: null };
  const amount = own?.amount ?? p.won;
  const currency = own?.currency ?? 'KRW';
  const base = real ? first.amount / PACKS[0].credits : PACKS[0].won / PACKS[0].credits;
  const off = real || !own ? Math.round((1 - amount / p.credits / base) * 100) : 0;
  return {
    price: own?.text ?? money(amount, currency),
    each: t.credits.each(money(amount / p.credits, currency)),
    off: off > 0 ? `-${off}%` : null,
  };
}

/** 그림을 그리려는데 테마 크레딧이 없다 (서버 402) */
export class NoCreditsError extends Error {
  constructor() {
    super(t.credits.none);
  }
}

/**
 * 서버에서 잔액을 받아 온다. 로그인한 계정이면 이때 첫 10개가 들어온다.
 * 실패하면 null (화면은 가지고 있던 사본을 쓴다).
 */
export async function refreshCredits(): Promise<number | null> {
  if (!URL) return null;
  try {
    const res = await fetch(URL, { method: 'POST', headers: await authHeaders() });
    if (!res.ok) return null;
    const body = (await res.json()) as { balance?: number };
    if (typeof body.balance !== 'number') return null;
    useCellar.getState().setCredits(body.balance);
    return body.balance;
  } catch {
    return null;
  }
}

export const purchasesEnabled = Platform.OS === 'ios';

/** RevenueCat을 지금 Supabase 사용자로 준비한다. 쓸 수 없으면 false */
async function ready(): Promise<boolean> {
  if (!purchasesEnabled) return false;
  const userId = await currentUserId();
  if (!userId) return false;
  if (!(await Purchases.isConfigured())) {
    Purchases.configure({ apiKey: RC_IOS_KEY, appUserID: userId });
  } else if ((await Purchases.getAppUserID()) !== userId) {
    // 다른 계정으로 로그인해 사용자 id가 바뀌었다
    await Purchases.logIn(userId);
  }
  return true;
}

async function packages(): Promise<Map<string, PurchasesPackage>> {
  const offerings = await Purchases.getOfferings();
  const byProduct = new Map<string, PurchasesPackage>();
  const all = [offerings.current, ...Object.values(offerings.all)];
  for (const o of all) for (const p of o?.availablePackages ?? []) byProduct.set(p.product.identifier, p);
  return byProduct;
}

/** 스토어가 주는 현지 가격 (제품 ID별). 못 받으면 빈 객체 */
export async function storePrices(): Promise<StorePrices> {
  try {
    if (!(await ready())) return {};
    const out: StorePrices = {};
    for (const [id, p] of await packages()) {
      const { price, currencyCode, priceString } = p.product;
      const text = currencyCode === 'KRW' && lang === 'ko' ? money(price, 'KRW') : priceString;
      out[id] = { text, amount: price, currency: currencyCode };
    }
    return out;
  } catch {
    return {};
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 테마 크레딧 묶음을 산다. 결제가 끝나면 true (취소면 false).
 * 개수는 RevenueCat 웹훅이 서버에 올리므로, 몇 초 동안 잔액을 다시 받아 오며 기다린다.
 */
export async function buyPack(pack: Pack): Promise<boolean> {
  if (!(await ready())) {
    Alert.alert(t.credits.storeOffTitle, t.credits.tryLater);
    return false;
  }
  const before = useCellar.getState().credits ?? 0;
  try {
    const pkg = (await packages()).get(pack.id);
    if (!pkg) throw new Error(`상품을 찾지 못했어요 (${pack.id})`);
    await Purchases.purchasePackage(pkg);
  } catch (e) {
    if ((e as PurchasesError)?.userCancelled) return false;
    // Apple이 주는 문장 대신 우리 안내만, 원문은 개발 빌드에서만
    const detail = e instanceof Error ? e.message : String(e);
    Alert.alert(t.credits.failedTitle, `${t.credits.tryLater}${__DEV__ ? `\n\n${detail}` : ''}`);
    return false;
  }

  for (let i = 0; i < 10; i++) {
    const now = await refreshCredits();
    if (now !== null && now >= before + pack.credits) return true;
    await wait(1500);
  }
  Alert.alert(t.credits.pendingTitle, t.credits.pendingBody);
  return true;
}
