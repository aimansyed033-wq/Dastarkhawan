import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { askNotifyPermission, notifyPref } from '@/lib/notify';
import { supabase } from '@/lib/supabase';

// Push notifications: alerts that arrive even when the app is closed. Each phone saves its
// Expo push token for whoever is signed in; the "push-notify" Edge Function sends the alerts.
// They need the installed app (APK): Expo Go on Android has no push since SDK 53.
// Android also needs Firebase (google-services.json), see supabase/PUSH_SETUP.md.

const pushPossible =
  Platform.OS !== 'web' &&
  !(Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient);

let saved: string | undefined;

/** Saves this phone's push token for the signed-in user. Quietly does nothing when not possible. */
export async function registerPush(role: string | undefined) {
  if (!pushPossible || !supabase) return;
  try {
    if (!(await notifyPref()) || !(await askNotifyPermission())) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const key = `${token}|${role ?? ''}`;
    if (saved === key) return;
    const { error } = await supabase.rpc('save_push_token', { new_token: token, new_role: role ?? null });
    if (!error) saved = key;
  } catch {
    // No Firebase set up yet, no internet, or the table isn't there (fix-012 not run): skip.
  }
}

/** On logout: this phone should stop getting the old account's alerts. */
export async function forgetPush() {
  if (!pushPossible || !supabase || !saved) return;
  const token = saved.split('|')[0];
  saved = undefined;
  await supabase.rpc('forget_push_token', { old_token: token }).then(
    () => {},
    () => {},
  );
}
