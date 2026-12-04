// Edge Function "sms-in": an SMS arrived on Dastarkhawan's gateway phone.
//
// The Android app "SMS Gateway" (sms-gate.app) calls this URL for every SMS the phone gets.
// What people send (replies are in simple Urdu, one item per block, so they are easy to read):
//   <area>  e.g. "Samanabad" (a KHANA / FOOD / کھانا in front is skipped) → the 3 nearest foods.
//        Starts within 3 km and widens (6, 10, 15, 25 km); if nothing in the city, the nearest
//        food anywhere is still sent, with how many km away it is.
//   <area> <city>  e.g. "Samanabad Multan"  → that city; it is remembered for this phone.
//   1   (or "1 3") → ask the donor for food no. 1 (for 3 people); the donor sees it in the app
//   1 R (or "1 3 R") → the same, but a rider brings it home; the ride fund pays the rider
//   PATA <address> → where the rider should bring it (asked for after "1 R")
//   MADAD / HELP   → how to use it
// When the donor accepts, the "sms-send" function texts the address and the 4-digit code.
//
// Settings (Supabase → Edge Functions → Secrets):
//   SMS_GATEWAY_USER, SMS_GATEWAY_PASSWORD  from the gateway app (Settings → Cloud server)
//   SMS_SIGNING_KEY                         from the gateway app: Settings → Webhooks → Signing key
//   SMS_DEFAULT_CITY (optional)             city until a phone names one; default Lahore
//   LOCATIONIQ_KEY (optional)               free key from locationiq.com, for finding areas (exact and misspelled)
// "Verify JWT" must be OFF for this function: the gateway phone has no Supabase login.
// Instead every call is checked with the signing key, so nobody else can fake an SMS.

import { createClient } from 'npm:@supabase/supabase-js@2';

// ── SMS texts (Urdu): change the wording here ────────────────────────────────
// Dish and area names stay as the donor typed them.
type Item = { dish: string; people: number; place: string; km?: number };
const TEXT = {
  help: 'دسترخوان\n\nکھانا ڈھونڈنے کے لیے اپنے علاقے کا نام بھیجیں۔\n\nمثال: Samanabad\n\nدوسرا شہر ہو تو ساتھ لکھیں، جیسے: Samanabad Multan\n\nکھانا گھر منگوانا ہو تو نمبر کے ساتھ R لکھیں، جیسے: 1 R',
  list: (where: string, items: Item[], far: boolean, header?: string) =>
    `دسترخوان\n${header ?? (far ? `${where} کے قریب کھانا نہیں ملا۔ سب سے قریب یہ ہے:` : `${where} کے قریب کھانا:`)}\n\n` +
    items
      .map(
        (it, i) =>
          `${i + 1}) ${it.dish}\n${forPeople(it.people)}\nجگہ: ${it.place}${it.km != null ? ` (${kmText(it.km)})` : ''}`,
      )
      .join('\n\n') +
    '\n\nکھانا لینے کے لیے صرف اس کا نمبر بھیجیں۔\nمثال: 1\n\nاگر آپ 3 لوگ ہیں تو بھیجیں: 1 3\n\nگھر پر منگوانے کے لیے: 1 R',
  noFood: 'دسترخوان\n\nابھی کہیں بھی کھانا موجود نہیں۔\nتھوڑی دیر بعد اپنے علاقے کا نام دوبارہ بھیجیں۔',
  /** The area wasn't found, so the food nearest the city centre is listed instead. */
  roughHeader: (area: string, city: string) => `"${area}" نقشے پر نہیں ملا۔\n${city} میں یہ کھانا موجود ہے:`,
  noList: 'دسترخوان\n\nپہلے اپنے علاقے کا نام بھیجیں۔\n\nمثال: Samanabad',
  badNumber: (max: number) => `دسترخوان\n\n1 سے ${max} تک کوئی نمبر بھیجیں۔`,
  gone: 'دسترخوان\n\nیہ کھانا ختم ہو گیا ہے۔\nاپنے علاقے کا نام دوبارہ بھیجیں۔',
  already: 'دسترخوان\n\nآپ اس کھانے کے لیے پہلے ہی کہہ چکے ہیں۔\nڈونر کے جواب کا انتظار کریں۔',
  sent: (dish: string, n: number) =>
    `دسترخوان\n\nآپ کی درخواست ڈونر کو بھیج دی گئی ہے:\n${dish}، ${forPeople(n)}\n\nڈونر مان گیا تو آپ کو پتہ اور ایک کوڈ SMS میں ملے گا۔`,
  sentRider: (dish: string, n: number, fund: boolean) =>
    `دسترخوان\n\nآپ کی درخواست ڈونر کو بھیج دی گئی ہے:\n${dish}، ${forPeople(n)}\n\n` +
    `رائیڈر کھانا آپ کے گھر لائے گا${fund ? '۔ کرایہ رائیڈ فنڈ دے گا' : ''}۔\n\n` +
    'اب اپنا پتہ بھیجیں، شروع میں PATA لکھیں۔\nمثال: PATA مکان 5، گلی 3، اچھرہ',
  addressSaved:
    'دسترخوان\n\nآپ کا پتہ مل گیا۔\nڈونر مان گیا تو رائیڈر یہیں کھانا لائے گا، اور آپ کو ایک کوڈ SMS میں ملے گا۔',
  noRiderRequest: 'دسترخوان\n\nپہلے کھانے کا نمبر اور R بھیجیں۔\nمثال: 1 R',
  limited: 'دسترخوان\n\nآپ نے بہت زیادہ پیغام بھیجے ہیں۔\nایک گھنٹے بعد دوبارہ کوشش کریں۔',
};

