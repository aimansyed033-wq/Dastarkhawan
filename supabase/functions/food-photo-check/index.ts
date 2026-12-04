// Edge Function "food-photo-check": the AI look at a donor's food photo.
//
// When a donor adds a photo on "Share extra food", the app sends it here. Google Gemini (vision,
// free tier) looks at it and answers in a fixed JSON shape:
//   is_food         is this a photo of cooked or ready-to-eat food?
//   dish_en/dish_ur what the dish is, in English and Urdu (fills "What are you sharing?")
//   servings        roughly how many people it can feed (fills the number)
//   looks_spoiled   does anything in the photo suggest it has gone bad (mould, flies, burnt)?
//   concern         one short reason when it isn't food or looks spoiled
// The app shows this as a suggestion; the donor can change everything, and the safety box stays
// theirs to tick. A photo can't prove food is safe, so "looks fine" is never a promise.
//
// Settings: Edge Functions -> Secrets -> GEMINI_API_KEY (free key from aistudio.google.com).
// Optional: GEMINI_MODEL to try first (default gemini-3.6-flash); busy models fall back to others.
// "Verify JWT" stays ON: only signed-in users of the app can call it.
// Note: on Gemini's free tier, Google may use the requests to improve its products.

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// Tried in order: when one is busy (Google's 503 "high demand") or rate-limited, the next one
// answers. All three are free-tier models that read images.
const MODELS = [
  Deno.env.get('GEMINI_MODEL') || 'gemini-3.6-flash',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
].filter((m, i, all) => all.indexOf(m) === i);
const BUSY = [429, 500, 502, 503, 504];
const MAX_IMAGE_CHARS = 6_500_000; // ~4.8 MB of JPEG as base64; the app sends far less
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SYSTEM = `You check photos that people in Pakistan upload when they want to give away extra food \
to families nearby (homes, restaurants, wedding halls). Look only at the photo.

- is_food: true only for cooked or ready-to-eat food (biryani, salan, daal, roti, rice, sweets, \
fruit, packed meals). False for raw ingredients you can't eat as they are, empty plates, people, \
screenshots, text, or anything that isn't food.
- dish_en: a short everyday name as a Pakistani family would say it in English letters \
(e.g. "Chicken biryani", "Daal chawal", "Aloo gosht"). Empty if not food.
- dish_ur: the same name in Urdu script. Empty if not food.
- servings: how many people this amount could feed as one meal, judged from what is visible \
(the size of the pot, tray or plates). Whole number from 1 to 200. Use 1 if not food.
- looks_spoiled: true only if something visible suggests it has gone bad: mould, slime, \
discoloured or dried-out patches, flies or insects, very burnt, or clearly leftover scraps. \
Normal home food that just looks plain is not spoiled.
- concern: if is_food is false or looks_spoiled is true, one short plain sentence saying why \
(max 15 words). Otherwise empty.

Answer only with the JSON object.`;

const SCHEMA = {
  type: 'object',
  properties: {
    is_food: { type: 'boolean' },
    dish_en: { type: 'string' },
    dish_ur: { type: 'string' },
    servings: { type: 'integer' },
    looks_spoiled: { type: 'boolean' },
    concern: { type: 'string' },
  },
  required: ['is_food', 'dish_en', 'dish_ur', 'servings', 'looks_spoiled', 'concern'],
};

type Check = {
  is_food: boolean;
  dish_en: string;
  dish_ur: string;
  servings: number;
  looks_spoiled: boolean;
  concern: string;
};
type Interaction = {
  status?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  errors?: { code?: string; message?: string }[];
  error?: { code?: number | string; message?: string };
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { ok: false, reason: 'method' });

  const key = Deno.env.get('GEMINI_API_KEY') ?? '';
  if (!key) {
    console.error('[food-photo-check] GEMINI_API_KEY is not set');
    return reply(200, { ok: false, reason: 'not-set-up' });
  }

  let image = '';
  let mediaType = 'image/jpeg';
  try {
    const body = await req.json();
    image = typeof body.image === 'string' ? body.image.replace(/^data:[^,]+,/, '') : '';
    if (MEDIA_TYPES.includes(body.mediaType)) mediaType = body.mediaType;
  } catch {
    return reply(400, { ok: false, reason: 'bad-request' });
  }
  if (!image) return reply(400, { ok: false, reason: 'no-image' });
  if (image.length > MAX_IMAGE_CHARS) return reply(413, { ok: false, reason: 'too-big' });

  const ask = (model: string) =>
    fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        system_instruction: SYSTEM,
        input: [
          { type: 'text', text: 'Check this food photo.' },
          { type: 'image', data: image, mime_type: mediaType },
        ],
        response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
        store: false, // nothing kept on Google's side after the answer
      }),
    });

  try {
    let res: Response | undefined;
    let data: Interaction = {};
    const tried: string[] = [];
    // Two rounds through the models, with a short pause between, before giving up.
    rounds: for (let round = 0; round < 2; round++) {
      if (round) await new Promise((r) => setTimeout(r, 2500));
      for (const model of MODELS) {
        res = await ask(model);
        data = (await res.json().catch(() => ({}))) as Interaction;
        tried.push(`${model}:${res.status}`);
        if (!BUSY.includes(res.status)) break rounds;
        console.warn('[food-photo-check]', model, 'busy', res.status, '- trying the next one');
      }
    }
    if (!res) return reply(200, { ok: false, reason: 'failed' });
    if (BUSY.includes(res.status)) {
      return reply(200, { ok: false, reason: 'busy', status: res.status, detail: tried.join(' ') });
    }
    if (!res.ok) {
      const detail = String(data.error?.message ?? JSON.stringify(data)).slice(0, 300);
      console.error('[food-photo-check] Gemini error', res.status, detail);
      // Google's own message (no key in it) goes back too, so the app's log shows why.
      return reply(200, {
        ok: false,
        reason: res.status === 401 || res.status === 403 ? 'not-set-up' : 'api',
        status: res.status,
        detail,
      });
    }
    if (data.status && data.status !== 'completed') {
      console.error('[food-photo-check] not completed:', data.status, JSON.stringify(data.errors ?? []));
      return reply(200, { ok: false, reason: 'incomplete' });
    }

    let text = '';
    for (const step of data.steps ?? []) {
      if (step.type !== 'model_output') continue;
      for (const part of step.content ?? []) if (part.type === 'text' && part.text) text += part.text;
    }
    // Some models wrap JSON in ``` fences; take the object itself.
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const check = JSON.parse(json) as Check;
    return reply(200, {
      ok: true,
      isFood: !!check.is_food,
      dishEn: String(check.dish_en ?? '').trim(),
      dishUr: String(check.dish_ur ?? '').trim(),
      servings: Math.min(200, Math.max(1, Math.round(Number(check.servings) || 1))),
      looksSpoiled: !!check.looks_spoiled,
      concern: String(check.concern ?? '').trim(),
    });
  } catch (e) {
    console.error('[food-photo-check] failed', e instanceof Error ? e.message : e);
    return reply(200, { ok: false, reason: 'failed' });
  }
});
