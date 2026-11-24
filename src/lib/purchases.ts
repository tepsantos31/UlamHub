import { Linking, Platform } from 'react-native';
import Purchases, { CustomerInfo, PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { getSettings, setSettings } from '../storage/settings';

const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
const apiKey = Platform.OS === 'ios' ? IOS_KEY : ANDROID_KEY;

// The entitlement identifier configured in the RevenueCat dashboard —
// everything below checks this one entitlement, regardless of which product
// (monthly/annual) unlocked it.
const ENTITLEMENT_ID = 'ulamhub_premium';

export const purchasesConfigured = !!apiKey;

if (!purchasesConfigured) {
  console.warn(
    '⚠️  EXPO_PUBLIC_REVENUECAT_IOS_KEY / EXPO_PUBLIC_REVENUECAT_ANDROID_KEY are not set — the paywall falls back to a local mock subscription (no real purchase) until they are.',
  );
}

let configured = false;

/** Starts the RevenueCat SDK as this signed-in user — safe to call multiple
 * times, a no-op after the first. It's deliberately never started without a
 * user ID: configuring with none makes RevenueCat invent an anonymous App User
 * ID on every fresh install, which just fills the dashboard with empty
 * customers. The app signs everyone in before anything purchasable, so it
 * waits until it knows who they are. */
export function initPurchases(userId: string) {
  if (!purchasesConfigured || configured || !apiKey) return;
  Purchases.configure({ apiKey, appUserID: userId });
  configured = true;
}

/** Links purchases to this account so they carry across reinstalls/devices —
 * call right after a Supabase sign-in. On the first sign-in of a launch this
 * is also what starts the SDK; after that it switches the active identity. */
export async function loginPurchases(userId: string) {
  if (!purchasesConfigured) return;
  if (!configured) initPurchases(userId);
  else await Purchases.logIn(userId);
  await syncEntitlementToSettings();
}

/** Sets the RevenueCat dashboard's reserved $email/$displayName subscriber
 * attributes, so the Customers view shows a real name/email next to the App
 * User ID instead of just the bare UUID. Best-effort — these are purely for
 * your own dashboard readability, never read by the app itself. */
export async function setPurchaserInfo(email?: string | null, displayName?: string | null) {
  if (!purchasesConfigured || !configured) return;
  try {
    if (email) await Purchases.setEmail(email);
    if (displayName) await Purchases.setDisplayName(displayName);
  } catch {
    // Non-critical — don't let a dashboard-labeling call break sign-in.
  }
}

// There is intentionally no sign-out counterpart: RevenueCat's logOut() mints a
// fresh anonymous App User ID every time. The next sign-in's logIn() switches
// the identity anyway, and nothing purchasable is reachable while signed out.

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (!purchasesConfigured || !configured) return null;
  const offerings = await Purchases.getOfferings();
  return offerings.current;
}

// "P7D" -> "7-day", "P1W" -> "1-week", "P3M" -> "3-month", "P1Y" -> "1-year".
// Store-configured periods only ever use one unit + one number, so this
// simple regex covers every real case without a full ISO 8601 parser.
const PERIOD_UNIT_WORDS: Record<string, string> = { D: 'day', W: 'week', M: 'month', Y: 'year' };
function isoPeriodToTrialLength(iso: string): string | null {
  const m = /^P(\d+)([DWMY])$/.exec(iso);
  if (!m) return null;
  return `${m[1]}-${PERIOD_UNIT_WORDS[m[2]]}`;
}

/** Whether this specific package actually has a free trial attached in the
 * store, and if so, how long it is — e.g. "7-day". Null for a package with
 * no trial, or one that only has a discounted (not free) introductory price.
 * iOS reports this on `introPrice`; Android reports it on the default
 * subscription option's `freePhase`. Checking the real package is the only
 * way to know — a trial is configured per-product in App Store Connect /
 * Play Console, not something the app can assume exists. */
export function describeFreeTrial(pkg: PurchasesPackage): string | null {
  const introPrice = pkg.product.introPrice;
  if (introPrice && introPrice.price === 0) {
    return isoPeriodToTrialLength(introPrice.period);
  }
  const freePhase = pkg.product.defaultOption?.freePhase;
  if (freePhase?.billingPeriod) {
    return isoPeriodToTrialLength(freePhase.billingPeriod.iso8601);
  }
  return null;
}

export async function purchase(pkg: PurchasesPackage): Promise<CustomerInfo> {
  if (!configured) throw new Error('Please sign in before subscribing.');
  const { customerInfo } = await Purchases.purchasePackage(pkg);
  await applyEntitlement(customerInfo);
  return customerInfo;
}

export async function restore(): Promise<CustomerInfo> {
  if (!configured) throw new Error('Please sign in before restoring purchases.');
  const customerInfo = await Purchases.restorePurchases();
  await applyEntitlement(customerInfo);
  return customerInfo;
}

/** Re-reads entitlement status from RevenueCat and writes it into local
 * settings, so every existing `isSubscriptionActive(settings)` check across
 * the app keeps working unchanged — RevenueCat is just what now keeps that
 * flag honest instead of it being fully self-reported. Call on app launch
 * and whenever the Paywall/Profile screen comes into focus. */
export async function syncEntitlementToSettings(): Promise<void> {
  if (!purchasesConfigured || !configured) return;
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    await applyEntitlement(customerInfo);
  } catch {
    // Offline or not yet configured server-side — leave local settings as they are.
  }
}

async function applyEntitlement(customerInfo: CustomerInfo): Promise<void> {
  const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
  const settings = await getSettings();
  if (entitlement) {
    const plan: 'monthly' | 'annual' = entitlement.productIdentifier.toLowerCase().includes('annual') ? 'annual' : 'monthly';
    // willRenew is false once the user cancels through the App Store/Play
    // Store — the entitlement stays active (and stays in this branch) until
    // its expirationDate actually passes, which is what keeps features
    // unlocked through the end of the period they already paid for.
    await setSettings({ ...settings, plan, planExpiresAt: entitlement.expirationDate ?? undefined, planCancelled: !entitlement.willRenew });
  } else if (settings.plan) {
    // RevenueCat says nothing is active any more (expired/refunded/cancelled
    // and lapsed) — clear the locally-cached plan rather than trusting stale data.
    await setSettings({ ...settings, plan: null, planExpiresAt: undefined, planCancelled: false });
  }
}

/** Real subscriptions can only be cancelled through the platform's own
 * subscription management UI — neither the app nor RevenueCat can cancel an
 * App Store/Play Store subscription directly. This just opens that screen;
 * syncEntitlementToSettings() picks up the resulting willRenew change next
 * time it runs (e.g. when the Profile screen refocuses). */
export function openSubscriptionManagement(): Promise<void> {
  const url = Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
  return Linking.openURL(url);
}

/** Demo-mode only (no RevenueCat keys configured) — there's no real store
 * subscription to cancel, so this just flags the mock one as non-renewing.
 * Deliberately leaves plan/planExpiresAt untouched: access continues exactly
 * as a real cancellation would, through the end of the current period. */
export async function cancelDemoSubscription(): Promise<void> {
  const settings = await getSettings();
  await setSettings({ ...settings, planCancelled: true });
}
