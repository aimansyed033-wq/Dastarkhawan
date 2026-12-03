import type { FoodPost } from './food';
import type { StringKey } from '@/i18n/strings';

import type { Payer } from './request';

// Delivery jobs a rider sees nearby (demo mode has none; real ones come from the database).

type Bi = { en: string; ur: string };

export type RiderJob = {
  id: string;
  post: FoodPost;
  /** Where the family is, as an offset (km) from the donor. */
  dropOffsetKm: { east: number; north: number };
  dropArea: Bi;
  servings: number;
  tripKm: number;
  /** 0 = volunteer job, no fare. */
  fare: number;
  payer: Payer;
  /** 4-digit code the family says at handover. */
  code: string;
};

/** No made-up delivery jobs in demo mode. */
export const RIDER_JOBS: RiderJob[] = [];

export function findJob(id: string | undefined) {
  return RIDER_JOBS.find((j) => j.id === id);
}

/** "donor" → "payDonor", the label for who pays the rider. */
export const payerKey = (payer: Payer) => `pay${payer[0].toUpperCase()}${payer.slice(1)}` as StringKey;
/** Rider's side: who to take the money from ("Collect from family"). */
export const collectKey = (payer: Payer) =>
  payer === 'me'
    ? 'collectMe'
    : payer === 'split'
      ? 'collectSplit'
      : payer === 'fund'
        ? 'collectFund'
        : ('collectDonor' as StringKey);
