import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Session } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from './supabase';
import { runInitialSync } from './initialSync';
import { initPurchases, loginPurchases, setPurchaserInfo } from './purchases';
import { ensureOwnKitchen } from './kitchen';
import { getProfile, setProfile, DEFAULT_PROFILE } from '../storage/settings';

// Lets a browser tab opened by openAuthSessionAsync close itself and hand
// control back to the app on web; a no-op on iOS/Android.
WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
  syncing: boolean;
}

const AuthContext = createContext<AuthContextValue>({ session: null, loading: true, syncing: false });

// Fetched fresh from Supabase rather than local storage — local profile
// state may not have synced down yet on a brand-new device, right at the
// moment this fires alongside runInitialSync(). Purely for RevenueCat
// dashboard readability, so a failed/stale lookup here is harmless either way.
async function labelPurchaserForDashboard(session: Session) {
  const { data } = await supabase.from('profiles').select('name').eq('id', session.user.id).maybeSingle();
  await setPurchaserInfo(session.user.email, (data as { name: string } | null)?.name);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const hadSession = useRef(false);

  const handleSession = (next: Session | null) => {
    setSession(next);
    // onAuthStateChange also fires on things that aren't a real sign-in/out —
    // e.g. a silent token refresh still calls back with a session. hadSession
    // is the only way to tell "this is a *new* session" from "same session,
    // just re-reported" so the one-time sync/purchases/kitchen setup below
    // doesn't re-run on every refresh.
    const justSignedIn = !!next && !hadSession.current;
    hadSession.current = !!next;
    if (justSignedIn) {
      setSyncing(true);
      runInitialSync()
        .catch(() => {})
        .finally(() => setSyncing(false));
      // Sequenced, not fire-and-forget together: labelPurchaserForDashboard
      // has to run after logIn() actually switches RevenueCat's active
      // identity, or the $email/$displayName attributes land on the previous
      // user's profile instead of the real one.
      loginPurchases(next!.user.id)
        .then(() => labelPurchaserForDashboard(next!))
        .catch(() => {});
      ensureOwnKitchen().catch(() => {});
    }
  };

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      // A returning user starts RevenueCat as themselves right away, so no
      // throwaway anonymous App User ID is ever created. First-time sign-ins
      // start it from loginPurchases() in handleSession instead.
      if (data.session) initPurchases(data.session.user.id);
      handleSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      handleSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={{ session, loading, syncing }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

// Returns whether a session was created immediately. If the project has
// "Confirm email" enabled (Supabase's default), signUp succeeds but there's
// no session until the user clicks the confirmation link — callers need to
// tell the user to check their email rather than treating them as signed in.
export async function signUpWithPassword(email: string, password: string): Promise<{ needsEmailConfirmation: boolean }> {
  // Without this, the confirmation email links to whatever the Supabase
  // project's Site URL happens to be (often left at the default
  // http://localhost:3000), which just fails to load on a phone. Point it
  // at our own branded landing page instead — it still has to be added to
  // the project's Redirect URLs allow list in Supabase for this to work.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: 'https://www.ulamhub.com/auth/confirmed' },
  });
  if (error) throw error;
  return { needsEmailConfirmation: !data.session };
}

export async function signInWithPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signInWithMagicLink(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
}

// Supabase doesn't expose an explicit "was this just created" flag for an
// OAuth/identity-token sign-in — created_at and last_sign_in_at landing
// within a few seconds of each other is the standard way to detect a
// brand-new user. Shared by both providers' signin- and signup-tab guards
// below.
function looksLikeNewAccount(user: { created_at?: string; last_sign_in_at?: string } | undefined): boolean {
  const createdAt = user?.created_at ? new Date(user.created_at).getTime() : 0;
  const lastSignInAt = user?.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
  return createdAt > 0 && Math.abs(lastSignInAt - createdAt) < 5000;
}

// openAuthSessionAsync's own resolved result is unreliable on Android — its
// Custom Tabs implementation can fail to report "success" even when the
// redirect actually completed (confirmed via Supabase's auth logs: the
// server-side OAuth exchange succeeded every time, while the promise kept
// resolving as non-success, leaving the user stuck with no error and no
// session). Racing it against a direct Linking 'url' listener catches the
// redirect either way — whichever source sees it first wins, and the other
// is torn down. iOS isn't affected, but this path works there too.
async function awaitAuthRedirect(authUrl: string, redirectTo: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (url: string | null, error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      subscription.remove();
      WebBrowser.dismissBrowser().catch(() => {});
      if (error) reject(error);
      else resolve(url);
    };

    // If the redirect back into the app never arrives, fail visibly instead
    // of leaving the sign-in button spinning forever.
    const timeout = setTimeout(() => finish(null, new Error("Google sign-in didn't finish — please try again.")), 120000);

    const subscription = Linking.addEventListener('url', (event) => {
      if (event.url.startsWith(redirectTo)) finish(event.url);
    });

    WebBrowser.openAuthSessionAsync(authUrl, redirectTo).then((result) => {
      finish(result.type === 'success' && result.url ? result.url : null);
    });
  });
}

// On Android, Chrome often won't follow a server redirect straight to the
// custom ulamhub:// link, so Supabase sends people to this page first; it
// opens the app (with a tap-to-open button as backup) and passes the code on.
const ANDROID_AUTH_BRIDGE_URL = 'https://www.ulamhub.com/auth/callback';

