import { createContext } from 'react';

import type { FoodPost, LatLng } from './food';

// Shared types for donations.tsx (demo) and donations-remote.tsx (database).

type Bi = { en: string; ur: string };
export type FoodTag = FoodPost['tags'][number];

export type ClaimRequest = {
  id: string;
  /** "app" = someone using the app. "sms" = someone with a keypad phone who sent KHANA by SMS. */
  channel: 'app' | 'sms' | 'spot';
  area: Bi;
  servings: number;
  /** For SMS users: the number the code is sent to. */
  phone?: string;
  /** 4-digit code the receiver says at handover. Empty when the database keeps it secret. */
  code: string;
  status: 'new' | 'accepted' | 'declined' | 'done';
  /** SMS users only: the code has been sent. */
  smsSent?: boolean;
  /** Who sent that SMS: Dastarkhawan's own bundle, or the donor's phone. */
  sentBy?: 'gateway' | 'donor';
  /** "delivery" = a rider brings it; the rider checks the code, not the donor. */
  mode?: 'pickup' | 'delivery';
  /** Delivery only: open (looking for a rider) → assigned → picked → arrived. */
  stage?: 'open' | 'assigned' | 'picked' | 'arrived';
  riderName?: string;
  /** Delivery: the rider fare offered, and who the receiver asked to pay it. */
  fare?: number;
  payer?: 'donor' | 'me' | 'split' | 'fund';
  /** The donor said no to this (the receiver pays instead). Needs fix-007. */
  declinedPayer?: 'donor' | 'split';
  /** How far the family is from the food, in km (fix-016). Missing for SMS and older requests. */
  km?: number;
};

export type DonorPost = {
  id: string;
  dish: string;
  servings: number;
  /** Servings not yet promised to anyone. */
  remaining: number;
  minutesLeft: number;
  veg: boolean;
  tags: FoodTag[];
  area: string;
  /** Exact address. Shared only with a receiver the donor accepted. */
  address: string;
  photoUri?: string;
  donorName: string;
  createdAt: number;
  /** When the food can no longer be picked up (ms since 1970). */
  expiresAt: number;
  requests: ClaimRequest[];
};

export type NewPost = Pick<
  DonorPost,
  'dish' | 'servings' | 'minutesLeft' | 'veg' | 'tags' | 'area' | 'address' | 'photoUri'
>;
export type NewSmsRequest = Pick<ClaimRequest, 'area' | 'servings' | 'phone'>;

export type DonationsValue = {
  /** "remote" = shared database, "local" = demo data on this phone only. */
  mode: 'local' | 'remote';
  posts: DonorPost[];
  /** First load from the database still running (for skeletons). */
  loading: boolean;
  /** Fetch again now (pull to refresh). */
  reload: () => Promise<void>;
  /** Returns the new post's id. Throws if it could not be saved. */
  addPost: (input: NewPost, donorName: string, coord?: LatLng) => Promise<string>;
  /** Deletes the donor's own post (and the requests for it). */
  deletePost: (postId: string) => Promise<void>;
  /** Demo only: pretend people nearby asked for this food. Does nothing with the database. */
  seedRequests: (postId: string, smsPhone?: string) => void;
  accept: (postId: string, requestId: string) => Promise<void>;
  decline: (postId: string, requestId: string) => Promise<void>;
  markSmsSent: (postId: string, requestId: string, by: 'gateway' | 'donor') => Promise<void>;
  /** Someone texted KHANA and was matched to this post. Returns the new request's id. */
  addSmsRequest: (postId: string, req: NewSmsRequest) => Promise<string>;
  /** Checks the receiver's code. Resolves true when it matches and the handover is recorded. */
  complete: (postId: string, requestId: string, code: string) => Promise<boolean>;
  /** The code to put in an SMS to someone with no app. */
  smsCode: (postId: string, requestId: string) => Promise<string>;
};

export const DonationsContext = createContext<DonationsValue | null>(null);

/** Minutes left until pickup closes, counted from now. */
export const minutesUntil = (expiresAt: number) => Math.max(0, Math.round((expiresAt - Date.now()) / 60000));
