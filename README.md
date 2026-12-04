# Dastarkhawan

Poverty is one of the deepest wounds Pakistan carries. One in four Pakistanis lives below the
poverty line, and countless families go to bed hungry every night. Yet every night, food from
weddings, restaurants and homes ends up in the bin: almost 36 million tonnes a year. The food
and the need are both there. What's missing is the bridge between them. **Dastarkhawan is that
bridge.**

Got extra food? Snap a photo, add how many people it can feed, and post it. Families nearby see
it on a live map, ask for it, and pick it up with a secret 4-digit code, so it reaches the right
person. Can't find anyone nearby? Food banks, NGO kitchens and free-meal spots can register on
Dastarkhawan too, so no extra food goes to waste.

Someone who can't afford a meal often has no smartphone or internet either. So they simply text
the name of their area, like **Ichhra**, from any keypad phone to Dastarkhawan's number. The SMS
reaches our server, which finds food near that area and texts back a numbered list. They reply
with a number, the request appears in the donor's app, and once the donor accepts, our server
texts back the pickup address and a secret code.

When the food is beyond walking distance, a rider closes the gap, and every delivery becomes an
honest day's earning for someone who needs work. A hungry family can't pay for a ride, so
kindness covers the fare. The donor pays, the two split it 50-50, or a volunteer rides
*fi sabeelillah*, asking nothing but Allah's reward.

---

## Run it on your phone

You won't need any accounts or keys. Without them, the app opens in **demo mode**: it starts
empty, and whatever you post stays on your phone. Share some food first, then switch to
**Get food** to find it.

