// Edge Function "sms-send": the donor answered an SMS request in the app.
//   kind "accepted" → SMS the family the pickup address and their 4-digit code
//   kind "declined" → SMS them that this food isn't available, and how to look again
// Called by the donor's app (supabase.functions.invoke). Only the donor of that food can
// trigger it; the code never goes back to the app.
//
// Settings (Supabase → Edge Functions → Secrets): SMS_GATEWAY_USER, SMS_GATEWAY_PASSWORD.
// "Verify JWT" OFF for this function: the login is checked below instead.

import { createClient } from 'npm:@supabase/supabase-js@2';

const TEXT = {
  // Simple Urdu, one thing per line, like the replies from sms-in.
  accepted: (o: { dish: string; servings: number; address: string; area: string; code: string; minutes: number }) =>
    `دسترخوان\n\nڈونر مان گیا! آپ کا کھانا تیار ہے:\n${o.dish}، ${o.servings === 1 ? '1 شخص' : `${o.servings} لوگوں`} کے لیے\n\n` +
    `پتہ:\n${fullAddress(o.address, o.area)}\n\n` +
    `کھانا لیتے وقت یہ کوڈ بتائیں:\n${o.code}\n\n` +
    `${urduTime(o.minutes)} کے اندر پہنچ جائیں۔`,
  // Delivery: the rider brings it, so the family only needs the code (no donor address).
  acceptedRider: (o: { dish: string; servings: number; code: string }) =>
    `دسترخوان

ڈونر مان گیا! رائیڈر آپ کا کھانا آپ کے گھر لائے گا:
${o.dish}، ${o.servings === 1 ? '1 شخص' : `${o.servings} لوگوں`} کے لیے

` +
    `کھانا لیتے وقت رائیڈر کو یہ کوڈ بتائیں:
${o.code}`,
  declined: 'دسترخوان\n\nمعذرت، یہ کھانا نہیں مل سکا۔\n\nدوسرا کھانا ڈھونڈنے کے لیے اپنے علاقے کا نام دوبارہ بھیجیں۔',
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);

  // Who is asking? (the donor's login token, sent by the app)
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = await db.auth.getUser(token);
  const user = auth?.user;
  if (!user) return reply({ error: 'not logged in' }, 401);

  let input: { requestId?: string; kind?: string };
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'bad json' }, 400);
  }
  const kind = input.kind === 'declined' ? 'declined' : 'accepted';

  const { data: row } = await db
    .from('claim_requests')
    .select(
      'id, channel, phone, servings, area, code, status, sms_sent, mode, food_posts(donor_id, dish, address, area, expires_at)',
    )
    .eq('id', input.requestId ?? '')
    .maybeSingle();
  const post = row?.food_posts as unknown as {
    donor_id: string;
    dish: string;
    address: string;
    area: string;
    expires_at: string;
  } | null;
  if (!row || !post || post.donor_id !== user.id) return reply({ error: 'not your request' }, 403);
  if (row.channel !== 'sms' || !row.phone) return reply({ error: 'not an SMS request' }, 400);
  if (row.status !== kind) return reply({ error: `request is ${row.status}` }, 409);
  if (kind === 'accepted' && row.sms_sent) return reply({ ok: true, note: 'already sent' });

  const text =
    kind === 'accepted' && row.mode === 'delivery'
      ? TEXT.acceptedRider({ dish: post.dish, servings: row.servings, code: row.code })
      : kind === 'accepted'
        ? TEXT.accepted({
            dish: post.dish,
            servings: row.servings,
            address: post.address,
            area: post.area,
            code: row.code,
            minutes: Math.max(0, Math.round((Date.parse(post.expires_at) - Date.now()) / 60000)),
          })
        : TEXT.declined;

  try {
    await sendSms(row.phone, text);
  } catch (e) {
    console.error('[sms-send] gateway failed', e);
    return reply({ error: 'gateway failed' }, 502);
  }
  if (kind === 'accepted') {
    await db.from('claim_requests').update({ sms_sent: true, sent_by: 'gateway' }).eq('id', row.id);
  }
  return reply({ ok: true });
});

/** "House 12, Samanabad Multan" + "Samanabad Multan" → the area isn't written twice. */
function fullAddress(address: string, area: string) {
  const a = address.trim();
  return !area.trim() || a.toLowerCase().includes(area.trim().toLowerCase()) ? a : `${a}، ${area.trim()}`;
}

/** 130 → "2 گھنٹے 10 منٹ" */
function urduTime(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} منٹ`;
  return m ? `${h} گھنٹے ${m} منٹ` : `${h} گھنٹے`;
}

async function sendSms(to: string, text: string) {
  const base = env('SMS_GATEWAY_URL') || 'https://api.sms-gate.app';
  const auth = btoa(`${env('SMS_GATEWAY_USER')}:${env('SMS_GATEWAY_PASSWORD')}`);
  const res = await fetch(`${base}/3rdparty/v1/messages`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ textMessage: { text }, phoneNumbers: [to], ttl: 3600 }),
  });
  if (!res.ok) throw new Error(`gateway ${res.status}: ${await res.text()}`);
}

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
