import { ensureUserId, supabase } from '@/lib/supabase';

import type { LatLng } from './food';

// The receiver's side of a request for food that is in the database.

export type ClaimStatus = 'new' | 'accepted' | 'declined' | 'done';
/** Delivery only: open (waiting for a rider) → assigned → picked → arrived. */
export type JobStage = 'open' | 'assigned' | 'picked' | 'arrived';

export type DeliveryDetails = {
  fare: number;
  payer: 'donor' | 'me' | 'split' | 'fund';
  /** The receiver's location and address, for riders. */
  drop?: LatLng;
  dropAddress?: string;
};

function db() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

/**
 * Asks the donor for this food (pickup), or for delivery by a rider.
 * Returns the request id and the receiver's secret handover code.
 */
export async function createClaim(
  postId: string,
  servings: number,
  area: string,
  delivery?: DeliveryDetails,
  /** Where the receiver is now. The database keeps only the km to the food (fix-016). */
  from?: LatLng,
) {
  await ensureUserId();
  const row = {
    post_id: postId,
    channel: 'app',
    area,
    servings,
    ...(delivery
      ? {
          mode: 'delivery',
          fare: delivery.fare,
          payer: delivery.payer,
          drop_lat: delivery.drop?.latitude ?? null,
          drop_lng: delivery.drop?.longitude ?? null,
          ...(delivery.dropAddress ? { drop_address: delivery.dropAddress } : {}),
        }
      : {}),
  };
  const insert = (place?: LatLng) =>
    db()
      .from('claim_requests')
      .insert({ ...row, ...(place ? { req_lat: place.latitude, req_lng: place.longitude } : {}) })
      .select('id')
      .single();
  let res = await insert(from);
  // fix-016 not run yet: send it without the position.
  if (res.error && from) res = await insert();
  const { data, error } = res;
  if (error) throw error;
  const id = (data as { id: string }).id;
  const { data: code, error: codeError } = await db().rpc('get_request_code', { req: id });
  if (codeError) throw codeError;
  return { id, code: String(code) };
}

export type ClaimState = {
  status: ClaimStatus;
  stage?: JobStage;
  riderName?: string;
  address?: string;
  /** Delivery: who pays the rider now (the donor can refuse) and the fare. */
  payer?: 'donor' | 'me' | 'split' | 'fund';
  fare?: number;
  /** The donor said no to paying this; the receiver pays now. */
  declinedPayer?: 'donor' | 'split';
  /** SMS requests: has the address + code been texted, and by whom? */
  smsSent?: boolean;
  sentBy?: 'gateway' | 'donor';
};

/** Current status, the rider (for delivery), and the exact address once the donor has accepted. */
export async function checkClaim(requestId: string, postId: string): Promise<ClaimState> {
  const cols = 'status, stage, rider_name, sms_sent, sent_by, payer, fare';
  const query = (c: string) => db().from('claim_requests').select(c).eq('id', requestId).single();
  // declined_payer comes with fix-007; older databases don't have it yet.
  let res = await query(`${cols}, declined_payer`);
  if (res.error) res = await query(cols);
  const { data, error } = res;
  if (error) throw error;
  const row = data as unknown as {
    status: ClaimStatus;
    stage: JobStage | null;
    rider_name: string | null;
    sms_sent: boolean;
    sent_by: 'gateway' | 'donor' | null;
    payer: 'donor' | 'me' | 'split' | 'fund' | null;
    fare: number | null;
    declined_payer?: 'donor' | 'split' | null;
  };
  const base = {
    status: row.status,
    stage: row.stage ?? undefined,
    riderName: row.rider_name ?? undefined,
    smsSent: row.sms_sent,
    sentBy: row.sent_by ?? undefined,
    payer: row.payer ?? undefined,
    fare: row.fare ?? undefined,
    declinedPayer: row.declined_payer ?? undefined,
  };
  if (row.status !== 'accepted' && row.status !== 'done') return base;
  const { data: address } = await db().rpc('get_post_address', { post: postId });
  return { ...base, address: typeof address === 'string' ? address : undefined };
}

/** The handover code of a request this phone made. */
export async function getClaimCode(requestId: string) {
  const { data, error } = await db().rpc('get_request_code', { req: requestId });
  if (error) throw error;
  return String(data ?? '');
}
