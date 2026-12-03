import AsyncStorage from '@react-native-async-storage/async-storage';

import { backendOn, ensureUserId, supabase } from '@/lib/supabase';

// The ride fund ("the well"): people give money into one shared pool, and when a family can't
// pay a rider and the donor won't, the donor pays the ride from it. Only donors can use it.
// Gifts are sent by JazzCash / Easypaisa to Dastarkhawan's account; the giver types the
// transaction ID (TID), and the gift counts once it is checked.
// Database: supabase/fix-012-rides-for-all.sql and fix-013-fund-donor-only.sql.

export type PayMethod = 'jazzcash' | 'easypaisa';

/** Where gifts go (from .env.local). Empty until Dastarkhawan's accounts are set. */
export const FUND_ACCOUNTS: Record<PayMethod, string> = {
  jazzcash: process.env.EXPO_PUBLIC_FUND_JAZZCASH ?? '',
  easypaisa: process.env.EXPO_PUBLIC_FUND_EASYPAISA ?? '',
};
export const FUND_ACCOUNT_NAME = process.env.EXPO_PUBLIC_FUND_ACCOUNT_NAME || 'Dastarkhawan';

export type FundSummary = {
  /** Free to promise to a new ride now. */
  available: number;
  given: number;
  paid: number;
  rides: number;
  givers: number;
  /** Gifts sent but not checked yet. */
  pending: number;
};

const DEMO_KEY = 'dastarkhawan.rideFund'; // demo mode: what this phone gave

function db() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export async function rideFundSummary(): Promise<FundSummary> {
  if (!backendOn) {
    const given = Number((await AsyncStorage.getItem(DEMO_KEY).catch(() => null)) ?? 0) || 0;
    return { available: given, given, paid: 0, rides: 0, givers: given ? 1 : 0, pending: 0 };
  }
  await ensureUserId();
  const { data, error } = await db().rpc('ride_fund_summary');
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as FundSummary | undefined;
  return row ?? { available: 0, given: 0, paid: 0, rides: 0, givers: 0, pending: 0 };
}

/**
 * Demo for now (user's choice, 2026-12-01): the amount goes straight into the fund, with no
 * account number or transaction ID. Real JazzCash / Easypaisa comes later (fix-013 has it ready).
 */
export async function giveToRideFund(amount: number) {
  if (!backendOn) {
    const before = Number((await AsyncStorage.getItem(DEMO_KEY).catch(() => null)) ?? 0) || 0;
    await AsyncStorage.setItem(DEMO_KEY, String(before + amount)).catch(() => {});
    return;
  }
  await ensureUserId();
  const { error } = await db().rpc('give_to_ride_fund_demo', { gift: amount });
  if (error) throw error;
}
