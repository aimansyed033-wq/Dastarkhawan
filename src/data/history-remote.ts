import { ensureUserId, supabase } from '@/lib/supabase';

// History for receivers (food they asked for) and riders (deliveries they did).
// Donors' history is their own posts, which useDonations already has.

export type HistoryItem = {
  id: string;
  dish: string;
  donorName: string;
  photoUrl?: string;
  servings: number;
  status: 'new' | 'accepted' | 'declined' | 'done';
  mode: 'pickup' | 'delivery';
  fare?: number;
  createdAt: number;
};

type Row = {
  id: string;
  servings: number;
  status: HistoryItem['status'];
  mode: HistoryItem['mode'] | null;
  fare: number | null;
  created_at: string;
  requester_id: string | null;
  food_posts: { dish: string; donor_name: string; photo_url: string | null; donor_id: string } | null;
};

/** "received" = requests this person made; "delivered" = jobs this rider took. */
export async function loadHistory(kind: 'received' | 'delivered'): Promise<HistoryItem[]> {
  if (!supabase) return [];
  const uid = await ensureUserId();
  if (!uid) return [];
  const columns =
    'id, servings, status, mode, fare, created_at, requester_id, food_posts(dish, donor_name, photo_url, donor_id)';
  const query =
    kind === 'received'
      ? supabase.from('claim_requests').select(columns).eq('requester_id', uid)
      : // Riders: rider_id isn't readable as a column, but the database only shows a rider the
        // jobs they took. So: deliveries that aren't this person's own request or own food.
        supabase.from('claim_requests').select(columns).eq('mode', 'delivery').neq('requester_id', uid);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];
  return rows
    .filter((r) => kind === 'received' || r.food_posts?.donor_id !== uid)
    .map((r) => ({
      id: r.id,
      dish: r.food_posts?.dish ?? '—',
      donorName: r.food_posts?.donor_name ?? '',
      photoUrl: r.food_posts?.photo_url ?? undefined,
      servings: r.servings,
      status: r.status,
      mode: r.mode ?? 'pickup',
      fare: r.fare ?? undefined,
      createdAt: Date.parse(r.created_at),
    }));
}
