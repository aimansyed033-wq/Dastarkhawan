import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { useAuth } from '@/auth/auth';
import { useChosenPlaceId } from '@/lib/places';

import { FALLBACK_LOCATION, type LatLng } from './food';

/**
 * Where the user is, for "food near me", distances and maps: the saved address they picked as
 * "Your location" (like Foodpanda), otherwise the phone's GPS. Falls back to Lahore if permission
 * is refused or GPS fails. `live` = always the real GPS (riders on the move, live tracking).
 */
export function useMyLocation({ live = false }: { live?: boolean } = {}) {
  const { user } = useAuth();
  const chosenId = useChosenPlaceId();
  const [coords, setCoords] = useState<LatLng>(FALLBACK_LOCATION);
  const [status, setStatus] = useState<'loading' | 'live' | 'fallback'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status: perm } = await Location.requestForegroundPermissionsAsync();
        if (perm !== 'granted') throw new Error('denied');
        const pos =
          (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 })) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (!cancelled) {
          setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          setStatus('live');
        }
      } catch {
        if (!cancelled) setStatus('fallback');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saved = live || !chosenId ? undefined : user?.extras?.places?.find((p) => p.id === chosenId);
  if (saved?.lat !== undefined && saved.lng !== undefined) {
    return { coords: { latitude: saved.lat, longitude: saved.lng }, status: 'live' as const };
  }
  return { coords, status };
}

/**
 * Asks for location once and turns the GPS position into an address ("Use my current location").
 * area = the neighbourhood everyone may see; address = the fuller line for accepted people.
 * Returns null if permission is refused or nothing is found.
 */
export async function currentAddress(): Promise<{ address: string; area: string; coords: LatLng } | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    const [place] = await Location.reverseGeocodeAsync(coords);
    if (!place) return null;
    const area = place.district ?? place.subregion ?? place.city ?? '';
    const street = [place.name, place.street].filter((v, i, all) => v && all.indexOf(v) === i).join(', ');
    const address = [street, area, place.city !== area ? place.city : null].filter(Boolean).join(', ');
    return { address: address || area, area: area || address, coords };
  } catch {
    return null;
  }
}

/** The public part of a typed address: the last part after a comma ("House 12, Street 3, Ichhra" → "Ichhra"). */
export function areaFromAddress(address: string): string {
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[parts.length - 1] ?? '';
}
