import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Colors, Fonts, themed, Type } from '@/constants/brand';

// A food pin that beats like a heart: a soft ring keeps spreading out from it. The sooner the
// food expires, the faster it beats, so food that is about to go catches the eye first.

/** How long one beat takes, by minutes left. */
function beatMs(minutesLeft?: number) {
  if (minutesLeft == null) return 1800;
  if (minutesLeft <= 30) return 650; // hurry
  if (minutesLeft <= 90) return 1100;
  return 1800; // plenty of time: a slow, calm beat
}

export function PulsePin({
  label,
  highlight,
  minutesLeft,
}: {
  label: string;
  highlight?: boolean;
  minutesLeft?: number;
}) {
  const ms = beatMs(minutesLeft);
  const ring = useSharedValue(0);
  const beat = useSharedValue(1);

  useEffect(() => {
    ring.value = 0;
    ring.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.out(Easing.quad) }), -1, false);
    beat.value = withRepeat(
      withSequence(
        withTiming(1.12, { duration: ms * 0.15 }),
        withTiming(1, { duration: ms * 0.2 }),
        withTiming(1, { duration: ms * 0.65 }),
      ),
      -1,
      false,
    );
  }, [ms, ring, beat]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - ring.value),
    transform: [{ scaleX: 1 + ring.value * 0.9 }, { scaleY: 1 + ring.value * 1.6 }],
  }));
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.ring, minutesLeft != null && minutesLeft <= 30 && styles.ringHurry, ringStyle]} />
      <Animated.View style={[styles.pin, highlight && styles.pinHighlight, pinStyle]}>
        <Ionicons name="restaurant" size={12} color={highlight ? Colors.ink : Colors.primarySoft} />
        <Text style={[styles.pinText, highlight && { color: Colors.ink }]}>{label}</Text>
      </Animated.View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center', padding: 10 },
    ring: {
      position: 'absolute',
      width: 44,
      height: 22,
      borderRadius: 999,
      backgroundColor: Colors.primary,
    },
    ringHurry: { backgroundColor: '#3FBF6F' },
    pin: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 5,
      paddingHorizontal: 9,
      borderRadius: 999,
      backgroundColor: Colors.primary,
    },
    pinHighlight: { backgroundColor: Colors.primarySoft, borderWidth: 2, borderColor: Colors.ink },
    pinText: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.onDark },
  }),
);
