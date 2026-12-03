# Push notifications (alerts when the app is closed)

The app already shows alerts while it is open. Push notifications also reach the phone when
the app is closed. They work only in the installed app (APK), not in Expo Go.

How it works: each phone saves its push token in `push_tokens`. A database trigger calls the
`push-notify` Edge Function on every change, and it alerts the right people through Expo.

## 1. Database

Run `supabase/fix-012-rides-for-all.sql` once in **SQL Editor**.

## 2. The Edge Function

**Edge Functions → Deploy a new function → Via editor**: name it **`push-notify`**, paste all of
`supabase/functions/push-notify/index.ts`, and press **Deploy**. Then open it, go to
**Settings**, turn **off "Enforce JWT verification"**, and save.
The function and the database share a secret by themselves; there is nothing to copy.

## 3. Firebase (Android needs it for push)

1. Go to **console.firebase.google.com**, click **Add project**, name it `Dastarkhawan`, and
   create it. Analytics is not needed.
2. **Add app → Android**. Package name: `com.dastarkhawan.app`, then **Register app**.
   **Download `google-services.json`** and put it in the `dastarkhawan` folder, next to
   `app.json`.
3. **Project settings → Service accounts → Generate new private key**. A JSON file downloads.
   Keep it private: never put it in the app folder or on GitHub.
4. Upload that key to Expo: on **expo.dev**, open the **dastarkhawan** project, then
   **Project settings → Credentials → Android → com.dastarkhawan.app → FCM V1 service account key**
   → **Add a service account key**, and upload the file.

## 4. Build a new APK

Once `google-services.json` is in the folder, `app.json` needs
`"googleServicesFile": "./google-services.json"` under `android`. Claude adds this. Then build
again:

```powershell
$env:EAS_NO_VCS = '1'; npx eas-cli@latest build -p android --profile preview
```

Install the new APK, sign in, and allow notifications.

## Who gets what

| Event | Alert goes to |
|---|---|
| Someone asks for food | the donor |
| Donor accepts or declines | the family |
| A delivery is ready for riders | every phone signed in as a rider |
| A rider offers a fare | the family |
| A rider takes it, collects it, arrives | the family (and the donor when it is taken). SMS families get an SMS instead. |
| Food handed over | the donor |
| Food sent to a Food hub | that hub |