/** 1 → "1 شخص کے لیے", 4 → "4 لوگوں کے لیے" */
const forPeople = (n: number) => (n === 1 ? '1 شخص کے لیے' : `${n} لوگوں کے لیے`);

const LIST_MINUTES = 180; // a food list can be answered for 3 hours
const MAX_SMS_PER_HOUR = 30; // per phone, so nobody can use up the SIM's SMS bundle
const MAX_SERVINGS = 15;
const LIST_SIZE = 3; // Urdu SMS are long: 3 foods keep the reply short
const KEYWORDS = ['KHANA', 'KHAANA', 'KHANNA', 'FOOD', 'کھانا'];

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});
// Missing settings are the usual reason nothing happens: name them in the Logs.
for (const k of ['SUPABASE_SERVICE_ROLE_KEY', 'SMS_GATEWAY_USER', 'SMS_GATEWAY_PASSWORD', 'SMS_SIGNING_KEY']) {
  if (!env(k)) console.error(`[sms-in] secret ${k} is not set`);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });

  // 1. Only the gateway phone may call this: check its signature on the exact body.
  const raw = await req.text();
  const ts = req.headers.get('x-timestamp') ?? '';
  const sig = req.headers.get('x-signature') ?? '';
  if (!(await validSignature(raw, ts, sig))) {
    // Say why in the logs: an old timestamp (a late retry) or a wrong signing key.
    const age = Math.round(Date.now() / 1000 - Number(ts));
    console.error(`[sms-in] refused: bad signature (timestamp ${ts ? `${age}s old` : 'missing'})`);
    return new Response('bad signature', { status: 401 });
  }

  let event: { id?: string; event?: string; payload?: { message?: string; sender?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response('bad json', { status: 400 });
  }
  if (event.event !== 'sms:received' || !event.id || !event.payload?.sender) return ok(`ignored event ${event.event}`);

  const phone = pkPhone(event.payload.sender);
  const body = (event.payload.message ?? '').trim().slice(0, 300);
  if (!phone) return ok(`not a Pakistani mobile number: ${String(event.payload.sender).slice(0, 4)}…`);

  // 2. The same SMS twice (the gateway retries) is handled once.
  const { error: saveError } = await db.from('sms_inbox').insert({ id: event.id, sender: phone, body });
  if (saveError?.code === '23505') return ok('already handled');
  if (saveError) {
    // Not a duplicate: the database refused (e.g. a wrong server key). Say so in the logs.
    console.error('[sms-in] database error', saveError);
    return ok(`database error: ${saveError.message}`);
  }

  // 3. Too many SMS from one phone: say so once, then stay quiet for the hour.
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db
    .from('sms_inbox')
    .select('id', { count: 'exact', head: true })
    .eq('sender', phone)
    .gte('received_at', hourAgo);
  const sent = count ?? 0;
  if (sent > MAX_SMS_PER_HOUR + 1) return ok(`rate limited (${sent} SMS this hour)`);

  // 4. Answer.
  const reply = sent > MAX_SMS_PER_HOUR ? TEXT.limited : await answer(phone, body);
  try {
    await sendSms(phone, reply);
  } catch (e) {
    console.error('[sms-in] could not send reply', e);
    return ok('reply failed');
  }
  return ok(`reply sent for "${body.slice(0, 30)}"`);
});

