import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors, Fonts, Radius, themed } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

// One request on the donor's board, drawn as food wrapped in cloth: a plain box with a cloth
// band around it and a knot on top, like a bundle that is ready to go (user's design, 2026-12-01).
// Only the app's own green is used for the cloth (user's rule).
// It slides in from the left when it appears, so moving to the next column looks like a hand-off.

export function Bundle({
  title,
  sub,
  badge,
  fade = 1,
  waiting = false,
  onPress,
}: {
  title: string;
  sub: string;
  /** A tiny label in the corner, e.g. "SMS". */
  badge?: string;
  /** 1 = clear; lower for the older ones at the bottom of a column. */
  fade?: number;
  /** Posted food nobody has asked for yet: drawn with a dashed edge. */
  waiting?: boolean;
  onPress?: () => void;
}) {
  const { text } = useLanguage();
  const x = useSharedValue(-40);
  const show = useSharedValue(0);
  useEffect(() => {
    x.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.back(1.4)) });
    show.value = withTiming(1, { duration: 260 });
  }, [x, show]);
  const slide = useAnimatedStyle(() => ({ opacity: show.value * fade, transform: [{ translateX: x.value }] }));

  return (
    <Animated.View style={[styles.outer, slide]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${sub}`}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.8 }]}>
        {/* The knot on top: two cloth ears and the tie in the middle */}
        <View style={styles.knot}>
          <View style={[styles.ear, styles.earLeft]} />
          <View style={[styles.ear, styles.earRight]} />
          <View style={styles.tie} />
        </View>
        <View style={[styles.box, waiting && styles.boxWaiting]}>
          {/* The cloth band going round the box */}
          <View style={styles.band} />
          <Text style={[styles.title, text]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.sub, text]} numberOfLines={1}>
            {sub}
          </Text>
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Every bundle is the same size, whatever its words (long names end with …).
    outer: { alignSelf: 'flex-start', width: 140, maxWidth: '100%' },
    wrap: { paddingTop: 9 },
    knot: { position: 'absolute', top: 0, alignSelf: 'center', width: 30, height: 14, zIndex: 2 },
    ear: {
      position: 'absolute',
      top: 0,
      width: 13,
      height: 10,
      borderRadius: 5,
      backgroundColor: Colors.primary,
    },
    earLeft: { left: 0, transform: [{ rotate: '-28deg' }] },
    earRight: { right: 0, transform: [{ rotate: '28deg' }] },
    tie: {
      position: 'absolute',
      left: 10,
      top: 5,
      width: 10,
      height: 9,
      borderRadius: 3,
      backgroundColor: Colors.primaryDark,
    },
    box: {
      borderWidth: 2.5,
      borderColor: Colors.ink,
      borderRadius: Radius.sm - 4,
      paddingHorizontal: 9,
      paddingTop: 6,
      paddingBottom: 4,
      gap: 1,
      overflow: 'hidden',
    },
    band: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: '50%',
      marginLeft: -4,
      width: 8,
      backgroundColor: Colors.primary,
      opacity: 0.18,
    },
    boxWaiting: { borderStyle: 'dashed' },
    title: { fontFamily: Fonts.extrabold, fontSize: 11, color: Colors.ink },
    sub: { fontFamily: Fonts.semibold, fontSize: 10, color: Colors.muted },
    badge: {
      position: 'absolute',
      right: 3,
      top: 2,
      fontFamily: Fonts.extrabold,
      fontSize: 8,
      color: Colors.onDark,
      backgroundColor: Colors.primary,
      borderRadius: 4,
      paddingHorizontal: 3,
      overflow: 'hidden',
    },
  }),
);