// Opens the system browser for the OAuth consent screen, then exchanges the
// ?code it redirects back with for a real session — this project uses
// Supabase's default PKCE flow, not the older implicit (#access_token) one.
// Supabase itself will happily sign straight into an identity it's seen
// before (or create a brand-new one it hasn't) regardless of which button
// the user tapped — allowAccountCreation is what actually enforces
// "Continue with Google" (signin) vs "Sign up with Google" (signup) as
// distinct actions in both directions.
// The OAuth *web* client ID (the one Supabase's Google provider is set up
// with). On Android its presence switches Google sign-in to the native
// account picker, which needs no browser or redirect at all.
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

// Android's native Google account picker. Returns the signed-in Supabase
// session's user, or null if the person backed out of the picker. Required
// lazily: the native module only exists in builds that include it, and
// importing it at startup would crash any build that doesn't.
async function signInWithGoogleNative(): Promise<{ user: { created_at?: string; last_sign_in_at?: string } } | null> {
  const { GoogleSignin, isErrorWithCode, statusCodes } = require('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') return null; // backed out of the picker
    const idToken: string | null = response.data.idToken;
    if (!idToken) throw new Error('Google did not return a sign-in token — please try again.');
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
    if (error) throw error;
    return data.session ? { user: data.session.user } : null;
  } catch (err) {
    if (isErrorWithCode(err)) {
      const code = (err as { code: string }).code;
      if (code === statusCodes.SIGN_IN_CANCELLED) return null;
      if (code === statusCodes.IN_PROGRESS) return null;
      if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play services is missing or out of date on this phone — update it and try again.');
      }
    }
    throw err;
  }
}

export async function signInWithGoogle(allowAccountCreation: boolean): Promise<void> {
  let user: { created_at?: string; last_sign_in_at?: string } | undefined;

  if (Platform.OS === 'android' && GOOGLE_WEB_CLIENT_ID) {
    const result = await signInWithGoogleNative();
    if (!result) return; // user cancelled — not an error
    user = result.user;
  } else {
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: Platform.OS === 'android' ? ANDROID_AUTH_BRIDGE_URL : redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;

    const url = await awaitAuthRedirect(data.url, redirectTo);
    if (!url) return; // user cancelled — not an error

    const { queryParams } = Linking.parse(url);
    const code = queryParams?.code;
    if (typeof code !== 'string') {
      throw new Error((queryParams?.error_description as string) || 'Google sign-in did not complete.');
    }
    const { data: sessionData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    user = sessionData.session?.user;
  }

  const isNewAccount = looksLikeNewAccount(user);
  if (!allowAccountCreation && isNewAccount) {
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error("We couldn't find a UlamHub account for this Google account — tap \"Create account\" to sign up first.");
  }
  if (allowAccountCreation && !isNewAccount) {
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('An UlamHub account already exists for this Google account — tap "Sign in" instead.');
  }
}

// Unlike Google (web OAuth redirect), Apple's own Sign In sheet hands back a
// native identity token directly — no browser round-trip needed. Supabase
// verifies that token itself via signInWithIdToken, but only if the nonce it
// was issued with matches: Apple only ever sees the SHA-256 hash (it signs
// that into the token), so Supabase has to be given the original raw value
// to hash and compare against.
async function signInWithAppleIdentityToken(identityToken: string, rawNonce: string): Promise<Session | null> {
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;
  return data.session;
}

// Apple's dialog doesn't distinguish "sign in" from "sign up" the way the
// email/password form does — it happily authenticates either way. Mirrors
// signInWithGoogle's allowAccountCreation guard in both directions: "Continue
// with Apple" on the sign-in tab can't silently create a brand-new account,
// and "Sign up with Apple" can't silently sign into one that already exists.
export async function signInWithApple(allowAccountCreation: boolean): Promise<void> {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return; // user cancelled — not an error
    throw e;
  }

  if (!credential.identityToken) {
    throw new Error('Apple sign-in did not return an identity token.');
  }

  // Apple only ever hands over the real name on the device's FIRST
  // authorization for this app — never again after that, even on a fresh
  // reinstall. The identity token itself carries no name, so this is the
  // only chance to capture it. Write it to local profile now, before the
  // session gets created below — initialSync's profile step (triggered by
  // the auth-state listener that firing the session below kicks off) reads
  // local profile to seed a brand-new account's cloud profile, and would
  // otherwise push the untouched "Samantha Cruz" placeholder for the same
  // reason that was happening for Google sign-ups.
  const appleName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim();
  if (appleName) {
    const current = await getProfile();
    if (current.name === DEFAULT_PROFILE.name) {
      await setProfile({ ...current, name: appleName, avatarInitial: appleName.charAt(0).toUpperCase() });
    }
  }

  const session = await signInWithAppleIdentityToken(credential.identityToken, rawNonce);

  const isNewAccount = looksLikeNewAccount(session?.user);
  if (!allowAccountCreation && isNewAccount) {
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('We couldn\'t find a UlamHub account for this Apple ID — tap "Create account" to sign up first.');
  }
  if (allowAccountCreation && !isNewAccount) {
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('An UlamHub account already exists for this Apple ID — tap "Sign in" instead.');
  }
}

// `local` scope ends only this device's session. The default ('global')
// revokes the account's refresh token everywhere, which would silently sign
// out every other device signed into the same account — not what "log out"
// on one phone should do to a different phone.
export async function signOut() {
  await supabase.auth.signOut({ scope: 'local' });
}
