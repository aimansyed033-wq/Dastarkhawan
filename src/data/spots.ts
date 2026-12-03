import AsyncStorage from '@react-native-async-storage/async-storage';

import { backendOn, ensureUserId, supabase } from '@/lib/supabase';
import { uploadPhoto } from '@/lib/upload-photo';

import type { LatLng } from './food';

// Food spots: NGOs, langars, food banks and free-meal places (supabase/fix-005-food-spots.sql).
// They register like a restaurant on Foodpanda; donors with nobody nearby send food to them.
// Demo mode (no database): a few made-up spots around the user and this phone's own spot.

export type FoodSpot = {
  id: string;
  name: string;
  address: string;
  coord?: LatLng;
  hours?: string;
  phone?: string;
  /** Picture of the place (like a profile photo). */
  photo?: string;
};

export type SpotOffer = {
  postId: string;
  dish: string;
  donorName: string;
  servings: number;
  area: string;
  photoUrl?: string;
  /** Minutes left until the post closes, counted when loaded. */
  minutesLeft: number;
};

type SpotRow = {
  id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  hours: string | null;
  phone: string | null;
  photo_url?: string | null;
};

const toSpot = (r: SpotRow): FoodSpot => ({
  id: r.id,
  name: r.name,
  address: r.address,
  coord: r.lat != null && r.lng != null ? { latitude: r.lat, longitude: r.lng } : undefined,
  hours: r.hours ?? undefined,
  phone: r.phone ?? undefined,
  photo: r.photo_url ?? undefined,
});

const DEMO_KEY = 'dastarkhawan.mySpot';
/** No made-up spots: demo mode only shows the hub registered on this phone. */
const DEMO_SPOTS: FoodSpot[] = [];

const SPOT_COLUMNS: string = 'id, name, address, lat, lng, hours, phone, photo_url';
const SPOT_COLUMNS_OLD: string = 'id, name, address, lat, lng, hours, phone';

function db() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

/** All registered spots. */
export async function listSpots(): Promise<FoodSpot[]> {
  if (!backendOn) {
    const mine = await mySpot();
    return mine ? [mine, ...DEMO_SPOTS] : DEMO_SPOTS;
  }
  await ensureUserId();
  let res = await db().from('food_spots').select(SPOT_COLUMNS).limit(200);
  // fix-006 (the photo column) not run yet: load without photos.
  if (res.error && /photo_url/.test(res.error.message)) {
    res = await db().from('food_spots').select(SPOT_COLUMNS_OLD).limit(200);
  }
  const { data, error } = res;
  if (error) throw error;
  return ((data ?? []) as unknown as SpotRow[]).map(toSpot);
}

/** The spot this account runs, if it registered one. */
export async function mySpot(): Promise<FoodSpot | null> {
  if (!backendOn) {
    const raw = await AsyncStorage.getItem(DEMO_KEY);
    return raw ? (JSON.parse(raw) as FoodSpot) : null;
  }
  const uid = await ensureUserId();
  if (!uid) return null;
  let res = await db().from('food_spots').select(SPOT_COLUMNS).eq('owner_id', uid).maybeSingle();
  if (res.error && /photo_url/.test(res.error.message)) {
    res = await db().from('food_spots').select(SPOT_COLUMNS_OLD).eq('owner_id', uid).maybeSingle();
  }
  const { data, error } = res;
  if (error) throw error;
  return data ? toSpot(data as unknown as SpotRow) : null;
}

/** Registers the spot, or saves changes to it. photoUri = a newly picked photo on this phone. */
export async function saveSpot(spot: Omit<FoodSpot, 'id' | 'photo'>, photoUri?: string): Promise<void> {
  if (!backendOn) {
    const existing = await mySpot();
    await AsyncStorage.setItem(
      DEMO_KEY,
      JSON.stringify({ ...spot, id: existing?.id ?? 'my-spot', photo: photoUri ?? existing?.photo }),
    );
    return;
  }
  const uid = await ensureUserId();
  if (!uid) throw new Error('Not signed in');
  const photo = photoUri ? await uploadPhoto(uid, photoUri, 'hub') : undefined;
  const row = {
    ...(photo ? { photo_url: photo } : {}),
    name: spot.name,
    address: spot.address,
    lat: spot.coord?.latitude ?? null,
    lng: spot.coord?.longitude ?? null,
    hours: spot.hours ?? null,
    phone: spot.phone ?? null,
  };
  const existing = await mySpot();
  const { error } = existing
    ? await db().from('food_spots').update(row).eq('id', existing.id)
    : await db().from('food_spots').insert(row);
  if (error) throw error;
}