async function answer(phone: string, body: string): Promise<string> {
  const words = body.split(/[\s,،.\-]+/).filter(Boolean);
  const first = (words[0] ?? '').toUpperCase();

  if (!words.length || ['MADAD', 'HELP', 'مدد'].includes(first)) return TEXT.help;
  // "PATA house 5, street 3": where the rider should bring the food.
  if (['PATA', 'پتہ', 'پتا'].includes(first)) return saveDropAddress(phone, body.trim().replace(/^\S+\s*/, ''));
  if (/^\d+$/.test(first)) {
    // "1", "1 3", "1 R", "1 3 R": R (or RIDER / رائیڈر) anywhere asks for delivery.
    const rider = words.slice(1).some((w) => ['R', 'RIDER', 'رائیڈر'].includes(w.toUpperCase()));
    const people = words.slice(1).find((w) => /^\d+$/.test(w));
    return requestFood(phone, Number(first), Number(people ?? 1), rider);
  }
  // A sentence in the family's own words ("samnabad mein 3 log", "mujhe ichra me khana chahiye"):
  // the AI reads it. If it can't (busy, no key), the old rule below still answers.
  if (looksLikeSentence(words)) {
    const read = await understand(body);
    if (read) {
      console.log('[sms-in] AI read:', JSON.stringify(read));
      if (read.intent === 'choose' && read.choice > 0) {
        return requestFood(phone, read.choice, read.people || 1, read.rider);
      }
      if (read.intent === 'address' && read.address) return saveDropAddress(phone, read.address);
      if (read.intent === 'help') return TEXT.help;
      if (read.intent === 'find' && read.area) {
        return foodList(phone, [read.area, read.city].filter(Boolean).join(' '), read.people);
      }
    }
  }
  // Just "Ichhra" (or "KHANA Ichhra"): everything after the keyword is the area.
  const rest = KEYWORDS.includes(first) ? words.slice(1) : words;
  const area = rest.join(' ').slice(0, 60);
  return area ? foodList(phone, area) : TEXT.help;
}

// ── AI: reading an SMS written in the family's own words (Google Gemini, free tier) ─────
// Only the message text is sent, never the phone number. Rules answer clear messages first,
// so the AI is asked only when a message is a sentence, or an area isn't found on the map.

