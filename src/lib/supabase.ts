import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Supabase backend. Keys come from .env.local (see .env.example):
//   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
//   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
// Both are public by design; row level security in supabase/setup.sql protects the data.
// Never put the database password or a secret key in the app.
//
// Without keys the app keeps working in demo mode (data only on this phone).

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          // AsyncStorage works on Android, iOS and web, and the app already uses it.
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          // Phones have no URL to read a session from.
          detectSessionInUrl: false,
        },
      })
    : null;

export const backendOn = supabase !== null;

// Only refresh the login token while the app is open (Supabase's advice for phones).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

let signingIn: Promise<string | null> | null = null;

/**
 * The id of the current Supabase user: the Google account once logged in. Before that
 * (e.g. the SMS demo) a silent anonymous user is created, so nobody needs a password.
 */
export async function ensureUserId(): Promise<string | null> {
  if (!supabase) return null;
  // Always read the live session: it changes when someone logs in with Google or out.
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const client = supabase;
  signingIn ??= (async () => {
    try {
      const { data: signedIn, error } = await client.auth.signInAnonymously();
      if (error) throw error;
      return signedIn.user?.id ?? null;
    } finally {
      signingIn = null; // only share the one sign-in that is in flight
    }
  })();
  return signingIn;
}
