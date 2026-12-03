import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { signInWithGoogle } from '@/lib/google-auth';
import type { SavedPlace } from '@/lib/places';
import { forgetPush } from '@/lib/push';
import { backendOn, supabase } from '@/lib/supabase';
import { uploadPhoto } from '@/lib/upload-photo';

// Two kinds of login behind one interface:
//  * With Supabase (keys in .env.local): "Continue with Google" for everyone (decided
//    2026-11-22). The account — and the side of the app it uses — works on any phone.
//  * Demo (no keys): accounts live only on this phone and any 6-digit code is accepted.

const ACCOUNTS_KEY = 'dastarkhawan.accounts'; // { "+923001234567": { name, role } }
const SESSION_KEY = 'dastarkhawan.session'; // { name, phone, role }

/**
 * Each account has ONE side of the app, chosen once after sign up (like Foodpanda
 * keeps customers and restaurants apart). Donors may also volunteer as riders.
 */
export type Role = 'receiver' | 'donor' | 'rider' | 'spot';
export type User = {
  /** How this account logs in: Google, or mobile number + PIN. */
  login?: 'google' | 'phone';
  name: string;
  phone: string;
  email?: string;
  role?: Role;
  /** Profile photo URL (Google's, or one they picked). */ photo?: string;
  /** Saved address, details for riders. */
  extras?: Extras;
};
export type Vehicle = 'bike' | 'cycle' | 'foot';
export type Extras = {
  /** Home address, filled into "Share food" so it isn't typed every time. */
  address?: string;
  /** Rider: how they travel. */
  vehicle?: Vehicle;
  /** Rider: the area they usually deliver in. */
  riderArea?: string;
  /** Rider: false = taking a break, no new jobs shown. Missing = available. */
  available?: boolean;
  /** Saved addresses to pick as "Your location" (Home, Hostel, …). */
  places?: SavedPlace[];
  /** Donor: requests from within this many km are accepted by themselves. Missing/0 = off. */
  autoAcceptKm?: number;
  /** Rider: jobs whose pickup is within this many km are taken by themselves. Missing/0 = off. */
  riderAutoKm?: number;
  /** Rider sign up (all required before the first job): licence + CNIC, photos kept private. */
  riderDocs?: RiderDocs;
};
export type RiderDocs = {
  licenceNo: string;
  licenceExpiry: string;
  licenceFront: string;
  licenceBack: string;
  cnicNo: string;
  cnicFront: string;
  cnicBack: string;
  plate?: string;
  /** When they finished (ISO time). */
  at: string;
};
type Account = { name: string; role?: Role; photo?: string };

/** The home screen of each side. */
export const ROLE_HOME = {
  receiver: '/needy',
  donor: '/donor',
  rider: '/rider',
  /** NGOs, langars, food banks: register the place, then accept food donors send. */
  spot: '/spot-home',
} as const;
type Pending = { mode: 'signup' | 'login'; name: string; phone: string };

export type AuthError = 'phoneTaken' | 'noAccount' | 'badCode';
export type PhoneError = 'phoneTaken' | 'noPhoneAccount' | 'notSwitchedOn' | 'offline';

// Supabase logs phone accounts in with email + password: the "email" is made from the number
// (p923001234567@phone.dastarkhawan.app) and so is the password. No email, SMS or PIN: typing the
// number is enough, on any phone. Fine for the hackathon; real use needs an SMS code (see
// memory: dastarkhawan-later-features).
const PHONE_LOGIN_DOMAIN = '@phone.dastarkhawan.app';
const phoneLoginEmail = (phone: string) => `p${phone.replace(/\D/g, '')}${PHONE_LOGIN_DOMAIN}`;
const phonePassword = (phone: string) => `dastarkhawan-${phone.replace(/\D/g, '')}-login`;