/** Words that show a message is a sentence, not just an area name. */
const FILLER = new Set([
  'MEIN',
  'MEN',
  'ME',
  'MAI',
  'MAIN',
  'MY',
  'MUJHE',
  'MUJHY',
  'HUM',
  'HAM',
  'HUMEN',
  'HAMEN',
  'CHAHIYE',
  'CHAHYE',
  'CHAHIE',
  'CHAIYE',
  'LOG',
  'LOGON',
  'LOGO',
  'BANDE',
  'AFRAD',
  'KE',
  'KA',
  'KI',
  'LIYE',
  'PLEASE',
  'PLZ',
  'PLS',
  'GHAR',
  'BHEJ',
  'BHEJO',
  'BHEJDO',
  'DO',
  'DE',
  'DEDO',
  'HAI',
  'HAIN',
  'HE',
  'HY',
  'KOI',
  'NEED',
  'WANT',
  'IN',
  'AT',
  'NEAR',
  'PASS',
  'PAAS',
  'QAREEB',
  'AREA',
  'WALA',
  'WALI',
  'میں',
  'مجھے',
  'ہمیں',
  'چاہیے',
  'لوگ',
  'لوگوں',
  'افراد',
  'کے',
  'کی',
  'کا',
  'لیے',
  'گھر',
  'بھیج',
  'دیں',
  'ہے',
  'ہیں',
]);
function looksLikeSentence(words: string[]) {
  return words.length >= 3 || words.some((w) => FILLER.has(w.toUpperCase()) || FILLER.has(w));
}

type SmsRead = {
  intent: 'find' | 'choose' | 'address' | 'help' | 'unknown';
  area: string;
  city: string;
  people: number;
  choice: number;
  rider: boolean;
  address: string;
};

/** Built when first needed (the city list is defined further down). */
const smsSystem = () => `You read SMS messages that families in Pakistan send to Dastarkhawan, a free \
food-sharing service, from basic keypad phones. Messages are short and often misspelled, in Roman \
Urdu, Urdu script, English or a mix. Fill every field:
- intent: "find" if they name a place to find free food near (e.g. "samnabad mein 3 log",
  "mujhe ichra me khana chahiye"); "choose" if they pick a food from a numbered list we sent
  ("pehla wala", "2 number", "number 1 bhej do"); "address" if they send their home address for a
  delivery; "help" if they greet or ask how it works; otherwise "unknown".
- area: the neighbourhood or place, spelled the usual way in English letters
  (Samanabad, Ichhra, Gulberg III, Model Town, Shahdara). Empty if none.
- city: one of ${Object.keys(CITIES).join(', ')} in lowercase, only if the message names it. Else empty.
- people: how many people need food, 1 to 15, if they say it. Else 0.
- choice: the food number they pick, only for intent "choose". Else 0.
- rider: true only if they ask for it to be brought or delivered home (ghar pe, bhej do, delivery).
- address: for intent "address", the address as written. Else empty.`;

const SMS_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: ['find', 'choose', 'address', 'help', 'unknown'] },
    area: { type: 'string' },
    city: { type: 'string' },
    people: { type: 'integer' },
    choice: { type: 'integer' },
    rider: { type: 'boolean' },
    address: { type: 'string' },
  },
  required: ['intent', 'area', 'city', 'people', 'choice', 'rider', 'address'],
};

/** Free-tier models that answer this; a busy one hands over to the next. */
const AI_MODELS = [env('GEMINI_MODEL') || 'gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-3.8-flash'].filter(
  (m, i, all) => all.indexOf(m) === i,
);
const AI_BUSY = [429, 500, 502, 503, 504];

/** What the SMS means, or null when the AI can't answer (no key, all models busy, an error). */
async function understand(text: string): Promise<SmsRead | null> {
  const key = env('GEMINI_API_KEY');
  if (!key) return null;
  for (const model of AI_MODELS) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' },
        body: JSON.stringify({
          model,
          system_instruction: smsSystem(),
          input: text.slice(0, 300),
          response_format: { type: 'text', mime_type: 'application/json', schema: SMS_SCHEMA },
          store: false,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (AI_BUSY.includes(res.status)) {
        console.warn('[sms-in] AI', model, 'busy', res.status);
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('[sms-in] AI error', res.status, JSON.stringify(data).slice(0, 300));
        return null;
      }
      let out = '';
      for (const step of data.steps ?? []) {
        if (step.type !== 'model_output') continue;
        for (const part of step.content ?? []) if (part.type === 'text' && part.text) out += part.text;
      }
      const r = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
      const city = String(r.city ?? '').toLowerCase();
      return {
        intent: ['find', 'choose', 'address', 'help'].includes(r.intent) ? r.intent : 'unknown',
        area: String(r.area ?? '')
          .trim()
          .slice(0, 60),
        city: CITIES[city] ? city : '',
        people: Math.min(MAX_SERVINGS, Math.max(0, Math.round(Number(r.people) || 0))),
        choice: Math.max(0, Math.round(Number(r.choice) || 0)),
        rider: !!r.rider,
        address: String(r.address ?? '')
          .trim()
          .slice(0, 200),
      };
    } catch (e) {
      console.error('[sms-in] AI failed', model, e instanceof Error ? e.message : e);
      return null;
    }
  }
  return null;
}

