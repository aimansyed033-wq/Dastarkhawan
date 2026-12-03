import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// The "how it works" swipe screens show once, the first time the app opens on a phone.
const KEY = 'dastarkhawan.onboarded';

/** undefined while reading, then true/false. */
export function useOnboarded() {
  const [seen, setSeen] = useState<boolean>();
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setSeen(v === '1'))
      .catch(() => setSeen(true)); // can't read storage: don't block the app on the intro
  }, []);
  return seen;
}

export function markOnboarded() {
  return AsyncStorage.setItem(KEY, '1').catch(() => {});
}
