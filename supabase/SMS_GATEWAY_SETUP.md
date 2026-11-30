# Real SMS with an Android gateway phone

People with a keypad phone send an SMS to a normal number (a SIM in an old Android phone).
That phone passes the SMS to Dastarkhawan's server, and the server replies through the same phone.

```
Keypad phone ──SMS──▶ Gateway phone (SMS Gateway app) ──internet──▶ Supabase "sms-in"
                                    ▲                                     │
                                    └──────── reply SMS ◀─────────────────┘
Donor taps Accept in the app ──▶ Supabase "sms-send" ──▶ gateway phone ──SMS (address + code)──▶ keypad phone
```

What people send:

| They send | They get back |
|---|---|
| `Ichhra` (just the area; `KHANA Ichhra` works too) | The 3 nearest foods, numbered |
| `1` (or `1 3` for 3 people) | "Request sent to the donor…" — the donor sees it in the app |
| anything else | A short help SMS |
| *(donor accepts)* | Pickup address + 4-digit code |
| *(donor declines)* | "Not available, send your area again" |

All SMS wording is at the top of `supabase/functions/sms-in/index.ts` and `sms-send/index.ts`.

---

## Step 1 — The gateway phone

1. Any Android phone, Android 5 or newer, with a SIM that has an **SMS package** (every reply costs one SMS).
2. Install **SMS Gateway for Android** from its official GitHub page:
   https://github.com/capcom6/android-sms-gateway/releases/latest — download the `.apk`, open it, allow "install from this source".
3. Open the app, allow the SMS permissions.
4. On the **Home** tab switch on **Cloud server**, then tap **Start** (offline → online).
   A **username** and **password** appear under Cloud server. Keep them private.
5. **Settings → Webhooks → Signing key**: copy this key too.
6. Phone settings → Battery → this app → **Don't optimise / Unrestricted**, so Android doesn't stop it.
   Keep the phone on charge with internet (Wi-Fi or data).

## Step 2 — Database

Supabase → **SQL Editor** → run `supabase/fix-008-sms-gateway.sql` once.

## Step 3 — Secrets

Supabase → **Edge Functions → Secrets** → add:

| Name | Value |
|---|---|
| `SMS_GATEWAY_USER` | username from Step 1.4 |
| `SMS_GATEWAY_PASSWORD` | password from Step 1.4 |
| `SMS_SIGNING_KEY` | signing key from Step 1.5 |

(`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are already there by default.)

## Step 4 — The two functions

Supabase → **Edge Functions → Deploy a new function → Via editor**:

1. Name **`sms-in`** → delete the sample code → paste all of `supabase/functions/sms-in/index.ts` → **Deploy**.
2. Name **`sms-send`** → paste all of `supabase/functions/sms-send/index.ts` → **Deploy**.
3. Open each function → **Details / Settings** → switch **off "Enforce JWT verification"** → Save.
   (sms-in checks the signing key instead; sms-send checks the donor's login itself.)

## Step 5 — Connect the phone to sms-in

In a PowerShell terminal in the `dastarkhawan` folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\sms-webhook.ps1
```

Type the username and password from Step 1.4. It prints `Connected.`

## Step 6 — The app shows the real number

Add to `.env.local` (the gateway SIM's number):

```
EXPO_PUBLIC_SMS_NUMBER=03001234567
```

Restart the Expo server. The SMS screen now shows this number instead of 8040, and when a donor
accepts or declines an SMS request the gateway phone texts the family by itself.
Without this line the app stays in demo mode.

## Step 7 — Test

1. Donor (app): share some food with area e.g. *Ichhra*.
2. From another phone: SMS `Ichhra` to the gateway number → a list comes back.
3. Reply `1` → the donor sees a new request "by SMS".
4. Donor taps **Accept** → the other phone gets the address and code.
5. Go, say the code, donor enters it → done.

If something doesn't arrive: Supabase → Edge Functions → `sms-in` (or `sms-send`) → **Logs**,
and in the gateway app the **Messages** and webhook queue.

## Later: a short code like 8040

Only the `sendSms()` function and the way SMS arrive change (a new provider's API and webhook
format). The SMS logic, the database and the app stay the same; the number in `.env.local` changes.
