import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AppState, Platform } from 'react-native';

import { supabase } from './supabase';

// "Continue with Google" through Supabase (browser flow, works in Expo Go):
//  1. Supabase gives a Google sign-in URL.
//  2. It opens in an in-app browser; the person picks their Google account.
//  3. Google → Supabase → back to the app at /auth/callback with the login in the URL.
//  4. We turn that URL into a Supabase session.
// Setup needed once: Google OAuth client + Google provider in Supabase + redirect URLs
// (see supabase/GOOGLE_LOGIN_SETUP.md).

// Web only: lets the sign-in popup hand its result back to the page that opened it.
WebBrowser.maybeCompleteAuthSession();

/** Where Google sends the person back to: exp://…/--/auth/callback in Expo Go, dastarkhawan://auth/callback in a build. */
export const GOOGLE_REDIRECT = redirectUrl();

function redirectUrl(): string {
  // While testing from `expo start`, return to the dev server's exp:// address: Expo Go opens it.
  // (createURL can pick the app's own dastarkhawan:// scheme here, which Expo Go does not open,
  // so the Google page would load forever.)
  const host = Constants.expoConfig?.hostUri?.split('/')[0];
  if (__DEV__ && host) return `exp://${host}/--/auth/callback`;
  return Linking.createURL('/auth/callback');
}

/** Reads the login out of the URL Supabase sent us back to and saves it as the session. */
export async function sessionFromUrl(url: string): Promise<boolean> {
  if (!supabase) return false;
  // Values can be in the query (?code=… for PKCE) or the fragment (#access_token=… for implicit).
  const params = new URLSearchParams([url.split('?')[1]?.split('#')[0], url.split('#')[1]].filter(Boolean).join('&'));
  if (params.get('error') || params.get('error_code')) return false;
  const code = params.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return !error;
  }
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (!access_token || !refresh_token) return false;
  const { error } = await supabase.auth.setSession({
    access_token,
    refresh_token,
  });
  return !error;
}

/** Opens Google sign-in. Resolves 'ok', 'cancel' (closed the browser) or 'error'. */
export async function signInWithGoogle(): Promise<'ok' | 'cancel' | 'error'> {
  if (!supabase) return 'error';
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: GOOGLE_REDIRECT, skipBrowserRedirect: true },
  });
  if (__DEV__) console.log('[google] start, back to', GOOGLE_REDIRECT, error?.message ?? '');
  if (error || !data?.url) return 'error';
  // Expo Go on Android (the link back is exp://…): the in-app Google page never closes by itself
  // (it spins until Back is pressed, although the login already worked; seen in the logs). The phone's own browser hands over cleanly:
  // after the account is picked, Android switches straight back to Expo Go.
  if (Platform.OS === 'android' && GOOGLE_REDIRECT.startsWith('exp://')) {
    const url = await openInPhoneBrowser(data.url);
    if (__DEV__) console.log('[google] back from phone browser:', url ? 'with login' : 'without login');
    if (!url) return 'cancel';
    const saved = await sessionFromUrl(url);
    if (__DEV__) console.log('[google] session saved:', saved);
    return saved ? 'ok' : 'error';
  }
  const result = await WebBrowser.openAuthSessionAsync(
    data.url,
    GOOGLE_REDIRECT,
    Platform.OS === 'android' ? { createTask: false } : {},
  );
  if (__DEV__) console.log('[google] browser closed:', result.type, 'url' in result && result.url ? result.url.split(/[?#]/)[0] : '');
  if (result.type !== 'success') return 'cancel';
  const ok = await sessionFromUrl(result.url);
  if (__DEV__) console.log('[google] session saved:', ok);
  return ok ? 'ok' : 'error';
}

/**
 * Opens the sign-in page in the phone's browser and waits for the link back to the app.
 * Resolves null if the person comes back without logging in.
 * (If Expo Go restarts the app on the link instead, the /auth/callback screen finishes the login.)
 */
function openInPhoneBrowser(signInUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    let left = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (url: string | null) => {
      linkSub.remove();
      stateSub.remove();
      clearTimeout(timer);
      resolve(url);
    };
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      if (url.startsWith(GOOGLE_REDIRECT)) finish(url);
    });
    const stateSub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        left = true;
        return;
      }
      // Back in the app: give the link a moment to arrive, else they came back without logging in.
      if (left) timer = setTimeout(() => finish(null), 2500);
    });
    Linking.openURL(signInUrl).catch(() => finish(null));
  });
}