// ── Finding food near an area (like inDrive: start close, widen step by step) ─────

type Point = { lat: number; lng: number };
/** Rings in km. If nothing is inside the last one, the nearest food anywhere is sent. */
const RINGS_KM = [3, 6, 10, 15, 25];
const DEFAULT_CITY = (env('SMS_DEFAULT_CITY') || 'Lahore').toLowerCase();

/** City centres (to keep a typo search in the right city) and their Urdu names. */
const CITIES: Record<string, Point & { ur: string }> = {
  lahore: { lat: 31.52, lng: 74.35, ur: 'لاہور' },
  karachi: { lat: 24.86, lng: 67.01, ur: 'کراچی' },
  islamabad: { lat: 33.69, lng: 73.05, ur: 'اسلام آباد' },
  rawalpindi: { lat: 33.6, lng: 73.04, ur: 'راولپنڈی' },
  multan: { lat: 30.2, lng: 71.47, ur: 'ملتان' },
  faisalabad: { lat: 31.42, lng: 73.08, ur: 'فیصل آباد' },
  peshawar: { lat: 34.01, lng: 71.58, ur: 'پشاور' },
  quetta: { lat: 30.18, lng: 66.98, ur: 'کوئٹہ' },
  sialkot: { lat: 32.49, lng: 74.52, ur: 'سیالکوٹ' },
  gujranwala: { lat: 32.16, lng: 74.19, ur: 'گوجرانوالہ' },
  hyderabad: { lat: 25.4, lng: 68.37, ur: 'حیدرآباد' },
  bahawalpur: { lat: 29.4, lng: 71.68, ur: 'بہاولپور' },
  sargodha: { lat: 32.08, lng: 72.67, ur: 'سرگودھا' },
  sukkur: { lat: 27.7, lng: 68.86, ur: 'سکھر' },
};
const CITY_KM = 40;

type Post = {
  id: string;
  dish: string;
  remaining: number;
  area: string;
  address: string;
  lat: number | null;
  lng: number | null;
};

/**
 * Which city is this SMS about? A city written in the SMS wins and is remembered for the
 * phone ("Samanabad Multan" → Multan from now on). Otherwise the phone's last city, else Lahore.
 */
async function cityFor(phone: string, area: string): Promise<{ city: string; place: string }> {
  const lower = area.toLowerCase();
  const named = Object.keys(CITIES).find((c) => lower.includes(c) || area.includes(CITIES[c].ur));
  if (named) {
    await db.from('sms_users').upsert({ phone, city: named, updated_at: new Date().toISOString() });
    const place = area.replace(new RegExp(named, 'i'), '').replace(CITIES[named].ur, '').trim() || area;
    return { city: named, place };
  }
  const { data } = await db.from('sms_users').select('city').eq('phone', phone).maybeSingle();
  return { city: data?.city && CITIES[data.city] ? data.city : DEFAULT_CITY, place: area };
}

