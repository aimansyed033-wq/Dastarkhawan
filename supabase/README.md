# Database setup

Only needed to run Dastarkhawan with a real backend. Without it, the app runs in demo mode.

## Steps

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**. For each file below, in this order, paste it and press
   **Run**:

| # | File | What it adds |
|---|---|---|
| 1 | `setup.sql` | Food posts, requests, handover codes, privacy rules (already includes fix-001) |
| 2 | `fix-002-riders.sql` | Rider delivery |
| 3 | `fix-003-delete-account.sql` | "Delete account" in Settings |
| 4 | `fix-004-rider-offers.sql` | Drop-off address, riders' own fare offers |
| 5 | `fix-005-food-spots.sql` | Food hubs (NGOs, langars) |
| 6 | `fix-006-hub-photo.sql` | Photo for each hub |
| 7 | `fix-007-donor-payer.sql` | Donor can decline to pay the rider; posts up to 24 h |

   SMS only (skip if you don't set up the SMS gateway):

| # | File | What it adds |
|---|---|---|
| 8 | `fix-008-sms-gateway.sql` | SMS inbox and sessions |
| 9 | `fix-009-sms-server-access.sql` | Access for the SMS functions |
| 10 | `fix-010-sms-places.sql` | Remembers where area names are on the map |
| 11 | `fix-011-sms-city.sql` | Remembers each phone's city |

   `fix-001-request-policy.sql` is only for databases created before it; `setup.sql` already
   has it.

3. **Authentication → Sign In / Providers**: turn on **Anonymous sign-ins**. The SMS demo and
   first launch use them. Turn on Google and Phone if you want those logins
   (see `GOOGLE_LOGIN_SETUP.md`).
4. **Project Settings → API Keys**: copy the project URL and the **publishable** key into
   `.env.local` (see `.env.example`). Never put the secret key or database password in the app.

## Keys and secrets

- The app only ever uses the **publishable** key. Row level security protects the data.
- The SMS functions read their secrets from **Edge Functions → Secrets**, never from this repo.
  See `SMS_GATEWAY_SETUP.md`.
