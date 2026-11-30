import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContext, useEffect, useState, type ReactNode } from 'react';

import { backendOn } from '@/lib/supabase';

import {
  DonationsContext,
  minutesUntil,
  type ClaimRequest,
  type DonationsValue,
  type DonorPost,
} from './donations-core';
import { RemoteDonationsProvider } from './donations-remote';
import { addLivePost, removeLivePost, type FoodPost } from './food';

export type { ClaimRequest, DonorPost, FoodTag, NewPost, NewSmsRequest } from './donations-core';

// The donor's own posts and the requests that come in for them.
// Two versions behind one interface:
//  * Remote (donations-remote.tsx): Supabase database, when keys are set in .env.local.
//  * Local (below): demo mode, saved only on this phone with AsyncStorage.

const STORAGE_KEY = 'dastarkhawan.donations';

const newCode = () => String(Math.floor(1000 + Math.random() * 9000));

/** The same post in the shape "Food near you" uses. */
function toShared(p: DonorPost): FoodPost {
  const minutesLeft = minutesUntil(p.expiresAt);
  return {
    id: p.id,
    dish: { en: p.dish, ur: p.dish },
    donor: { en: p.donorName, ur: p.donorName },
    area: { en: p.area, ur: p.area },
    // Expired food is hidden by giving it no servings left.
    servings: minutesLeft > 0 ? p.remaining : 0,
    minutesLeft,
    cookedAt: new Date(p.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    rating: 5,
    verified: false,
    veg: p.veg,
    tags: p.tags,
    offsetKm: { east: 0.2, north: -0.15 },
  };
}

/** Picks the database version when Supabase keys are set, otherwise the demo version. */
export function DonationsProvider({ children }: { children: ReactNode }) {
  return backendOn ? (
    <RemoteDonationsProvider>{children}</RemoteDonationsProvider>
  ) : (
    <LocalDonationsProvider>{children}</LocalDonationsProvider>
  );
}

function LocalDonationsProvider({ children }: { children: ReactNode }) {
  const [posts, setPosts] = useState<DonorPost[]>([]);
  // The same objects are shown in "Food near you", so servings left stay in step.
  const [live] = useState(() => new Map<string, FoodPost>());
  const [loaded, setLoaded] = useState(false);

  const share = (p: DonorPost) => {
    const shared = toShared(p);
    live.set(p.id, shared);
    addLivePost(shared);
  };

  // Load saved posts once, with time left recounted from now.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const saved: DonorPost[] = raw ? JSON.parse(raw) : [];
        const fresh = saved.map((p) => ({ ...p, minutesLeft: minutesUntil(p.expiresAt) }));
        fresh.forEach(share);
        setPosts((now) => [...now, ...fresh.filter((p) => !now.some((n) => n.id === p.id))]);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    // Runs once on start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save after every change (only once loading finished, so nothing is overwritten).
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(posts)).catch(() => {});
  }, [loaded, posts]);

  const patchRequest = (
    postId: string,
    requestId: string,
    patch: (r: ClaimRequest, p: DonorPost) => Partial<ClaimRequest>,
    postPatch?: (p: DonorPost, r: ClaimRequest) => Partial<DonorPost>,
  ) =>
    setPosts((all) =>
      all.map((p) => {
        if (p.id !== postId) return p;
        const req = p.requests.find((r) => r.id === requestId);
        if (!req) return p;
        const next = {
          ...p,
          ...(postPatch ? postPatch(p, req) : {}),
          requests: p.requests.map((r) => (r.id === requestId ? { ...r, ...patch(r, p) } : r)),
        };
        const shared = live.get(postId);
        if (shared) shared.servings = next.remaining;
        return next;
      }),
    );

  const findRequest = (postId: string, requestId: string) =>
    posts.find((p) => p.id === postId)?.requests.find((r) => r.id === requestId);

  const value: DonationsValue = {
    mode: 'local',
    posts,
    deletePost: async (postId) => {
      removeLivePost(postId);
      live.delete(postId);
      setPosts((all) => all.filter((p) => p.id !== postId));
    },
    addPost: async (input, donorName) => {
      const now = Date.now();
      const post: DonorPost = {
        ...input,
        id: `mine-${now}`,
        donorName,
        remaining: input.servings,
        createdAt: now,
        expiresAt: now + input.minutesLeft * 60000,
        requests: [],
      };
      share(post);
      setPosts((all) => [post, ...all]);
      return post.id;
    },
    seedRequests: (postId, smsPhone) =>
      setPosts((all) =>
        all.map((p) =>
          p.id !== postId || p.requests.length
            ? p
            : {
                ...p,
                requests: [
                  {
                    id: `${postId}-a`,
                    channel: 'app',
                    area: { en: 'Ichhra', ur: 'اچھرہ' },
                    servings: Math.min(4, p.servings),
                    code: newCode(),
                    status: 'new',
                  },
                  {
                    id: `${postId}-s`,
                    channel: 'sms',
                    area: { en: 'Shadman', ur: 'شادمان' },
                    servings: Math.min(3, Math.max(1, p.servings - 4)),
                    phone: smsPhone,
                    code: newCode(),
                    status: 'new',
                  },
                ],
              },
        ),
      ),
    accept: async (postId, requestId) =>
      patchRequest(
        postId,
        requestId,
        () => ({ status: 'accepted' }),
        (p, r) => ({ remaining: Math.max(0, p.remaining - r.servings) }),
      ),
    decline: async (postId, requestId) => patchRequest(postId, requestId, () => ({ status: 'declined' })),
    markSmsSent: async (postId, requestId, by) =>
      patchRequest(postId, requestId, () => ({ smsSent: true, sentBy: by })),
    addSmsRequest: async (postId, req) => {
      const id = `${postId}-sms-${Date.now()}`;
      setPosts((all) =>
        all.map((p) =>
          p.id === postId
            ? { ...p, requests: [...p.requests, { ...req, id, channel: 'sms', status: 'new', code: newCode() }] }
            : p,
        ),
      );
      return id;
    },
    complete: async (postId, requestId, code) => {
      const req = findRequest(postId, requestId);
      if (!req || req.code !== code.trim()) return false;
      patchRequest(postId, requestId, () => ({ status: 'done' }));
      return true;
    },
    smsCode: async (postId, requestId) => findRequest(postId, requestId)?.code ?? '',
  };

  return <DonationsContext.Provider value={value}>{children}</DonationsContext.Provider>;
}

export function useDonations() {
  const ctx = useContext(DonationsContext);
  if (!ctx) throw new Error('useDonations must be used inside DonationsProvider');
  return ctx;
}

/** People fed so far from this phone's posts. */
export function servingsHandedOver(posts: DonorPost[]) {
  return posts.reduce(
    (sum, p) => sum + p.requests.filter((r) => r.status === 'done').reduce((s, r) => s + r.servings, 0),
    0,
  );
}
