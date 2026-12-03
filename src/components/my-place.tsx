import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { PlacesSheet } from '@/components/places-sheet';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';
import { chooseSavedPlace, useChosenPlaceId } from '@/lib/places';

// The top of every home screen, like Foodpanda: where you are ("Ichhra, Lahore"), instead of the
// app's name. The pin = load where the phone is right now. "Your location ▾" (or the address) =
// the list of saved addresses to pick from or add to (Home, Hostel, …).

type Place = { status: 'loading' | 'found' | 'off'; label?: string };

let place: Place = { status: 'loading' };
let foundAt = 0;
let busy = false;
const listeners = new Set<() => void>();
const set = (next: Place) => {
  place = next;
  listeners.forEach((l) => l());
};

/** Looks up the street / area / city of the phone's position (again if `force`). */
async function findPlace(force = false) {
  if (busy || (!force && place.status === 'found' && Date.now() - foundAt < 10 * 60 * 1000)) return;
  busy = true;
  if (force || place.status !== 'found') set({ status: 'loading', label: place.label });
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') throw new Error('denied');
    const pos =
      (!force && (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 }))) ||
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    let label = '';
    try {
      const [p] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const area = p?.district ?? p?.subregion ?? '';
      const street = p?.street ?? p?.name ?? '';
      const city = p?.city ?? '';
      label = [street && street !== area ? street : null, area, city !== area ? city : null].filter(Boolean).join(', ');
    } catch {
      // No address for this spot (or the browser can't look one up): just say "current location".
    }
    foundAt = Date.now();
    set({ status: 'found', label: label || undefined });
  } catch {
    set({ status: 'off' });
  } finally {
    busy = false;
  }
}

function usePlace() {
  const value = useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      return () => {
        listeners.delete(changed);
      };
    },
    () => place,
  );
  useEffect(() => {
    findPlace();
  }, []);
  return value;
}

/** "Your location ▾ / Ichhra, Lahore" with a pin, for the top of a home screen. */
export function MyPlace({ compact = false }: { compact?: boolean }) {
  const { t, text, row } = useLanguage();
  const { user } = useAuth();
  const here = usePlace();
  const chosenId = useChosenPlaceId();
  const saved = chosenId ? user?.extras?.places?.find((p) => p.id === chosenId) : undefined;
  const [sheet, setSheet] = useState(false);

  const gpsLine =
    here.status === 'loading' && !here.label
      ? t('placeFinding')
      : here.status === 'off'
        ? t('placeOff')
        : (here.label ?? t('placeHere'));
  const line = saved ? saved.address : gpsLine;

  return (
    <View style={[styles.wrap, row]}>
      {/* Pin: back to where the phone is right now */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('placesCurrent')}
        hitSlop={6}
        onPress={() => {
          tapFeel();
          chooseSavedPlace(null);
          findPlace(true);
        }}
        style={({ pressed }) => [styles.pin, compact && styles.pinCompact, pressed && { opacity: 0.7 }]}>
        {here.status === 'loading' && !saved ? (
          <ActivityIndicator size="small" color={Colors.onDark} />
        ) : (
          <Ionicons
            name={saved ? 'bookmark' : here.status === 'off' ? 'location-outline' : 'location'}
            size={compact ? 14 : 18}
            color={Colors.onDark}
          />
        )}
      </Pressable>
      {/* Words: open the saved addresses */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('placesTitle')}: ${line}`}
        onPress={() => {
          tapFeel();
          setSheet(true);
        }}
        style={({ pressed }) => [styles.words, pressed && { opacity: 0.7 }]}>
        {compact ? null : (
          <View style={[styles.labelRow, row]}>
            <Text style={[styles.label, text]} numberOfLines={1}>
              {saved ? saved.label : t('placeLabel')}
            </Text>
            <Ionicons name="chevron-down" size={12} color={Colors.muted} />
          </View>
        )}
        <View style={[styles.labelRow, row]}>
          <Text style={[compact ? styles.lineCompact : styles.line, text, styles.shrink]} numberOfLines={1}>
            {compact && saved ? `${saved.label} · ${line}` : line}
          </Text>
          {compact ? <Ionicons name="chevron-down" size={12} color={Colors.muted} /> : null}
        </View>
      </Pressable>
      <PlacesSheet visible={sheet} gpsLine={gpsLine} onUseGps={() => findPlace(true)} onClose={() => setSheet(false)} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { flex: 1, alignItems: 'center', gap: 10, minWidth: 0 },
    pin: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pinCompact: { width: 26, height: 26, borderRadius: 13 },
    words: { flex: 1, minWidth: 0, gap: 1 },
    labelRow: { alignItems: 'center', gap: 3 },
    label: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    line: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    lineCompact: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    shrink: { flexShrink: 1 },
  }),
);
