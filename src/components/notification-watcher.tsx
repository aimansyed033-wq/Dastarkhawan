import { useEffect, useRef } from 'react';

import { useAuth } from '@/auth/auth';
import { useDonations } from '@/data/donations';
import { listOpenJobs } from '@/data/jobs-remote';
import { useLanguage } from '@/i18n/language';
import { askNotifyPermission, notify, notifyPref, notifySupported } from '@/lib/notify';
import { registerPush } from '@/lib/push';
import { backendOn, ensureUserId, supabase } from '@/lib/supabase';

const POLL_MS = 15000;

/**
 * Watches for news while the app is running and shows a phone alert:
 *  - donor: someone asked for their food
 *  - receiver: the donor accepted, or a rider took the delivery
 *  - rider: new delivery jobs waiting
 * Draws nothing. The first look only remembers what is already there, so old news is not alerted.
 */
export function NotificationWatcher() {
  const { user } = useAuth();
  const { posts } = useDonations();
  const { t, lang } = useLanguage();
  const role = user?.role;
  const onBreak = user?.extras?.available === false;
  // The text helpers change on every draw; keep the latest without restarting the timers.
  const text = useRef({ t, lang });
  useEffect(() => {
    text.current = { t, lang };
  });

  // Ask once for permission after login (Android 13+ shows a pop-up), if alerts are wanted.
  useEffect(() => {
    if (!notifySupported || !user) return;
    notifyPref()
      .then((on) => (on ? askNotifyPermission() : false))
      .catch(() => {});
  }, [user]);

  // Alerts while the app is closed: save this phone's push token for the account and its side.
  useEffect(() => {
    if (!backendOn || !user) return;
    registerPush(role);
  }, [user, role]);

  // Donor: new requests on their posts (the donations data already refreshes itself).
  const seenRequests = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (role !== 'donor') {
      seenRequests.current = null;
      return;
    }
    const fresh = posts.flatMap((p) => p.requests.filter((r) => r.status === 'new').map((r) => ({ p, r })));
    if (!seenRequests.current) {
      seenRequests.current = new Set(fresh.map(({ r }) => r.id));
      return;
    }
    const { t, lang } = text.current;
    for (const { p, r } of fresh) {
      if (seenRequests.current.has(r.id)) continue;
      seenRequests.current.add(r.id);
      notify(t('notifyNewRequest', { dish: p.dish }), t('notifyNewRequestBody', { name: r.area[lang], n: r.servings }));
    }
  }, [posts, role]);

  // Receiver: their own requests — accepted, then a rider on the way.
  useEffect(() => {
    if (role !== 'receiver' || !backendOn || !supabase) return;
    const client = supabase;
    let known: Map<string, { status: string; rider: string | null }> | null = null;
    const check = async () => {
      const uid = await ensureUserId();
      if (!uid) return;
      const { data } = await client
        .from('claim_requests')
        .select('id, status, rider_name')
        .eq('requester_id', uid)
        .order('created_at', { ascending: false })
        .limit(20);
      const rows = (data ?? []) as { id: string; status: string; rider_name: string | null }[];
      const { t } = text.current;
      if (known) {
        for (const row of rows) {
          const before = known.get(row.id);
          if (row.status === 'accepted' && before?.status === 'new') {
            notify(t('notifyAccepted'), t('notifyAcceptedBody'));
          }
          if (row.rider_name && before && !before.rider) {
            notify(t('notifyRider'), t('notifyRiderBody', { name: row.rider_name }));
          }
        }
      }
      known = new Map(rows.map((r) => [r.id, { status: r.status, rider: r.rider_name }]));
    };
    check().catch(() => {});
    const timer = setInterval(() => check().catch(() => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [role]);

  // Rider: new delivery jobs.
  useEffect(() => {
    if (role !== 'rider' || !backendOn || onBreak) return;
    let seen: Set<string> | null = null;
    const check = async () => {
      const jobs = await listOpenJobs();
      const ids = jobs.map((j) => j.id);
      const { t } = text.current;
      if (seen) {
        const added = ids.filter((id) => !seen!.has(id));
        if (added.length) notify(t('notifyJobs'), t('notifyJobsBody', { n: added.length }));
      }
      seen = new Set(ids);
    };
    check().catch(() => {});
    const timer = setInterval(() => check().catch(() => {}), POLL_MS);
    return () => clearInterval(timer);
  }, [role, onBreak]);

  return null;
}
