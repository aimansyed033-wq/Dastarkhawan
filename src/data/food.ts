import { backendOn } from '@/lib/supabase';

// DEMO DATA — food posts placed around the user's real location, used ONLY when the app
// runs without Supabase keys. With the database, only real posts are shown.

export type LatLng = { latitude: number; longitude: number };
type Bi = { en: string; ur: string };

export type FoodPost = {
  id: string;
  dish: Bi;
  donor: Bi;
  area: Bi;
  servings: number;
  minutesLeft: number;
  cookedAt: string;
  rating: number;
  verified: boolean;
  veg: boolean;
  tags: ('halal' | 'mild' | 'untouched' | 'covered')[];
  /** Offset from the user in km (east, north). Used by demo posts. */
  offsetKm: { east: number; north: number };
  /** Real position (posts from the database). Wins over offsetKm. */
  coord?: LatLng;
  /** True for posts that live in the Supabase database. */
  remote?: boolean;
  /** Public photo URL (database posts). */
  photoUrl?: string;
};

/** Used when location permission is denied: Ichhra, Lahore. */
export const FALLBACK_LOCATION: LatLng = { latitude: 31.5324, longitude: 74.3189 };

export const FOOD_POSTS: FoodPost[] = [
  {
    id: 'biryani',
    dish: { en: 'Chicken Biryani', ur: 'چکن بریانی' },
    donor: { en: 'Shadman Marquee', ur: 'شادمان مارکی' },
    area: { en: 'Shadman', ur: 'شادمان' },
    servings: 40,
    minutesLeft: 102,
    cookedAt: '9:30 PM',
    rating: 4.9,
    verified: true,
    veg: false,
    tags: ['halal', 'mild', 'untouched', 'covered'],
    offsetKm: { east: 0.5, north: 0.6 },
  },
  {
    id: 'daal',
    dish: { en: 'Daal Chawal + Roti', ur: 'دال چاول + روٹی' },
    donor: { en: 'Home kitchen', ur: 'گھر کا کچن' },
    area: { en: 'Ichhra', ur: 'اچھرہ' },
    servings: 15,
    minutesLeft: 130,
    cookedAt: '8:45 PM',
    rating: 4.7,
    verified: true,
    veg: true,
    tags: ['halal', 'untouched'],
    offsetKm: { east: -1.1, north: -0.8 },
  },
  {
    id: 'qorma',
    dish: { en: 'Qorma + Naan', ur: 'قورمہ + نان' },
    donor: { en: 'Al-Noor Restaurant', ur: 'النور ریسٹورنٹ' },
    area: { en: 'Model Town', ur: 'ماڈل ٹاؤن' },
    servings: 25,
    minutesLeft: 75,
    cookedAt: '9:10 PM',
    rating: 4.6,
    verified: true,
    veg: false,
    tags: ['halal', 'covered'],
    offsetKm: { east: 2.4, north: -3.1 },
  },
  {
    id: 'zarda',
    dish: { en: 'Zarda (sweet rice)', ur: 'زردہ' },
    donor: { en: 'Gulberg Banquet', ur: 'گلبرگ بینکوئٹ' },
    area: { en: 'Gulberg', ur: 'گلبرگ' },
    servings: 30,
    minutesLeft: 160,
    cookedAt: '9:00 PM',
    rating: 4.8,
    verified: true,
    veg: true,
    tags: ['halal', 'untouched'],
    offsetKm: { east: 5.2, north: 4.4 },
  },
];

/**
 * Food posted from this phone with "Share extra food" (demo: kept in memory).
 * Added on top of the demo posts so it also shows up in "Food near you".
 */
const LIVE_POSTS: FoodPost[] = [];

export function addLivePost(post: FoodPost) {
  LIVE_POSTS.unshift(post);
}

export function removeLivePost(id: string) {
  const i = LIVE_POSTS.findIndex((p) => p.id === id);
  if (i >= 0) LIVE_POSTS.splice(i, 1);
}

/** Posts from the database (all donors), refreshed by useRemoteFeed. */
let REMOTE_POSTS: FoodPost[] = [];

export function setRemotePosts(posts: FoodPost[]) {
  REMOTE_POSTS = posts;
}

function allPosts(remote: FoodPost[] = REMOTE_POSTS) {
  // With the database there is no made-up food: only what real donors posted.
  return backendOn ? remote : [...LIVE_POSTS, ...FOOD_POSTS];
}

export function findFood(id: string | undefined): FoodPost | undefined {
  return allPosts().find((f) => f.id === id);
}

/** Position of a post on the map, relative to the user. */
export function positionOf(post: FoodPost, center: LatLng): LatLng {
  if (post.coord) return post.coord;
  const kmPerDegLat = 110.574;
  const kmPerDegLng = 111.32 * Math.cos((center.latitude * Math.PI) / 180);
  return {
    latitude: center.latitude + post.offsetKm.north / kmPerDegLat,
    longitude: center.longitude + post.offsetKm.east / kmPerDegLng,
  };
}

/** Straight-line distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) * Math.cos((b.latitude * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export const RADII_KM = [2, 5, 10] as const;
export type Radius = (typeof RADII_KM)[number];

/**
 * inDrive-style search: posts inside the chosen radius, closest first.
 * If nothing is inside it, automatically widen to the next radius.
 */
export function nearbyFood(center: LatLng, radius: Radius, remote?: FoodPost[]) {
  // Screens pass the feed's posts in, so React (and its compiler) knows the list changed.
  const withDistance = allPosts(remote)
    .filter((post) => post.servings > 0)
    .map((post) => ({
      post,
      km: distanceKm(center, positionOf(post, center)),
    }))
    .sort((a, b) => a.km - b.km);

  for (const r of RADII_KM.filter((r) => r >= radius)) {
    const inside = withDistance.filter((x) => x.km <= r);
    if (inside.length) return { items: inside, usedRadius: r, widened: r !== radius };
  }
  return { items: withDistance, usedRadius: 10 as Radius, widened: true };
}

export function formatMinutes(min: number, lang: 'en' | 'ur') {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (lang === 'ur') return h ? `${h} گھنٹے ${m} منٹ` : `${m} منٹ`;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Suggested rider fare in rupees for a distance. */
export function suggestedFare(km: number) {
  const base = Math.max(100, Math.round((60 + km * 30) / 10) * 10);
  return { low: base, high: base + 40 };
}
