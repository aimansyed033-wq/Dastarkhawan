import { FOOD_POSTS, type FoodPost } from './food';
import type { StringKey } from '@/i18n/strings';

import type { Payer } from './request';

// DEMO DATA — delivery requests a rider sees nearby. Replace with the database later.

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

const post = (id: string) => FOOD_POSTS.find((p) => p.id === id)!;

export const RIDER_JOBS: RiderJob[] = [
  {
    id: 'job-biryani',
    post: post('biryani'),
    dropOffsetKm: { east: -1.2, north: -0.9 },
    dropArea: { en: 'Ichhra', ur: 'اچھرہ' },
    servings: 6,
    tripKm: 1.6,
    fare: 150,
    payer: 'donor',
    code: '4821',
  },
  {
    id: 'job-daal',
    post: post('daal'),
    dropOffsetKm: { east: 0.9, north: -0.6 },
    dropArea: { en: 'Samanabad', ur: 'سمن آباد' },
    servings: 4,
    tripKm: 1.1,
    fare: 0,
    payer: 'donor',
    code: '3307',
  },
  {
    id: 'job-qorma',
    post: post('qorma'),
    dropOffsetKm: { east: -2.0, north: 1.4 },
    dropArea: { en: 'Garden Town', ur: 'گارڈن ٹاؤن' },
    servings: 8,
    tripKm: 2.5,
    fare: 180,
    payer: 'split',
    code: '5162',
  },
];

export function findJob(id: string | undefined) {
  return RIDER_JOBS.find((j) => j.id === id);
}

/** "donor" → "payDonor", the label for who pays the rider. */
export const payerKey = (payer: Payer) => `pay${payer[0].toUpperCase()}${payer.slice(1)}` as StringKey;
/** Rider's side: who to take the money from ("Collect from family"). */
export const collectKey = (payer: Payer) =>
  payer === 'me' ? 'collectMe' : payer === 'split' ? 'collectSplit' : ('collectDonor' as StringKey);