type AuthValue = {
  /** "google" = real accounts in Supabase; "demo" = phone + any code, this phone only. */
  mode: 'google' | 'demo';
  user: User | null;
  /**
   * "Continue with phone number" without SMS: name + mobile number, nothing to remember.
   * Logging back in only needs the number, on any phone.
   * Returns an error key, or null when logged in.
   */
  phoneSignUp: (name: string, phone: string) => Promise<PhoneError | null>;
  phoneLogIn: (phone: string) => Promise<PhoneError | null>;
  /** Google login. Resolves 'ok', 'cancel' or 'error'. */
  signInWithGoogle: () => Promise<'ok' | 'cancel' | 'error'>;
  ready: boolean;
  pending: Pending | null;
  /** Step 1 of sign up. Returns an error key, or null when a code was "sent". */
  startSignUp: (name: string, phone: string) => Promise<AuthError | null>;
  /** Step 1 of log in. */
  startLogIn: (phone: string) => Promise<AuthError | null>;
  /** Step 2 for both: check the code and sign the user in. */
  verifyCode: (code: string) => Promise<AuthError | null>;
  logOut: () => Promise<void>;
  /** Saves which side of the app this account uses. */
  setRole: (role: Role) => Promise<void>;
  /** Saves a saved address / rider details (merged with what is already saved). */
  saveExtras: (extras: Extras) => Promise<void>;
  /** Saves name, mobile and (optionally) a newly picked photo from this phone. */
  updateProfile: (profile: { name: string; phone: string; photoUri?: string }) => Promise<void>;
  /** Deletes the account and everything it posted, then logs out. Cannot be undone. */
  deleteAccount: () => Promise<void>;
};

/** Turns "0300 1234567", "300-1234567" or "+92 300 1234567" into "+923001234567", or null if invalid. */
export function normalizePkPhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('92')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return /^3\d{9}$/.test(digits) ? `+92${digits}` : null;
}

/** "+923001234567" → "+92 300 1234567" */
export function formatPkPhone(phone: string): string {
  const d = phone.replace(/^\+92/, '');
  return `+92 ${d.slice(0, 3)} ${d.slice(3)}`;
}

async function readAccounts(): Promise<Record<string, Account>> {
  try {
    const raw: Record<string, string | Account> = JSON.parse((await AsyncStorage.getItem(ACCOUNTS_KEY)) ?? '{}');
    // Older saves stored just the name.
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? { name: v } : v]));
  } catch {
    return {};
  }
}

const AuthContext = createContext<AuthValue | null>(null);