/** Donor: send a post to a spot (null takes it back). Demo: nothing to send to. */
export async function sendToSpot(postId: string, spotId: string | null): Promise<void> {
  if (!backendOn) return;
  const { error } = await db().rpc('send_to_spot', { post: postId, spot: spotId });
  if (error) throw error;
}

/** Spot: food donors sent to it, waiting for an answer. */
export async function spotOffers(): Promise<SpotOffer[]> {
  if (!backendOn) return [];
  const { data, error } = await db().rpc('spot_offers');
  if (error) throw error;
  type Row = {
    id: string;
    dish: string;
    donor_name: string;
    remaining: number;
    area: string;
    photo_url: string | null;
    expires_at: string;
  };
  return ((data ?? []) as Row[]).map((r) => ({
    postId: r.id,
    dish: r.dish,
    donorName: r.donor_name,
    servings: r.remaining,
    area: r.area,
    photoUrl: r.photo_url ?? undefined,
    minutesLeft: Math.max(0, Math.round((Date.parse(r.expires_at) - Date.now()) / 60000)),
  }));
}

/** Spot accepts: returns the request id; the address and code come with spotPickups. */
export async function acceptSpotOffer(postId: string): Promise<string> {
  const { data, error } = await db().rpc('accept_spot_offer', { post: postId });
  if (error) throw error;
  return String(data);
}

/** Spot accepts and a rider brings the food to the spot's address (fix-012). */
export async function acceptSpotOfferRider(
  postId: string,
  payer: 'donor' | 'me',
  fare: number,
): Promise<string> {
  const { data, error } = await db().rpc('accept_spot_offer_rider', { post: postId, new_payer: payer, new_fare: fare });
  if (error) throw error;
  return String(data);
}

export async function declineSpotOffer(postId: string): Promise<void> {
  const { error } = await db().rpc('decline_spot_offer', { post: postId });
  if (error) throw error;
}

export type SpotPickup = {
  requestId: string;
  dish: string;
  donorName: string;
  servings: number;
  status: 'accepted' | 'done';
  address?: string;
  code?: string;
  photoUrl?: string;
  /** A rider brings it: open (looking) → assigned → picked → arrived. */
  delivery?: boolean;
  stage?: 'open' | 'assigned' | 'picked' | 'arrived';
  riderName?: string;
};

/** Spot: food it accepted — where to collect it and the code to tell the donor. */
export async function spotPickups(): Promise<SpotPickup[]> {
  if (!backendOn) return [];
  const uid = await ensureUserId();
  if (!uid) return [];
  const { data, error } = await db()
    .from('claim_requests')
    .select('id, post_id, servings, status, mode, stage, rider_name, food_posts(dish, donor_name, photo_url)')
    .eq('requester_id', uid)
    .eq('channel', 'spot')
    .in('status', ['accepted', 'done'])
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  type Row = {
    id: string;
    post_id: string;
    servings: number;
    status: 'accepted' | 'done';
    mode: 'pickup' | 'delivery' | null;
    stage: SpotPickup['stage'] | null;
    rider_name: string | null;
    food_posts: { dish: string; donor_name: string; photo_url: string | null } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  return Promise.all(
    rows.map(async (r) => {
      const open = r.status === 'accepted';
      const delivery = r.mode === 'delivery';
      const [address, code] = open
        ? await Promise.all([
            // A rider collects it, so the spot only needs the code (for the rider at its door).
            delivery
              ? Promise.resolve(undefined)
              : db()
                  .rpc('get_post_address', { post: r.post_id })
                  .then((x) => (typeof x.data === 'string' ? x.data : undefined)),
            db()
              .rpc('get_request_code', { req: r.id })
              .then((x) => (x.data != null ? String(x.data) : undefined)),
          ])
        : [undefined, undefined];
      return {
        requestId: r.id,
        dish: r.food_posts?.dish ?? '—',
        donorName: r.food_posts?.donor_name ?? '',
        servings: r.servings,
        status: r.status,
        address,
        code,
        photoUrl: r.food_posts?.photo_url ?? undefined,
        delivery,
        stage: r.stage ?? undefined,
        riderName: r.rider_name ?? undefined,
      };
    }),
  );
}