async function foodList(phone: string, area: string, people = 0): Promise<string> {
  const named = await cityFor(phone, area);
  const city = named.city;
  let place = named.place;
  let found = await findPlace(place, city);
  // Not on the map: maybe a spelling ("samnabad"). The AI suggests the usual spelling; try once more.
  if (!found) {
    const fixed = await understand(place);
    if (fixed?.area && fixed.area.toLowerCase() !== place.toLowerCase()) {
      const again = await findPlace(fixed.area, city);
      console.log(`[sms-in] AI spelling: "${place}" -> "${fixed.area}" ${again ? 'found' : 'still not found'}`);
      if (again) {
        found = again;
        place = fixed.area;
      }
    }
  }
  const where = `${place}، ${CITIES[city]?.ur ?? city}`;
  if (!found) console.log(`[sms-in] place not found on map: ${place} (${city}), using the city centre`);
  const centre = CITIES[city] ?? CITIES.lahore;
  const here = found ?? { lat: centre.lat, lng: centre.lng };

  const { data } = await db
    .from('food_posts')
    .select('id, dish, remaining, area, address, lat, lng')
    .gt('remaining', 0)
    .gt('expires_at', new Date().toISOString())
    .order('expires_at')
    .limit(200);
  const posts = (data ?? []) as Post[];

  // Distance to every food. Posts without GPS are placed by their address (once, then cached).
  let lookups = 0;
  const withKm: { post: Post; km: number }[] = [];
  for (const post of posts) {
    let at: Point | null = post.lat != null && post.lng != null ? { lat: post.lat, lng: post.lng } : null;
    if (!at && lookups < 5) {
      lookups++;
      const named = Object.keys(CITIES).find((c) => post.address.toLowerCase().includes(c));
      at = await findPlace(post.address, named ?? city);
    }
    if (at) withKm.push({ post, km: distanceKm(here, at) });
  }
  if (!withKm.length) return TEXT.noFood;
  withKm.sort((a, b) => a.km - b.km);

  // Closest ring that has food; if none (even 25 km), the nearest food anywhere.
  let picked = withKm.slice(0, LIST_SIZE);
  let far = true;
  for (const r of RINGS_KM) {
    const inRing = withKm.filter((x) => x.km <= r);
    if (inRing.length) {
      picked = inRing.slice(0, LIST_SIZE);
      far = r > RINGS_KM[0];
      break;
    }
  }
  console.log(`[sms-in] ${where}: ${picked.length} food, nearest ${Math.round(picked[0].km)} km`);

  await db.from('sms_sessions').upsert({
    phone,
    area: place.slice(0, 60),
    post_ids: picked.map((x) => x.post.id),
    updated_at: new Date().toISOString(),
  });
  const reply = TEXT.list(
    where,
    picked.map((x) => ({ dish: x.post.dish, people: x.post.remaining, place: x.post.area, km: x.km })),
    far,
    found ? undefined : TEXT.roughHeader(place, CITIES[city]?.ur ?? city),
  );
  // They already said how many: show their own number in the example ("1 3" for 3 people).
  return people > 1
    ? reply.replace('اگر آپ 3 لوگ ہیں تو بھیجیں: 1 3', `آپ ${people} لوگ ہیں تو بھیجیں: 1 ${people}`)
    : reply;
}

/**
 * "Samanabad" in Lahore → its spot on the map, remembered in sms_places.
 * First OpenStreetMap (exact names), then Photon, which also understands spellings like
 * "Samnabad" or "Gulbarg". The spot must lie within 40 km of that city, so Samanabad Lahore
 * and Samanabad Multan are never mixed up. Map errors are not remembered (tried again later).
 */
