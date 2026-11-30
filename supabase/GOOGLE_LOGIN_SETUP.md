# Google login setup (one time)

The app signs everyone in with Google through Supabase. Three places need settings.

## 1. Google Cloud console — https://console.cloud.google.com

1. Top bar → project picker → **New project** → name `Dastarkhawan` → Create, then select it.
2. Menu → **APIs & Services → OAuth consent screen** (also shown as **Google Auth Platform**).
   - App name `Dastarkhawan`, support email = your Gmail, audience **External**, contact email = your Gmail → Create.
   - **Audience**: while the app is in *Testing*, only Gmail accounts listed under **Test users** can sign in.
     Add the Gmail of every phone you test with, or press **Publish app** (name, email and profile need no Google review).
3. **Clients → Create client** → type **Web application** → name `Supabase`.
   - **Authorized redirect URIs** → add exactly:
     `https://qaxpdpgqiigzvpvfxxeo.supabase.co/auth/v1/callback`
   - Create → copy the **Client ID** and **Client secret**.

## 2. Supabase dashboard — project Dastarkhawan

1. **Authentication → Sign In / Providers → Google** → turn it on, paste the Client ID and Client secret → Save.
2. **Authentication → URL Configuration → Redirect URLs** → add these three:
   - `exp://**` (Expo Go, any address)
   - `dastarkhawan://**` (the app once it is built)
   - `http://localhost:8081/**` (testing in the browser)

## 3. Keep secret

The **Client secret** goes only into Supabase. Never put it in the app or send it in chat.
