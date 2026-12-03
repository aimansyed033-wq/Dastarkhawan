import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { addToInbox } from './inbox';

// Alerts on this phone (local notifications). They work in Expo Go; alerts pushed from a server
// while the app is closed need our own build (Expo Go on Android has no push since SDK 53).

const PREF_KEY = 'dastarkhawan.notify'; // "on" | "off"

/** Phones only; the web preview has no alerts. */
export const notifySupported = Platform.OS !== 'web';

if (notifySupported) {
  // Show the alert even while the app is open on screen.
  Notifications.setNotificationHandler({
    // A push from the server while the app is open is skipped: the watcher on this screen
    // already shows the same news, so it would come twice.
    handleNotification: async (n) => ({
      shouldShowBanner: !(n.request.trigger && 'type' in n.request.trigger && n.request.trigger.type === 'push'),
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** The person's choice in Settings (on unless they turned it off). */
export async function notifyPref(): Promise<boolean> {
  return (await AsyncStorage.getItem(PREF_KEY).catch(() => null)) !== 'off';
}

export async function setNotifyPref(on: boolean) {
  await AsyncStorage.setItem(PREF_KEY, on ? 'on' : 'off').catch(() => {});
}

/** Has the phone allowed alerts? */
export async function notifyAllowed(): Promise<boolean> {
  if (!notifySupported) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks the phone for permission (Android 13+ shows a pop-up). Resolves true when allowed. */
export async function askNotifyPermission(): Promise<boolean> {
  if (!notifySupported) return false;
  if (Platform.OS === 'android') {
    // Android needs a channel before it can show anything.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Dastarkhawan',
      importance: AndroidImportance.HIGH,
    });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Saves it to the inbox and shows an alert now, if the person wants alerts and the phone allows them. */
export async function notify(title: string, body: string) {
  // Kept for the Notifications page whether or not the phone shows it.
  addToInbox(title, body);
  if (!notifySupported) return;
  if (!(await notifyPref()) || !(await notifyAllowed())) return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
}
