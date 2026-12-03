// Edge Function "push-notify": phone alerts that arrive even when the app is closed.
//
// A database trigger (fix-012-rides-for-all.sql) calls this on every change to a request,
// a rider's fare offer, or food sent to a Food hub. This decides who should hear about it
// and sends the alert through Expo's push service to the phones in public.push_tokens.
// SMS families get the rider news by SMS instead (through the gateway phone).
//
// Settings: none to copy. The trigger and this function share a secret kept in the database.
// Secrets it reuses (optional): SMS_GATEWAY_USER / SMS_GATEWAY_PASSWORD, for the SMS families.
// "Verify JWT" must be OFF: the database calls it, not a signed-in user.

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

type Req = {
  id: string;
  post_id: string;
  requester_id: string | null;
  channel: 'app' | 'sms' | 'spot';
  phone: string | null;
  area: string;
  servings: number;
  status: 'new' | 'accepted' | 'declined' | 'done';
  mode: 'pickup' | 'delivery' | null;
  stage: 'open' | 'assigned' | 'picked' | 'arrived' | null;
  rider_id: string | null;
  rider_name: string | null;
  fare: number | null;
  drop_address: string | null;
  drop_lat: number | null;
};
type Change = {
  table: string;
  type: 'INSERT' | 'UPDATE';
  record: Record<string, unknown>;
  old_record?: Record<string, unknown>;
};
type Push = { to: string[]; title: string; body: string };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const { data: ok } = await db.rpc('push_secret_ok', { given: req.headers.get('x-push-secret') ?? '' });
  if (!ok) return new Response('bad secret', { status: 401 });

  let change: Change;
  try {
    change = await req.json();
  } catch {
    return new Response('bad json', { status: 400 });
  }

  try {
    const pushes =
      change.table === 'claim_requests'
        ? await requestChanged(change.record as Req, change.old_record as Req | undefined)
        : change.table === 'fare_offers'
          ? await offerMade(change.record)
          : change.table === 'food_posts'
            ? await sentToHub(change.record)
            : [];
    await send(pushes);
    return new Response(JSON.stringify({ sent: pushes.length }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error('[push-notify] failed', e);
    return new Response('error', { status: 500 });
  }
});

// ── Who hears what ───────────────────────────────────────────────────────────

async function requestChanged(r: Req, old?: Req): Promise<Push[]> {
  const post = await postOf(r.post_id);
  if (!post) return [];
  const out: Push[] = [];
  const toUser = async (id: string | null, title: string, body: string) => {
    if (id) out.push({ to: await tokensOf([id]), title, body });
  };
  const riders = async (title: string, body: string) => out.push({ to: await tokensOfRole('rider'), title, body });
  const delivery = r.mode === 'delivery';
  const readyForRiders = (x: Req) =>
    x.status === 'accepted' && x.stage === 'open' && !x.rider_id && (!!x.drop_address || x.drop_lat != null);
  const jobText = `${post.dish} · ${r.servings} servings${r.fare ? ` · Rs ${r.fare}` : ''}`;

  if (!old) {
    // A new request.
    if (r.status === 'new') {
      await toUser(
        post.donor_id,
        `New request: ${post.dish}`,
        `${r.servings} servings · ${r.area}${r.channel === 'sms' ? ' (by SMS)' : ''}`,
      );
    } else if (r.channel === 'spot' && r.status === 'accepted') {
      await toUser(
        post.donor_id,
        `${r.area} accepted your food`,
        delivery ? 'A rider will collect it.' : 'They will collect it with their code.',
      );
    }
    if (delivery && readyForRiders(r)) await riders('New delivery job', jobText);
    return out;
  }

  if (old.status === 'new' && r.status === 'accepted') {
    if (r.channel === 'app') {
      await toUser(
        r.requester_id,
        'The donor said yes!',
        delivery ? `${post.dish}: now finding a rider.` : `${post.dish}: open the app for the address and your code.`,
      );
    }
  }
  if (old.status === 'new' && r.status === 'declined' && r.channel === 'app') {
    await toUser(r.requester_id, 'Not available', `${post.dish} can't be given. Look for other food nearby.`);
  }
  // A delivery becomes a job once it is accepted and has somewhere to go (SMS families send PATA).
  if (delivery && readyForRiders(r) && !readyForRiders(old)) await riders('New delivery job', jobText);

  if (delivery && r.stage !== old.stage) {
    const name = r.rider_name ?? 'The rider';
    if (r.stage === 'assigned') {
      await toUser(r.requester_id, `${name} is coming`, `${name} will collect ${post.dish} and bring it to you.`);
      await toUser(post.donor_id, `${name} is coming to you`, `To collect ${post.dish}. Have it ready.`);
      if (r.channel === 'sms' && r.phone)
        await sms(r.phone, `دسترخوان\n\nرائیڈر ${name} آپ کا کھانا لینے جا رہا ہے۔\nپہنچنے پر اسے اپنا کوڈ بتائیں۔`);
    } else if (r.stage === 'picked') {
      await toUser(r.requester_id, 'On the way', `${name} has collected ${post.dish}.`);
    } else if (r.stage === 'arrived') {
      await toUser(r.requester_id, `${name} has arrived`, 'Tell them your 4-digit code.');
      if (r.channel === 'sms' && r.phone)
        await sms(r.phone, `دسترخوان\n\nرائیڈر ${name} پہنچ گیا ہے۔\nاسے اپنا 4 ہندسوں کا کوڈ بتائیں۔`);
    }
  }
  if (old.status !== 'done' && r.status === 'done') {
    await toUser(post.donor_id, 'Handed over', `${r.servings} people will eat ${post.dish}. JazakAllah!`);
  }
  return out;
}

