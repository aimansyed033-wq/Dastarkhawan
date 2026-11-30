import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View, Pressable } from 'react-native';

import { Colors, Fonts, themed, Type } from '@/constants/brand';
import type { LatLng } from '@/data/food';

import type { FoodMapProps } from './food-map';

// A simple drawn map: the same pins placed by their real distance from the user.
// Used on the web (react-native-maps has no web version) and in the Android APK, where
// Google Maps would need a paid Google Cloud key.
export function StandInMap({ center, spanKm, pins = [], onPinPress, radiusKm, route, rider, style }: FoodMapProps) {
  const kmLat = 110.574;
  const kmLng = 111.32 * Math.cos((center.latitude * Math.PI) / 180);
  const place = (p: LatLng) => ({
    left: `${50 + (((p.longitude - center.longitude) * kmLng) / spanKm) * 100}%` as const,
    top: `${50 - (((p.latitude - center.latitude) * kmLat) / spanKm) * 100}%` as const,
  });
  const radiusPct = radiusKm ? (radiusKm / spanKm) * 100 : 0;

  return (
    <View style={[StyleSheet.absoluteFill, styles.bg, style]}>
      <View style={[styles.road, { top: '38%', height: 14 }]} />
      <View style={[styles.road, { top: '70%', height: 10 }]} />
      <View style={[styles.roadV, { left: '45%', width: 12 }]} />
      <View style={[styles.roadV, { left: '78%', width: 8 }]} />
      {radiusKm ? (
        <View
          style={[
            styles.radius,
            {
              width: `${radiusPct * 2}%`,
              aspectRatio: 1,
              left: `${50 - radiusPct}%`,
              top: '50%',
              transform: [{ translateY: '-50%' }],
            },
          ]}
        />
      ) : null}
      {route?.map((p, i) => (
        <View key={i} style={[styles.dot, place(p)]} />
      ))}
      <View style={[styles.me, place(center)]} />
      {pins.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() => onPinPress?.(p.id)}
          style={[styles.pin, p.highlight && styles.pinHighlight, place(p.coord)]}>
          <Ionicons name="restaurant" size={12} color={p.highlight ? Colors.ink : Colors.primarySoft} />
          <Text style={[styles.pinText, p.highlight && { color: Colors.ink }]}>{p.label}</Text>
        </Pressable>
      ))}
      {rider ? (
        <View style={[styles.rider, place(rider)]}>
          <Ionicons name="bicycle" size={18} color={Colors.onDark} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bg: { backgroundColor: '#E8E1D0', overflow: 'hidden' },
    road: { position: 'absolute', left: 0, right: 0, backgroundColor: '#FBF8F1' },
    roadV: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#FBF8F1' },
    radius: {
      position: 'absolute',
      borderRadius: 9999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(47,93,70,0.45)',
      backgroundColor: 'rgba(47,93,70,0.07)',
    },
    dot: {
      position: 'absolute',
      width: 6,
      height: 6,
      marginLeft: -3,
      marginTop: -3,
      borderRadius: 3,
      backgroundColor: Colors.primary,
    },
    me: {
      position: 'absolute',
      width: 20,
      height: 20,
      marginLeft: -10,
      marginTop: -10,
      borderRadius: 10,
      backgroundColor: '#2563EB',
      borderWidth: 3,
      borderColor: '#FFFFFF',
    },
    pin: {
      position: 'absolute',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 5,
      paddingHorizontal: 9,
      borderRadius: 999,
      backgroundColor: Colors.primary,
      transform: [{ translateX: '-50%' }, { translateY: '-100%' }],
    },
    pinHighlight: { backgroundColor: Colors.primarySoft, borderWidth: 2, borderColor: Colors.ink },
    pinText: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.onDark },
    rider: {
      position: 'absolute',
      width: 36,
      height: 36,
      marginLeft: -18,
      marginTop: -18,
      borderRadius: 18,
      backgroundColor: Colors.primary,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