async function findPlace(text: string, city: string): Promise<Point | null> {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!clean) return null;
  const centre = CITIES[city] ?? CITIES.lahore;
  const query = clean.toLowerCase().includes(city) ? clean : `${clean}, ${city}`;
  const key = `${query}, pakistan`.toLowerCase();

  const { data: cached } = await db.from('sms_places').select('lat, lng, found').eq('query', key).maybeSingle();
  if (cached) return cached.found ? { lat: cached.lat, lng: cached.lng } : null;

  const inCity = (pt: Point | null) => (pt && distanceKm(pt, centre) <= CITY_KM ? pt : null);

  // a) A donor in this city already posted from an area with this name: use their GPS.
  const known = await knownArea(clean, centre);
  if (known) return known;

  // b) The map services, each on its own: one being blocked or busy doesn't stop the other.
  let failed = 0;
  let spot: Point | null = null;
  const lookups = [() => nominatim(`${query}, Pakistan`), () => photon(query, centre)];
  // LocationIQ (free key) first when set: keyed services don't block cloud servers.
  // Search finds exact names; autocomplete also catches misspellings ("Ichra" → Ichhra).
  if (env('LOCATIONIQ_KEY')) {
    lookups.unshift(
      () => locationiq('search', `${query}, Pakistan`),
      () => locationiq('autocomplete', query),
    );
  }
  for (const lookup of lookups) {
    try {
      spot = inCity(await lookup());
    } catch (e) {
      failed++;
      console.error('[sms-in] map lookup failed', String(e));
    }
    if (spot) break;
  }
  // "Not found" is remembered only when both services really answered.
  if (spot || !failed) {
    await db.from('sms_places').upsert({ query: key, found: !!spot, lat: spot?.lat ?? null, lng: spot?.lng ?? null });
  }
  return spot;
}

/** "samanabad" → the GPS of a food posted from Samanabad in this city (any time, even old ones). */
async function knownArea(text: string, centre: Point): Promise<Point | null> {
  const name = text.split(',')[0].trim();
  if (name.length < 3 || /[%_]/.test(name)) return null;
  const { data } = await db
    .from('food_posts')
    .select('lat, lng')
    .ilike('area', `%${name}%`)
    .not('lat', 'is', null)
    .limit(20);
  const near = ((data ?? []) as Point[]).find((pt) => distanceKm(pt, centre) <= CITY_KM);
  return near ? { lat: near.lat, lng: near.lng } : null;
}

const UA = { 'User-Agent': 'Dastarkhawan-SMS/1.0 (food sharing)' };

/** A map service that is down or busy throws, so the "not found" isn't remembered. */
async function nominatim(q: string): Promise<Point | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pk&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const hit = ((await res.json()) as { lat: string; lon: string }[])[0];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

/** LocationIQ: OpenStreetMap data behind a free key (5,000 lookups a day), so it isn't blocked. */
async function locationiq(kind: 'search' | 'autocomplete', q: string): Promise<Point | null> {
  const host = kind === 'search' ? 'us1.locationiq.com' : 'api.locationiq.com';
  const url =
    `https://${host}/v1/${kind}?format=json&limit=1&countrycodes=pk` +
    `&key=${encodeURIComponent(env('LOCATIONIQ_KEY'))}&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: UA });
  if (res.status === 404) return null; // LocationIQ answers "not found" with 404
  if (!res.ok) throw new Error(`locationiq ${res.status}`);
  const hit = ((await res.json()) as { lat: string; lon: string }[])[0];
  return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
}

async function photon(q: string, near: Point): Promise<Point | null> {
  const url = `https://photon.komoot.io/api/?limit=1&lat=${near.lat}&lon=${near.lng}&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  const hit = ((await res.json()) as { features?: { geometry: { coordinates: [number, number] } }[] }).features?.[0];
  return hit ? { lat: hit.geometry.coordinates[1], lng: hit.geometry.coordinates[0] } : null;
}

function distanceKm(a: Point, b: Point) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function kmText(km: number) {
  return km < 1 ? 'بالکل قریب' : `${Math.round(km)} کلومیٹر دور`;
}

