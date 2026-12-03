import { ensureUserId, supabase } from '@/lib/supabase';

import type { LatLng } from './food';
import type { Payer } from './request';

// The rider's side of real deliveries (see supabase/fix-002-riders.sql).

export type OpenJob = {
  id: string;
  dish: string;
  donorName: string;
  pickupArea: string;
  dropArea: string;
  servings: number;
  fare: number;
  payer: Exclude<Payer, 'chat'>;
  /** Full addresses and exact points, so riders can judge the trip (fix-004). */
  pickupAddress?: string;
  dropAddress?: string;
  pickup?: LatLng;
  drop?: LatLng;
};

export type RiderJobDetails = OpenJob & {
  postId: string;
  stage: 'assigned' | 'picked' | 'arrived';
  status: 'accepted' | 'done';
};

type Row = {
  id: string;
  post_id?: string;
  dish: string;
  donor_name: string;
  pickup_area: string;
  pickup_address?: string | null;
  drop_address?: string | null;
  drop_area: string;
  servings: number;
  fare: number | null;
  payer: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  drop_lat: number | null;
  drop_lng: number | null;
  stage?: string;
  status?: string;
};

function db() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

const point = (lat: number | null, lng: number | null): LatLng | undefined =>
  lat != null && lng != null ? { latitude: lat, longitude: lng } : undefined;

function toJob(r: Row): OpenJob {
  return {
    id: r.id,
    dish: r.dish,
    donorName: r.donor_name,
    pickupArea: r.pickup_area,
    dropArea: r.drop_area,
    servings: r.servings,
    fare: r.fare ?? 0,
    payer: (r.payer ?? 'donor') as OpenJob['payer'],
    pickupAddress: r.pickup_address ?? undefined,
    dropAddress: r.drop_address ?? undefined,
    pickup: point(r.pickup_lat, r.pickup_lng),
    drop: point(r.drop_lat, r.drop_lng),
  };
}

export async function listOpenJobs(): Promise<OpenJob[]> {
  await ensureUserId();
  const { data, error } = await db().rpc('list_open_jobs');
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toJob);
}

/** Returns false if another rider took the job first. */
export async function takeJob(id: string, riderName: string): Promise<boolean> {
  const { data, error } = await db().rpc('take_job', { req: id, name: riderName });
  if (error) throw error;
  return data === true;
}

export async function getJob(id: string): Promise<RiderJobDetails | null> {
  const { data, error } = await db().rpc('get_job', { req: id });
  if (error) throw error;
  const r = ((data ?? []) as Row[])[0];
  if (!r) return null;
  return {
    ...toJob(r),
    postId: r.post_id ?? '',
    stage: (r.stage ?? 'assigned') as RiderJobDetails['stage'],
    status: (r.status ?? 'accepted') as RiderJobDetails['status'],
  };
}

export async function setJobStage(id: string, stage: 'picked' | 'arrived') {
  const { error } = await db().rpc('set_job_stage', { req: id, new_stage: stage });
  if (error) throw error;
}

/** The rider checks the family's code. Resolves true when it matches. */
export async function riderComplete(id: string, code: string): Promise<boolean> {
  const { data, error } = await db().rpc('rider_complete', { req: id, given_code: code });
  if (error) throw error;
  return data === true;
}

// ── Fare offers (fix-004): a rider names their own fare; the receiver or donor picks one. ──

export type FareOffer = {
  id: string;
  requestId: string;
  riderName: string;
  fare: number;
  status: 'new' | 'accepted' | 'declined';
};

type OfferRow = { id: string; request_id: string; rider_name: string; fare: number; status: FareOffer['status'] };
const toOffer = (r: OfferRow): FareOffer => ({
  id: r.id,
  requestId: r.request_id,
  riderName: r.rider_name,
  fare: r.fare,
  status: r.status,
});

/** Rider: offer another fare for an open job (sending again changes the offer). */
export async function offerFare(requestId: string, fare: number, riderName: string) {
  const { error } = await db().rpc('offer_fare', { req: requestId, new_fare: fare, name: riderName });
  if (error) throw error;
}

/** Rider: their own offers, to see which were accepted. */
export async function myOffers(): Promise<FareOffer[]> {
  const uid = await ensureUserId();
  if (!uid) return [];
  const { data, error } = await db()
    .from('fare_offers')
    .select('id, request_id, rider_name, fare, status')
    .eq('rider_id', uid);
  if (error) throw error;
  return ((data ?? []) as OfferRow[]).map(toOffer);
}

/** Receiver / donor: the offers riders made for this delivery. */
export async function listOffers(requestId: string): Promise<FareOffer[]> {
  const { data, error } = await db()
    .from('fare_offers')
    .select('id, request_id, rider_name, fare, status')
    .eq('request_id', requestId)
    .eq('status', 'new')
    .order('fare');
  if (error) throw error;
  return ((data ?? []) as OfferRow[]).map(toOffer);
}

/** Returns false if a rider was already chosen. */
export async function acceptOffer(offerId: string): Promise<boolean> {
  const { data, error } = await db().rpc('accept_offer', { offer: offerId });
  if (error) throw error;
  return data === true;
}

export async function declineOffer(offerId: string) {
  const { error } = await db().rpc('decline_offer', { offer: offerId });
  if (error) throw error;
}

/** Donor: "I won't pay the rider" (payer → 'me') or agree again. Only until a rider is chosen. */
export async function setDeliveryPayer(requestId: string, payer: 'donor' | 'me' | 'split' | 'fund') {
  const { error } = await db().rpc('set_delivery_payer', { req: requestId, new_payer: payer });
  if (error) throw error;
}