async function offerMade(o: Record<string, unknown>): Promise<Push[]> {
  const { data: r } = await db
    .from('claim_requests')
    .select('requester_id, channel')
    .eq('id', String(o.request_id))
    .maybeSingle();
  if (!r?.requester_id || r.channel !== 'app') return [];
  return [
    { to: await tokensOf([r.requester_id]), title: 'A rider made an offer', body: `${o.rider_name}: Rs ${o.fare}` },
  ];
}

async function sentToHub(p: Record<string, unknown>): Promise<Push[]> {
  const { data: spot } = await db.from('food_spots').select('owner_id').eq('id', String(p.spot_id)).maybeSingle();
  if (!spot) return [];
  return [
    {
      to: await tokensOf([spot.owner_id]),
      title: 'Food sent to you',
      body: `${p.dish} · ${p.remaining} servings from ${p.donor_name}`,
    },
  ];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function postOf(id: string) {
  const { data } = await db.from('food_posts').select('dish, donor_id').eq('id', id).maybeSingle();
  return data as { dish: string; donor_id: string } | null;
}

async function tokensOf(userIds: string[]) {
  const { data } = await db.from('push_tokens').select('token').in('user_id', userIds);
  return (data ?? []).map((t) => t.token as string);
}

/** Every phone whose user is on that side of the app right now (e.g. all riders). */
async function tokensOfRole(role: string) {
  const { data } = await db.from('push_tokens').select('token').eq('role', role).limit(1000);
  return (data ?? []).map((t) => t.token as string);
}

/** Expo's push service takes up to 100 messages per call. */
async function send(pushes: Push[]) {
  const messages = pushes.flatMap((p) =>
    p.to.map((to) => ({ to, title: p.title, body: p.body, sound: 'default', channelId: 'default' })),
  );
  for (let i = 0; i < messages.length; i += 100) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
    const json = await res.json().catch(() => null);
    // A phone that uninstalled the app: forget its token.
    const tickets = (json?.data ?? []) as { status: string; details?: { error?: string } }[];
    const gone = tickets
      .map((t, j) => (t.details?.error === 'DeviceNotRegistered' ? messages[i + j].to : null))
      .filter(Boolean) as string[];
    if (gone.length) await db.from('push_tokens').delete().in('token', gone);
  }
  if (messages.length) console.log(`[push-notify] sent ${messages.length}`);
}

/** SMS families: a short text from the gateway phone (only if the gateway is set up). */
async function sms(to: string, text: string) {
  if (!env('SMS_GATEWAY_USER')) return;
  const base = env('SMS_GATEWAY_URL') || 'https://api.sms-gate.app';
  const auth = btoa(`${env('SMS_GATEWAY_USER')}:${env('SMS_GATEWAY_PASSWORD')}`);
  await fetch(`${base}/3rdparty/v1/messages`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ textMessage: { text }, phoneNumbers: [to], ttl: 3600 }),
  }).catch((e) => console.error('[push-notify] sms failed', e));
}