// "1" or "1 3": the donor of food no. 1 gets a request (for 3 people).
async function requestFood(phone: string, choice: number, people: number, rider = false): Promise<string> {
  const since = new Date(Date.now() - LIST_MINUTES * 60_000).toISOString();
  const { data: session } = await db
    .from('sms_sessions')
    .select('area, post_ids')
    .eq('phone', phone)
    .gte('updated_at', since)
    .maybeSingle();
  if (!session) return TEXT.noList;

  const ids = session.post_ids as string[];
  if (choice < 1 || choice > ids.length) return TEXT.badNumber(ids.length);
  const postId = ids[choice - 1];

  const { data: post } = await db
    .from('food_posts')
    .select('id, dish, remaining, expires_at, lat, lng')
    .eq('id', postId)
    .maybeSingle();
  if (!post || post.remaining < 1 || Date.parse(post.expires_at) <= Date.now()) return TEXT.gone;

  const { data: open } = await db
    .from('claim_requests')
    .select('id')
    .eq('post_id', postId)
    .eq('phone', phone)
    .in('status', ['new', 'accepted'])
    .limit(1);
  if (open?.length) return TEXT.already;

  const servings = Math.max(1, Math.min(MAX_SERVINGS, post.remaining, Number.isFinite(people) ? people : 1));
  const base = { post_id: postId, channel: 'sms', area: session.area, servings, phone };

  if (!rider) {
    const { error } = await db.from('claim_requests').insert(base);
    if (error) {
      console.error('[sms-in] could not save request', error);
      return TEXT.gone;
    }
    return TEXT.sent(post.dish, servings);
  }

  // Delivery: a fair fare from the distance, paid by the ride fund (the family can't pay).
  // If the fund is short right now, the donor is asked to pay instead.
  const { city } = await cityFor(phone, session.area);
  const home = await findPlace(session.area, city).catch(() => null);
  const km = home && post.lat != null && post.lng != null ? distanceKm(home, { lat: post.lat, lng: post.lng }) : 3;
  const fare = Math.min(1500, Math.max(100, Math.round((60 + km * 30) / 10) * 10));
  const delivery = { ...base, mode: 'delivery', fare, drop_lat: home?.lat ?? null, drop_lng: home?.lng ?? null };
  let fund = true;
  let { error } = await db.from('claim_requests').insert({ ...delivery, payer: 'fund' });
  if (error) {
    console.log('[sms-in] ride fund could not take it, asking the donor', error.message);
    fund = false;
    ({ error } = await db.from('claim_requests').insert({ ...delivery, payer: 'donor' }));
  }
  if (error) {
    console.error('[sms-in] could not save delivery request', error);
    return TEXT.gone;
  }
  return TEXT.sentRider(post.dish, servings, fund);
}

/** "PATA ..." → saved on this phone's latest delivery request that has no address yet. */
async function saveDropAddress(phone: string, address: string): Promise<string> {
  const clean = address.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (clean.length < 3) return TEXT.noRiderRequest;
  const { data: open } = await db
    .from('claim_requests')
    .select('id')
    .eq('phone', phone)
    .eq('mode', 'delivery')
    .in('status', ['new', 'accepted'])
    .order('created_at', { ascending: false })
    .limit(1);
  const id = open?.[0]?.id;
  if (!id) return TEXT.noRiderRequest;
  const { error } = await db.from('claim_requests').update({ drop_address: clean }).eq('id', id);
  if (error) {
    console.error('[sms-in] could not save address', error);
    return TEXT.noRiderRequest;
  }
  return TEXT.addressSaved;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** "03001234567", "923001234567", "+92 300 1234567" → "+923001234567"; anything else → null. */
function pkPhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  const local = d.startsWith('92') ? d.slice(2) : d.startsWith('0') ? d.slice(1) : d;
  return /^3\d{9}$/.test(local) ? `+92${local}` : null;
}

/** HMAC-SHA256 of body + timestamp with the signing key, as the gateway signs it. */
async function validSignature(body: string, ts: string, sig: string) {
  const key = env('SMS_SIGNING_KEY');
  if (!key || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // older than 5 minutes
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(body + ts)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  const given = sig.toLowerCase();
  if (hex.length !== given.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

/** Sends an SMS from the gateway phone (sms-gate.app cloud server). */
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

/** Every outcome is written to the function's Logs (Supabase → Edge Functions → sms-in → Logs). */
function ok(note: string) {
  console.log(`[sms-in] ${note}`);
  return new Response(JSON.stringify({ ok: true, note }), { headers: { 'Content-Type': 'application/json' } });
}