/** A Supabase session → our User. The silent anonymous session (used before login) counts as logged out. */
function userFromSession(session: Session | null): User | null {
  const u = session?.user;
  if (!u || u.is_anonymous) return null;
  const meta = u.user_metadata ?? {};
  return {
    // The name + mobile typed on sign up win over the Google profile.
    // Phone accounts have no name until they fill in "Confirm your information".
    name: String(meta.app_name ?? meta.full_name ?? meta.name ?? ''),
    phone: String(meta.app_phone ?? u.phone ?? ''),
    photo: (meta.app_photo ?? meta.avatar_url ?? meta.picture ?? undefined) as string | undefined,
    extras: (meta.app_extras ?? undefined) as Extras | undefined,
    // Phone accounts log in with a made-up address built from the number; never show it.
    email: u.email && !u.email.endsWith(PHONE_LOGIN_DOMAIN) ? u.email : undefined,
    login: u.email?.endsWith(PHONE_LOGIN_DOMAIN) ? 'phone' : 'google',
    role: meta.role === 'receiver' || meta.role === 'donor' || meta.role === 'rider' ? meta.role : undefined,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  // Stay logged in between app launches.
  useEffect(() => {
    if (supabase) {
      const client = supabase;
      client.auth
        .getSession()
        .then(({ data }) => setUser(userFromSession(data.session)))
        .catch(() => {})
        .finally(() => setReady(true));
      const { data } = client.auth.onAuthStateChange((_event, session) => setUser(userFromSession(session)));
      return () => data.subscription.unsubscribe();
    }
    AsyncStorage.getItem(SESSION_KEY)
      .then((raw) => {
        if (raw) setUser(JSON.parse(raw));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const value: AuthValue = {
    mode: backendOn ? 'google' : 'demo',
    user,
    phoneSignUp: async (name, phone) => {
      if (!supabase) return 'notSwitchedOn';
      const email = phoneLoginEmail(phone);
      const password = phonePassword(phone);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { app_phone: phone, app_name: name } },
      });
      if (error && /fetch|network/i.test(error.message)) return 'offline';
      if (error && !/registered|exists/i.test(error.message)) return 'notSwitchedOn';
      let session = data.session;
      // Number already signed up (or Supabase still wants an email confirmation): just log in.
      if (!session) {
        const again = await supabase.auth.signInWithPassword({ email, password });
        if (again.error) {
          if (/not confirmed/i.test(again.error.message)) return 'notSwitchedOn';
          if (/fetch|network/i.test(again.error.message)) return 'offline';
          return 'phoneTaken';
        }
        session = again.data.session;
      }
      setUser(userFromSession(session));
      return null;
    },
    phoneLogIn: async (phone) => {
      if (!supabase) return 'notSwitchedOn';
      const { data, error } = await supabase.auth.signInWithPassword({
        email: phoneLoginEmail(phone),
        password: phonePassword(phone),
      });
      if (error) {
        if (/not confirmed/i.test(error.message)) return 'notSwitchedOn';
        if (/fetch|network/i.test(error.message)) return 'offline';
        return 'noPhoneAccount';
      }
      setUser(userFromSession(data.session));
      return null;
    },
    signInWithGoogle: async () => {
      const result = await signInWithGoogle();
      if (result === 'ok' && supabase) setUser(userFromSession((await supabase.auth.getSession()).data.session));
      return result;
    },
    ready,
    pending,
    startSignUp: async (name, phone) => {
      const accounts = await readAccounts();
      if (accounts[phone]) return 'phoneTaken';
      setPending({ mode: 'signup', name, phone });
      return null;
    },
    startLogIn: async (phone) => {
      const accounts = await readAccounts();
      if (!accounts[phone]) return 'noAccount';
      setPending({ mode: 'login', name: accounts[phone].name, phone });
      return null;
    },
    verifyCode: async (code) => {
      if (!pending || !/^\d{6}$/.test(code)) return 'badCode';
      const accounts = await readAccounts();
      if (pending.mode === 'signup') {
        accounts[pending.phone] = { name: pending.name };
        await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
      }
      const next: User = {
        name: pending.name,
        phone: pending.phone,
        role: accounts[pending.phone]?.role,
      };
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setUser(next);
      setPending(null);
      return null;
    },
    logOut: async () => {
      // Stop this phone getting the account's alerts (before the login goes).
      await forgetPush();
      if (supabase) await supabase.auth.signOut().catch(() => {});
      await AsyncStorage.removeItem(SESSION_KEY);
      setUser(null);
    },
    setRole: async (role) => {
      if (!user) return;
      const next = { ...user, role };
      if (supabase) {
        // Saved on the account itself, so the same side opens on every phone.
        const { error } = await supabase.auth.updateUser({ data: { role } });
        if (error) throw error;
        setUser(next);
        return;
      }
      const accounts = await readAccounts();
      accounts[user.phone] = { name: user.name, role, photo: user.photo };
      await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setUser(next);
    },
    updateProfile: async ({ name, phone, photoUri }) => {
      if (!user) return;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        const uid = data.session?.user.id;
        const photo = uid && photoUri ? await uploadPhoto(uid, photoUri, 'avatar') : undefined;
        const { data: saved, error } = await supabase.auth.updateUser({
          data: { app_name: name, app_phone: phone, ...(photo ? { app_photo: photo } : {}) },
        });
        if (error) throw error;
        setUser(userFromSession({ user: saved.user } as Session));
        return;
      }
      // Demo: the account is stored under its mobile number, so move it if the number changed.
      const accounts = await readAccounts();
      if (phone !== user.phone && accounts[phone]) throw new Error('phoneTaken');
      const next: User = { ...user, name, phone, photo: photoUri ?? user.photo };
      delete accounts[user.phone];
      accounts[phone] = { name, role: user.role, photo: next.photo };
      await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setUser(next);
    },
    saveExtras: async (extras) => {
      if (!user) return;
      const merged: Extras = { ...user.extras, ...extras };
      if (supabase) {
        let res = await supabase.auth.updateUser({ data: { app_extras: merged } });
        if (res.error) {
          if (__DEV__) console.log('[profile] save failed, retrying:', res.error.message);
          await supabase.auth.refreshSession().catch(() => {});
          res = await supabase.auth.updateUser({ data: { app_extras: merged } });
        }
        const { data: saved, error } = res;
        if (error) {
          if (__DEV__) console.log('[profile] save failed:', error.message);
          throw error;
        }
        setUser(userFromSession({ user: saved.user } as Session));
        return;
      }
      const next: User = { ...user, extras: merged };
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setUser(next);
    },
    deleteAccount: async () => {
      if (!user) return;
      if (supabase) {
        // Needs supabase/fix-003-delete-account.sql. Deletes the account; its food posts go with it.
        const { error } = await supabase.rpc('delete_my_account');
        if (error) throw error;
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      } else {
        const accounts = await readAccounts();
        delete accounts[user.phone];
        await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
      }
      await AsyncStorage.removeItem(SESSION_KEY);
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
