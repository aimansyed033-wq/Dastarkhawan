import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Colors, Radius, themed } from '@/constants/brand';

// Grey shapes that gently pulse while data loads, in the place the real content will appear
// (like Foodpanda), so the app feels quick instead of showing an empty screen or a spinner.

export function Bone({
  width = '100%',
  height = 12,
  radius = 6,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
}) {
  const glow = useSharedValue(0.45);
  useEffect(() => {
    glow.value = withRepeat(withTiming(0.95, { duration: 750 }), -1, true);
  }, [glow]);
  const pulse = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View style={[styles.bone, { width, height, borderRadius: radius }, pulse]} />;
}

/** A card-shaped placeholder: a picture on the left and two lines of text. */
export function SkeletonCard() {
  return (
    <View style={styles.card}>
      <Bone width={54} height={54} radius={Radius.sm} />
      <View style={styles.lines}>
        <Bone width="70%" height={14} />
        <Bone width="45%" />
      </View>
    </View>
  );
}

/** A few placeholder cards in a column. */
export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bone: { backgroundColor: Colors.line },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    lines: { flex: 1, gap: 8 },
    list: { gap: 10 },
  }),
);
