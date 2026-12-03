import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// The receiver's bell: "tell me when food is shared near me". Kept on this phone.
// When food appears nearby, the bell jingles (like Instagram's heart) and an alert shows.

const KEY = 'dastarkhawan.nearAlerts'; // "on" | "off"
/** How close counts as "near" for the bell. */
export const NEAR_KM = 5;

let on = false;
const listeners = new Set<(on: boolean) => void>();
const ringers = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((v) => {
    on = v === 'on';
    listeners.forEach((l) => l(on));
  })
  .catch(() => {});

export function setNearAlerts(next: boolean) {
  on = next;
  listeners.forEach((l) => l(on));
  AsyncStorage.setItem(KEY, next ? 'on' : 'off').catch(() => {});
}

/** Is the bell on? Follows changes from anywhere in the app. */
export function useNearAlerts() {
  return useSyncExternalStore(
    (changed) => {
      const listener = () => changed();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => on,
  );
}

/** Makes every bell on screen jingle. */
export function ringNearBell() {
  ringers.forEach((r) => r());
}

export function onNearBellRing(ring: () => void) {
  ringers.add(ring);
  return () => {
    ringers.delete(ring);
  };
}