| On your laptop | On your phone |
|---|---|
| [**Node.js**](https://nodejs.org) 20 or newer (the "LTS" download) | **Expo Go** (latest version) from the [Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent) |
| [**VS Code**](https://code.visualstudio.com) | An internet connection |

**1. Download the ZIP** and unzip it wherever you like. Prefer Git? `git clone <this repo's link>`.

**2. Open the unzipped folder in VS Code**, then go to **Terminal → New Terminal**.

**3. Install the dependencies:**
```bash
npm install
```

**4. Start the app:**
```bash
npx expo start --tunnel
```
A QR code will appear in the terminal.

**5. Open Expo Go on your phone** and scan it.

**6. Sign in (demo).** Enter any name and mobile number, followed by **any 6 digits** as the
code. Then choose who you are: **Get food**, **Share extra food**, **Deliver as a rider** or
**Food hub**.

### Where to look

| Try this | Where |
|---|---|
| Post surplus food with an expiry time and a safety check | **Share extra food** |
| Browse food on a map, closest first, and request it | **Get food** |
| Request a delivery. Riders bid a fare, inDrive-style, and you decide who covers it | Get food → a food → **Delivery** |
| The rider's view: nearby jobs, pickup → drop-off, and a fare of your own | **Deliver as a rider** |
| Food hubs: NGOs, langars, masjids and others who already serve free meals can sign up here and collect food for the people they look after | **Food hub** |
| **SMS for keypad phones**: an animated walkthrough and a working SMS simulator | First screen → **No smartphone? See how SMS works** |

---

## Four sides in one app

| | Who they are |
|---|---|
| **Receiver** | Someone with nothing to eat tonight, or anyone in need of a free meal |
| **Donor** | Anyone with food to spare: a household, a restaurant, a wedding hall |
| **Rider** | The link between the two when the food is too far to walk to |
| **Food hub** | NGOs, langars and masjids that already feed people free of charge |

### Receiver

**How it works**
1. Sign in and choose **Get food**.
2. Browse food nearby on a map or a list (within 2, 5 or 10 km), closest first.
3. Choose a dish and the number of servings, then decide: **pick it up** or have it **delivered**.
4. Once the donor accepts, the **address** and a **secret 4-digit code** are revealed.
5. Collect the food and share the code. That's it.
6. Every meal received is saved to their **history**.

**Under the hood**
- Food posts are stored in **Supabase (PostgreSQL)**. Location comes from **expo-location** and
  is plotted with **react-native-maps**.
- The exact address and the code are guarded by **row level security** and server-side
  functions, so only the right people ever see them.
- **expo-notifications** lets the receiver know the moment the donor responds.

### Donor

**How it works**
1. Sign in and choose **Share extra food**.
2. Post the food and fill in the details: a photo, servings, the address and how long it will
   keep.
3. Families nearby see it straight away. Each request is marked as coming **from the app or by
   SMS**.
4. **Accept** shares the address with that family. **Decline** lets them know.
5. When they arrive, enter their code to confirm the handover.
6. No takers nearby? **Send it to a Food hub** so it still ends up on someone's plate.

**Under the hood**
- Photos live in **Supabase Storage**. Posts expire on their own, within a day at most.
- Accepting a request and confirming a handover both happen **on the server**, so one plate can
  never be promised to two people.
- For SMS families, a **Supabase Edge Function** texts the address and code. The code never
  touches the donor's phone.

### Rider

**How it works:** switch to available, browse nearby jobs (**Pickup → Drop-off**, the fare and
who's paying), take one, and mark each stage: *on the way* → *collected* → *arrived*. The
family's code closes the delivery.

**Who covers the fare?**
- The **donor** pays, the two **split it 50/50**, or the **receiver** pays.
- The donor is free to decline, and the receiver then decides whether to carry on or cancel.
- A **volunteer** can deliver for free, *fi sabeelillah*.
- Riders can also **name their own fare**, inDrive-style.

**Under the hood:** jobs, fare offers and stages are all kept in Supabase. Each job is locked to
a single rider on the server, and both the donor and the family can follow every stage as it
happens.

### Food hub

**How it works:** register the place (name, address, opening hours, contact and a photo). Donors
nearby can find it and send over food nobody else claimed. The hub accepts it and collects it
with a code.

**Under the hood:** hubs are stored in Supabase. Each hub can edit only its own details, and food
sent to a hub goes through the same code check as a family.

---

## SMS: food for people with no smartphone and no internet

This is where Dastarkhawan stands apart. **The people who need free food the most often own
nothing more than a basic keypad phone.** Every other food app leaves them behind. Dastarkhawan
doesn't.

> ### No app. No internet. No smartphone.
> Just one SMS with the name of your area.

To make it easy to grasp, the app includes an **animated walkthrough and a working SMS
simulator** right on the first screen: **No smartphone? See how SMS works**.

### How it works

```
Keypad phone                           Dastarkhawan                          Donor's app

"Samanabad"           ───────────►   finds the 3 nearest foods
                      ◄───────────   "1) Biryani, 5 people, 2 km
                                      2) Daal roti, 3 people, 4 km …"
"1"  (or "1 3" for 3 people) ──────►  request sent  ─────────────────►   New request · by SMS
                                                                         Donor taps Accept
                      ◄───────────   "Address: … Code: 4821"  ◄────────
Collects the food and gives the code. Done.
```

1. Text **just the name of your area** from any phone, for example `Samanabad`.
2. Receive the **3 nearest foods**, written in **simple Urdu**.
3. Reply with the food's number: `1`, or `1 3` for 3 people.
4. Once the donor accepts, an SMS arrives with the **pickup address and a secret code**.

### Under the hood
- An ordinary Android phone with a SIM runs the open-source **[SMS Gateway](https://sms-gate.app)**
  app. It forwards every SMS to our server and sends our replies back out.
- A **Supabase Edge Function** verifies that each SMS is genuine, locates the area on the map
  (**OpenStreetMap**), measures the distance to every available meal and replies.
- Phone numbers stay private. Donors only ever see a masked number.

---

## AI food photo check

When a donor adds a photo on **Share extra food**, **Google Gemini** (`gemini-3.6-flash`, a
vision model on Gemini's free tier) looks at it in a couple of seconds and:

- **fills in the dish name** (in English or Urdu, following the app's language) and **roughly
  how many people it can feed**, so a donor at a wedding hall doesn't have to count;
- **stops the post if the photo isn't food** (a selfie, a screenshot, an empty plate);
- **warns if the food looks spoiled** (mould, flies, burnt or dried-out patches) and un-ticks the
  "safe to eat" box, so the donor has to look again and confirm it themselves.

### How it works
- The app sends the photo to a **Supabase Edge Function** (`food-photo-check`), never straight to
  the AI, so the API key stays on the server.
- The function calls the **Gemini Interactions API** with the image, a short instruction written
  for food in Pakistan, and a **fixed JSON schema** (`is_food`, `dish_en`, `dish_ur`, `servings`,
  `looks_spoiled`, `concern`), so the answer always has the same shape and can be checked.
- **When a model is busy** (Google's "high demand" error, which we hit in testing), the function
  moves on to the next free model (`gemini-4-hydrogen`, then `gemini-3.8-flash`) instead of failing.
- Requests are sent with `store: false`, so Google doesn't keep the interaction for later use in
  the API.
- **Why Gemini:** it has a free tier that can read images, which keeps a student project at
  zero cost. The model can be changed with one setting (`GEMINI_MODEL`).

### Limits, honestly
- **A photo can't prove food is safe.** The check can only catch what is visible; the donor still
  confirms safety, and the family still checks the food. "Looks fine" is a suggestion, not a promise.
- **Servings are an estimate** from the size of the pot or tray in the picture. The donor can
  change the number, and it is often off for very large or very small amounts.
- **Unusual dishes** may get a generic name ("Rice dish"). The donor can edit it.
- **Free tier:** it has rate limits, and on the free tier Google may use requests to improve its
  products. A paid key removes both.
- **No internet, or the function not set up:** the card says the photo couldn't be checked, and
  posting still works as before. Demo mode (no backend) skips the check.

### Testing it
| Photo | Expected |
|---|---|
| A pot of biryani | "Looks like Chicken biryani, enough for about 8 people"; dish and number filled in |
| A plate of daal and roti | Dish filled in, a small number of servings |
| A selfie or a screenshot | "This photo doesn't look like food"; Post is blocked until the photo changes |
| Food with visible mould | "The food in this photo may not be fresh"; safety box un-ticked |
| Airplane mode | "Couldn't check the photo right now. You can still post." |

---

## AI for SMS: families can write in their own words

A family with a keypad phone doesn't have to learn a format. When an SMS is a sentence
(`samnabad mein 3 log`, `mujhe ichra me khana chahiye`, `pehla wala bhej do`, or Urdu script),
**Google Gemini** reads it and works out the **area (spelled correctly), the city, how many people,
which food they picked, and whether they want a rider**. A misspelt area that isn't found on the
map (`samnabad`) is corrected by the AI and looked up once more.

| SMS from a family | What the AI understands | What happens |
|---|---|---|
| `samnabad mein 3 log` | find food · Samanabad · 3 people | nearest 3 foods, with "send 1 3" for 3 people |
| `mujhe ichra me khana chahiye` | find food · Ichhra | nearest 3 foods in Urdu |
| `pehla wala bhej do` | choose food 1 · rider | request sent, rider asked for |
| `samnabad` (one word, misspelt) | spelling → Samanabad | found on the map, list sent |

**Clear messages never wait for the AI.** `Samanabad`, `1`, `1 3`, `1 R` and `PATA ...` are answered
by the same rules as before. The AI is asked only when the rules can't read a message. If Gemini is
busy or unreachable, the old rules still answer, so no SMS goes unanswered. **Only the message text
is sent to the AI, never the phone number**, and requests use `store: false`. On the free tier,
Google may use the text to improve its products.

---

## How testing shaped Dastarkhawan

Every part of the app was tested on real phones, with real SMS, against the real database. Most of
what Dastarkhawan does today came from something that broke in testing. The main ones:

| What we tested | What we saw | What we changed |
|---|---|---|
| Sending area names by SMS (Samanabad, Writers Colony, Mumtazabad, Gulberg) | Every reply said the area wasn't on the map. The logs showed the free OpenStreetMap services refusing our server (HTTP 403). | Added **LocationIQ** (free key), tried each map service on its own, and fell back to the city centre instead of failing. We chose not to hard-code a list of areas, so it works in any city. |
| The same SMS from people in different cities | "Samanabad" exists in both Lahore and Multan. | A city written in the SMS (`Samanabad Multan`) is used and remembered for that phone, and a place must lie within 40 km of its city. |
| The text of our own replies | The address came out twice ("Samanabad Multan, Samanabad Multan"). | Cleaned up how the address is written. |
| Asking testers to send `KHANA Samanabad` | People just wrote the area's name. | The keyword became optional: the area alone works. |
| Testers writing naturally (`samnabad mein 3 log`) | The rules couldn't read sentences or misspellings. | Added **Gemini** to read free-form SMS; clear messages still use the fast rules, which also answer when the AI is busy. |
| Replies from the gateway phone | Supabase logged "reply sent", but the SIM showed "Not sent", and later replies got stuck. | Moved the gateway to another phone and SIM, and restarting the gateway service clears a stuck queue. We kept video evidence of the working gateway. |
| The AI food photo check at night | Gemini answered correctly once, then returned "high demand" (HTTP 503) for every free model. | The check now tries three free models in two rounds, and posting is never blocked when the AI is busy. |
| Installing the Android APK | "Dastarkhawan keeps stopping" on launch. The crash report pointed to WorkManager's database. Inspecting the APK showed WorkManager 2.9.1 running on an older Room 2.5.0. | Pinned WorkManager 2.10.1 (with Room 2.6.1) through a build plugin, and checked the libraries inside the new APK before sharing it. |
| Rider sign up | Finish said "Couldn't save". The logs said "Bucket not found". | Added private storage for licence and CNIC photos (`fix-015`) and a clear message if it is missing. |
| Small things on the phone | Pulling the dark-mode bell started pull-to-refresh; the side menu didn't cover the whole screen on Android; one animation crashed Expo Go. | Fixed each one and retested on the phone. |
| Feedback while using it | Clutter on screens, donor names shown to families, and a ride fund anyone could use. | Removed the clutter, hid donor names from families, and made the ride fund donor-only. |

---

## What's next for Dastarkhawan

### On the way
- **Riders for SMS families.** Reply `1 R` to ask for a rider. For now, an SMS family has to walk
  to the food.
- **Riders for Food hubs.** Riders carry a donor's food to an NGO or a langar.
- **Push notifications**, even when the app is closed.
- **Live rider tracking** on the map.
- **Phone verification by OTP**, and a "Forgot PIN" option.
- **Report and block**, backed by an admin panel.

### How we'll scale it
1. **A free short code (8040)** through a telecom partner, along with a **missed-call** option:
   give a missed call and get the nearest food by SMS.
2. **Partners who already feed people:** Saylani, Edhi, Alkhidmat, Rizq, Robin Hood Army,
   langars and masjids as Food hubs, with restaurants, caterers and wedding halls as everyday
   donors.
3. **A ride fund:** "Sponsor a ride for Rs 150", funded by zakat, sadqa and local businesses, so
   no family is ever left without a ride.
4. **Every city, every language:** more cities, Punjabi, Sindhi and Pashto, a **voice line** for
   those who can't read, and a **WhatsApp bot**.
5. **Shared rides:** one rider picks up from several donors in a single trip, bringing down the
   cost of every meal delivered.
6. **Ready for scale:** live updates through Supabase Realtime, and map search handled on the
   server with PostGIS.

---

## Tech stack

| Part | What we used |
|---|---|
| **App** | **Expo SDK 58**, **React Native 0.88**, **TypeScript**, **Expo Router**, **React Compiler** |
| **Maps and location** | `react-native-maps`, `expo-location` |
| **Photos** | `expo-image-picker`, `expo-image`, Supabase Storage |
| **Alerts** | `expo-notifications` |
| **Languages** | English and Urdu, fully right-to-left |
| **Database** | **Supabase**: PostgreSQL with row level security on every table, and server-side functions for every step that must not be tampered with |
| **Login** | Supabase Auth: Google, phone number, and anonymous sign-in on first use |
| **SMS server** | **Supabase Edge Functions** (Deno, TypeScript) |
| **SMS gateway** | An Android phone running the open-source SMS Gateway app, with signed webhooks |
| **Place search** | **LocationIQ**, with OpenStreetMap **Nominatim** and **Photon** tried as well, cached in the database |
| **Demo mode** | Runs with no backend at all, keeping everything on the phone (AsyncStorage) |
| **AI** | **Google Gemini** (`gemini-3.6-flash`, Interactions API, JSON schema output) in Supabase Edge Functions: the food photo check (vision) and reading free-form SMS (text), with fallback models |
| **Code quality** | TypeScript, ESLint, Prettier |

## Project structure

```
src/
  app/          screens: donor/, rider/, food/, auth/, sms.tsx, spots …
  components/   map, SMS walkthrough, notices, forms
  data/         demo (on the phone) and online (Supabase) versions of the data
  i18n/         English and Urdu text
  auth/, lib/   login and the Supabase client
supabase/
  setup.sql, fix-*.sql   the database (run in order, see supabase/README.md)
  functions/sms-in       answers incoming SMS
  functions/sms-send     texts the address and code once a donor accepts
scripts/sms-webhook.ps1  connects the gateway phone to sms-in
```

## Running with the real backend (optional)

Demo mode is all you need to explore the app. To run it with real accounts and shared data
across phones:

1. Create a free project at [supabase.com](https://supabase.com).
2. Set up the database by following [`supabase/README.md`](supabase/README.md).
3. Copy `.env.example` to `.env.local` and fill in your project URL and publishable key.
4. Optional: Google login ([`supabase/GOOGLE_LOGIN_SETUP.md`](supabase/GOOGLE_LOGIN_SETUP.md)).
5. Optional: real SMS ([`supabase/SMS_GATEWAY_SETUP.md`](supabase/SMS_GATEWAY_SETUP.md)).
6. Start the app again with `npx expo start --tunnel`.

## Credits

- **AI:** [Google Gemini](https://ai.google.dev) (free tier) reads food photos and free-form SMS.
- **Maps and places:** [LocationIQ](https://locationiq.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright)
  (map data © OpenStreetMap contributors), Photon; `react-native-maps` in the app.
- **SMS:** the open-source [SMS Gateway for Android](https://sms-gate.app) app on an ordinary phone.
- **Backend:** [Supabase](https://supabase.com) (PostgreSQL, Auth, Storage, Edge Functions).
- **App:** [Expo](https://expo.dev) and React Native, Expo push notifications with Firebase Cloud
  Messaging, Ionicons, and the Manrope and Grand Hotel fonts from Google Fonts.
- **Built by:** Umme Aiman.
