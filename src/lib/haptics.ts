import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Small phone vibrations that make taps feel real. They never throw: a phone without
// vibration (or the browser preview) simply feels nothing.
const on = Platform.OS !== 'web';

/** A light tap: "+" on servings, choosing a card. */
export function tapFeel() {
  if (on) Haptics.selectionAsync().catch(() => {});
}

/** Something happened: a request was sent, food handed over. */
export function successFeel() {
  if (on) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
