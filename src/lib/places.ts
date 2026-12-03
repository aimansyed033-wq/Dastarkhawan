import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Which place the app works from right now, like Foodpanda's address picker: the phone's own
// position (GPS), or one of the account's saved addresses (Home in Multan, the hostel in Lahore…).
// The list lives on the account (extras.places); which one is picked is kept on this phone,
// because that's about where this phone is.

export type PlaceKind = 'home' | 'hostel' | 'work' | 'other';
export type SavedPlace = {
  id: string;
  kind: PlaceKind;
  /** "Home", "Hostel", or the name they typed ("Friend's hostel"). */
  label: string;
  address: string;
  /** Where it is on the map, when it could be found. */
  lat?: number;
  lng?: number;
};

const KEY = 'dastarkhawan.place.chosen';
/** null = use GPS. */
let chosen: string | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((v) => {
      if (v && v !== chosen) {
        chosen = v;
        listeners.forEach((l) => l());
      }
    })
    .catch(() => {});
}

export function chooseSavedPlace(id: string | null) {
  chosen = id;
  listeners.forEach((l) => l());
  if (id) AsyncStorage.setItem(KEY, id).catch(() => {});
  else AsyncStorage.removeItem(KEY).catch(() => {});
}

/** The id of the saved place in use, or null for the phone's GPS position. */
export function useChosenPlaceId() {
  return useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      load();
      return () => {
        listeners.delete(changed);
      };
    },
    () => chosen,
  );
}
