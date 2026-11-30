import { createContext, useContext, useState, type ReactNode } from 'react';

import { findFood, type FoodPost } from './food';

// The one food request the user is making right now (demo: kept in memory).

export type Payer = 'donor' | 'me' | 'split' | 'chat';
export type Rider = {
  id: string;
  name: string;
  initials: string;
  vehicle: string;
  rating: number;
  etaMin: number;
  fare: number;
  volunteer: boolean;
};
export type Stage = 'accepted' | 'picked' | 'onway' | 'delivered';

export type FoodRequest = {
  foodId: string;
  servings: number;
  mode: 'pickup' | 'delivery';
  payer: Payer;
  fare: number;
  rider?: Rider;
  /** 4-digit code the receiver tells the rider/donor at handover. */
  code: string;
  /** Database request id, for food posted by a real donor (pickup only). */
  remoteId?: string;
  /** Database requests: has the donor answered yet? */
  status?: 'new' | 'accepted' | 'declined' | 'done';
  /** Exact pickup address, shared once the donor accepts. */
  address?: string;
  /** Database deliveries: where the rider is in the job, and their name. */
  stage?: 'open' | 'assigned' | 'picked' | 'arrived';
  riderName?: string;
  /** Delivery: where the rider brings the food (shown to riders). */
  dropAddress?: string;
  /**
   * The food as it was when asked for. Once the donor accepts, the post can run out of
   * servings and leave the food list; the request still needs it until the handover.
   */
  food?: FoodPost;
  /** Delivery: the donor said no to paying (the receiver pays now), and whether they saw it. */
  declinedPayer?: 'donor' | 'split';
  declinedSeen?: boolean;
};

type RequestValue = {
  request: FoodRequest | null;
  start: (foodId: string, servings: number, mode: FoodRequest['mode']) => void;
  update: (patch: Partial<FoodRequest>) => void;
  clear: () => void;
};

const RequestContext = createContext<RequestValue | null>(null);

export function RequestProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<FoodRequest | null>(null);
  const value: RequestValue = {
    request,
    start: (foodId, servings, mode) =>
      setRequest({
        foodId,
        servings,
        mode,
        payer: 'donor',
        fare: 150,
        code: String(Math.floor(1000 + Math.random() * 9000)),
        food: findFood(foodId),
      }),
    update: (patch) => setRequest((r) => (r ? { ...r, ...patch } : r)),
    clear: () => setRequest(null),
  };
  return <RequestContext.Provider value={value}>{children}</RequestContext.Provider>;
}

export function useFoodRequest() {
  const ctx = useContext(RequestContext);
  if (!ctx) throw new Error('useFoodRequest must be used inside RequestProvider');
  return ctx;
}

/** The food of the current request: live from the list, or the copy kept when it was asked for. */
export function requestFood(request: FoodRequest | null): FoodPost | undefined {
  if (!request) return undefined;
  return findFood(request.foodId) ?? request.food;
}

/** Demo riders who "respond" to a request one after another. */
export function demoRiders(fare: number): Rider[] {
  return [
    {
      id: 'hamza',
      name: 'Hamza A.',
      initials: 'HA',
      vehicle: 'Student',
      rating: 4.9,
      etaMin: 7,
      fare: 0,
      volunteer: true,
    },
    {
      id: 'usman',
      name: 'Usman R.',
      initials: 'UR',
      vehicle: 'Honda 125',
      rating: 4.8,
      etaMin: 4,
      fare,
      volunteer: false,
    },
    {
      id: 'bilal',
      name: 'Bilal K.',
      initials: 'BK',
      vehicle: 'Honda 70',
      rating: 4.6,
      etaMin: 2,
      fare: fare + 30,
      volunteer: false,
    },
  ];
}
