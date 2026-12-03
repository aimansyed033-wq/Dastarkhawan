import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { ensureUserId, supabase } from '@/lib/supabase';
import { uploadPhoto } from '@/lib/upload-photo';

import {
  DonationsContext,
  minutesUntil,
  type ClaimRequest,
  type DonationsValue,
  type DonorPost,
  type FoodTag,
} from './donations-core';

// Donor posts and requests stored in Supabase (see supabase/setup.sql).
// Requests from other phones are picked up by checking every few seconds.

const POLL_SECONDS = 5;
const POST_COLUMNS = 'id, donor_name, dish, servings, remaining, veg, tags, area, photo_url, created_at, expires_at';
const REQUEST_COLUMNS =
  'id, post_id, channel, area, servings, phone, status, sms_sent, sent_by, mode, stage, rider_name, fare, payer';

type PostRow = {
  id: string;
  donor_name: string;
  dish: string;
  servings: number;
  remaining: number;
  veg: boolean;
  tags: string[];
  area: string;
  photo_url: string | null;
  created_at: string;
  expires_at: string;
};
type RequestRow = {
  id: string;
  post_id: string;
  channel: 'app' | 'sms' | 'spot';
  area: string;
  servings: number;
  phone: string | null;
  status: ClaimRequest['status'];
  sms_sent: boolean;
  sent_by: 'gateway' | 'donor' | null;
  mode: 'pickup' | 'delivery';
  stage: ClaimRequest['stage'] | null;
  rider_name: string | null;
  fare: number | null;
  payer: 'donor' | 'me' | 'split' | 'fund' | null;
  declined_payer?: 'donor' | 'split' | null;
  near_km?: number | null;
};

function db() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

/** Throws the database error, if any, so screens can show "could not save". */
/** Requests for these posts. Falls back to the older columns until fix-007 is run. */
async function loadRequests(ids: string[]) {
  const query = (cols: string) => db().from('claim_requests').select(cols).in('post_id', ids).order('created_at');
  // Newest columns first (near_km: fix-016, declined_payer: fix-007), older sets if not run yet.
  let res = await query(`${REQUEST_COLUMNS}, declined_payer, near_km`);
  if (res.error) res = await query(`${REQUEST_COLUMNS}, declined_payer`);
  return check(res.error ? await query(REQUEST_COLUMNS) : res);
}

function check<T extends { error: unknown }>(res: T): T {
  if (res.error) throw res.error;
  return res;
}

export function RemoteDonationsProvider({ children }: { children: ReactNode }) {
  const [posts, setPosts] = useState<DonorPost[]>([]);
  const [loading, setLoading] = useState(true);
  // Exact addresses, fetched once per post (the address column is not readable directly).
  const [addresses] = useState(() => new Map<string, string>());

  const refresh = useCallback(async () => {
    const uid = await ensureUserId();
    if (!uid) return;
    const { data: rows } = check(
      await db().from('food_posts').select(POST_COLUMNS).eq('donor_id', uid).order('created_at', { ascending: false }),
    );
    const postRows = (rows ?? []) as PostRow[];
    const ids = postRows.map((p) => p.id);
    const { data: reqRows } = ids.length ? await loadRequests(ids) : { data: [] };

    await Promise.all(
      postRows
        .filter((p) => !addresses.has(p.id))
        .map(async (p) => {
          const { data } = await db().rpc('get_post_address', { post: p.id });
          if (typeof data === 'string') addresses.set(p.id, data);
        }),
    );

    setPosts(
      postRows.map((p) => {
        const expiresAt = Date.parse(p.expires_at);
        return {
          id: p.id,
          dish: p.dish,
          servings: p.servings,
          remaining: p.remaining,
          minutesLeft: minutesUntil(expiresAt),
          veg: p.veg,
          tags: p.tags as FoodTag[],
          area: p.area,
          address: addresses.get(p.id) ?? '',
          photoUri: p.photo_url ?? undefined,
          donorName: p.donor_name,
          createdAt: Date.parse(p.created_at),
          expiresAt,
          requests: ((reqRows ?? []) as unknown as RequestRow[])
            .filter((r) => r.post_id === p.id)
            .map((r) => ({
              id: r.id,
              channel: r.channel,
              area: { en: r.area, ur: r.area },
              servings: r.servings,
              phone: r.phone ?? undefined,
              code: '', // kept secret by the database
              status: r.status,
              smsSent: r.sms_sent,
              sentBy: r.sent_by ?? undefined,
              mode: r.mode,
              stage: r.stage ?? undefined,
              riderName: r.rider_name ?? undefined,
              fare: r.fare ?? undefined,
              payer: r.payer ?? undefined,
              declinedPayer: r.declined_payer ?? undefined,
              km: r.near_km ?? undefined,
            })),
        };
      }),
    );
  }, [addresses]);

  useEffect(() => {
    const run = () =>
      refresh()
        .catch(() => {})
        .finally(() => setLoading(false));
    run();
    const timer = setInterval(run, POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [refresh]);

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data } = check(await db().rpc(fn, args));
    return data as unknown;
  };

  const value: DonationsValue = {
    mode: 'remote',
    posts,
    loading,
    reload: () => refresh().catch(() => {}),
    deletePost: async (postId) => {
      check(await db().from('food_posts').delete().eq('id', postId));
      setPosts((all) => all.filter((p) => p.id !== postId));
    },
    addPost: async (input, donorName, coord) => {
      const uid = await ensureUserId();
      if (!uid) throw new Error('Not signed in');
      const photoUrl = input.photoUri ? await uploadPhoto(uid, input.photoUri, 'food') : undefined;
      const { data } = check(
        await db()
          .from('food_posts')
          .insert({
            donor_name: donorName,
            dish: input.dish,
            servings: input.servings,
            remaining: input.servings,
            veg: input.veg,
            tags: input.tags,
            area: input.area,
            address: input.address,
            lat: coord?.latitude ?? null,
            lng: coord?.longitude ?? null,
            photo_url: photoUrl ?? null,
            expires_at: new Date(Date.now() + input.minutesLeft * 60000).toISOString(),
          })
          .select('id')
          .single(),
      );
      const id = (data as { id: string }).id;
      addresses.set(id, input.address);
      await refresh();
      return id;
    },
    // Real requests come from other phones, so nothing is faked here.
    seedRequests: () => {},
    accept: async (_postId, requestId) => {
      await rpc('accept_request', { req: requestId });
      await refresh();
    },
    decline: async (_postId, requestId) => {
      await rpc('decline_request', { req: requestId });
      await refresh();
    },
    markSmsSent: async (_postId, requestId, by) => {
      await rpc('mark_sms_sent', { req: requestId, by_whom: by });
      await refresh();
    },
    addSmsRequest: async (postId, req) => {
      const { data } = check(
        await db()
          .from('claim_requests')
          .insert({
            post_id: postId,
            channel: 'sms',
            area: req.area.en,
            servings: req.servings,
            phone: req.phone ?? null,
          })
          .select('id')
          .single(),
      );
      await refresh();
      return (data as { id: string }).id;
    },
    complete: async (_postId, requestId, code) => {
      const ok = (await rpc('complete_handover', { req: requestId, given_code: code })) === true;
      if (ok) await refresh();
      return ok;
    },
    smsCode: async (_postId, requestId) => String((await rpc('get_request_code', { req: requestId })) ?? ''),
  };

  return <DonationsContext.Provider value={value}>{children}</DonationsContext.Provider>;
}
