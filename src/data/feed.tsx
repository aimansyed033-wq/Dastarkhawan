import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { backendOn, ensureUserId, supabase } from '@/lib/supabase';

import { setRemotePosts, type FoodPost } from './food';

// "Food near you" from the database: every donor's food that is still available.
// Refreshed every few seconds and kept in food.ts, so findFood/nearbyFood see it.
// Without Supabase keys this does nothing and the demo posts are shown.

const POLL_SECONDS = 10;

type FeedRow = {
  id: string;
  donor_name: string;
  dish: string;
  remaining: number;
  veg: boolean;
  tags: FoodPost['tags'];
  area: string;
  lat: number | null;
  lng: number | null;
  photo_url: string | null;
  created_at: string;
  expires_at: string;
};

/** The latest database posts. Screens pass these to nearbyFood so they re-render on change. */
const FeedContext = createContext<FoodPost[]>([]);

type FeedStatus = { loading: boolean; refresh: () => Promise<void> };
/** First load still running (for skeletons), and a way to fetch again now (pull to refresh). */
const FeedStatusContext = createContext<FeedStatus>({ loading: false, refresh: async () => {} });

export function FeedProvider({ children }: { children: ReactNode }) {
  const [posts, setPosts] = useState<FoodPost[]>([]);
  const [loading, setLoading] = useState(backendOn);
  const reload = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let stopped = false;
    const load = async () => {
      await ensureUserId();
      const { data, error } = await client
        .from('food_posts')
        .select('id, donor_name, dish, remaining, veg, tags, area, lat, lng, photo_url, created_at, expires_at')
        .gt('expires_at', new Date().toISOString())
        .gt('remaining', 0)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error || stopped) return;
      const next: FoodPost[] = (data as FeedRow[]).map((r) => ({
        id: r.id,
        dish: { en: r.dish, ur: r.dish },
        donor: { en: r.donor_name, ur: r.donor_name },
        area: { en: r.area, ur: r.area },
        servings: r.remaining,
        minutesLeft: Math.max(0, Math.round((Date.parse(r.expires_at) - Date.now()) / 60000)),
        cookedAt: new Date(r.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        rating: 5,
        verified: false,
        veg: r.veg,
        tags: r.tags,
        offsetKm: { east: 0.2, north: -0.15 },
        coord: r.lat != null && r.lng != null ? { latitude: r.lat, longitude: r.lng } : undefined,
        remote: true,
        photoUrl: r.photo_url ?? undefined,
      }));
      setRemotePosts(next); // for findFood on other screens
      setPosts(next);
      setLoading(false);
    };
    reload.current = load;
    const run = () => load().catch(() => {});
    run();
    const timer = setInterval(run, POLL_SECONDS * 1000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <FeedStatusContext.Provider value={{ loading, refresh: () => reload.current().catch(() => {}) }}>
      <FeedContext.Provider value={posts}>{children}</FeedContext.Provider>
    </FeedStatusContext.Provider>
  );
}

/** Food from the database, for screens that list food. */
export function useFeedPosts() {
  return useContext(FeedContext);
}

export function useFeedStatus() {
  return useContext(FeedStatusContext);
}
