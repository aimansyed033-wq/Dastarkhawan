import Ionicons from '@expo/vector-icons/Ionicons';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';

import { Colors, themed } from '@/constants/brand';
import type { LatLng } from '@/data/food';

import { StandInMap } from './food-map-standin';
import { PulsePin } from './pulse-pin';

export type MapPin = {
  id: string;
  coord: LatLng;
  label: string;
  highlight?: boolean;
  /** Minutes until the food expires: the pin beats faster as it gets close. */
  minutesLeft?: number;
};

export type FoodMapProps = {
  center: LatLng;
  /** How many km should fit across the map. */
  spanKm: number;
  pins?: MapPin[];
  onPinPress?: (id: string) => void;
  radiusKm?: number;
  route?: LatLng[];
  rider?: LatLng;
  style?: StyleProp<ViewStyle>;
};

function delta(spanKm: number, latitude: number) {
  const latDelta = spanKm / 110.574;
  return { latitudeDelta: latDelta, longitudeDelta: spanKm / (111.32 * Math.cos((latitude * Math.PI) / 180)) };
}

/**
 * Google Maps on Android needs our own Google Cloud key once the app is built as an APK
 * (Expo Go brings its own). Until we have one, the APK draws the stand-in map instead.
 */
const standIn = Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Real map (Google on Android, Apple on iPhone). The web build uses food-map.web.tsx. */
export function FoodMap(props: FoodMapProps) {
  if (standIn) return <StandInMap {...props} />;
  return <RealMap {...props} />;
}

function RealMap({ center, spanKm, pins = [], onPinPress, radiusKm, route, rider, style }: FoodMapProps) {
  return (
    <MapView
      style={[StyleSheet.absoluteFill, style]}
      region={{ ...center, ...delta(spanKm, center.latitude) }}
      toolbarEnabled={false}
      showsPointsOfInterests={false}>
      {radiusKm ? (
        <Circle
          center={center}
          radius={radiusKm * 1000}
          strokeColor="rgba(47,93,70,0.45)"
          fillColor="rgba(47,93,70,0.07)"
        />
      ) : null}
      {route && route.length > 1 ? <Polyline coordinates={route} strokeColor={Colors.ink} strokeWidth={4} /> : null}

      <Marker coordinate={center} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <View style={styles.me} />
      </Marker>

      {pins.map((p) => (
        // tracksViewChanges keeps redrawing the pin, so its heartbeat shows on the map.
        <Marker key={p.id} coordinate={p.coord} onPress={() => onPinPress?.(p.id)} tracksViewChanges>
          <PulsePin label={p.label} highlight={p.highlight} minutesLeft={p.minutesLeft} />
        </Marker>
      ))}

      {rider ? (
        <Marker coordinate={rider} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={styles.rider}>
            <Ionicons name="bicycle" size={18} color={Colors.onDark} />
          </View>
        </Marker>
      ) : null}
    </MapView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    me: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#2563EB',
      borderWidth: 3,
      borderColor: '#FFFFFF',
    },
    rider: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: Colors.primary,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
