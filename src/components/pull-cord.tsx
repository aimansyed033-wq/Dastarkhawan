import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Colors, themed } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { successFeel, tapFeel } from '@/lib/haptics';
import { useTheme } from '@/theme/theme';

// The old-fashioned light switch: a cord hanging down with a little bell at the end. Pull the
// bell down and let go, and the app switches between light and dark (user's idea, 2026-12-01).
// The cord is elastic: it stretches while pulled, and when let go it snaps back and wobbles
// with a bend along it before it hangs straight again. It also sways gently all the time.
// No sound (user's choice). A tap also works. The bell holds on to the finger, so pulling it
// never scrolls or refreshes the page behind it.

const PULL = 18; // how far to pull before it switches
const MAX = 40;
const BELL = 26;
const W = 40; // width of the cord's box (the cord runs down its middle)

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function PullCord({ length = 30 }: { length?: number }) {
  const { t } = useLanguage();
  const { scheme, setAppearance } = useTheme();
  const drag = useSharedValue(0);
  const swing = useSharedValue(0);
  const sway = useSharedValue(-2.5);
  /** How far the middle of the cord bows sideways (the elastic bend). */
  const bend = useSharedValue(0);
  // Latest scheme for the gesture (the responder is made once).
  const current = useRef(scheme);
  useEffect(() => {
    current.current = scheme;
  }, [scheme]);

  // A slow, gentle sway all the time, like a cord in a light breeze.
  useEffect(() => {
    sway.value = withRepeat(withTiming(2.5, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [sway]);

  /** Let go of an elastic: it bows one way, then the other, smaller each time, then rests. */
  const wobble = (strength: number) => {
    bend.value = withSequence(
      withTiming(strength, { duration: 90 }),
      withTiming(-strength * 0.75, { duration: 130 }),
      withTiming(strength * 0.5, { duration: 130 }),
      withTiming(-strength * 0.3, { duration: 140 }),
      withTiming(strength * 0.15, { duration: 140 }),
      withSpring(0, { damping: 8 }),
    );
  };

  const toggle = () => {
    successFeel();
    // The whole cord swings to and fro a few times, then settles.
    swing.value = withSequence(
      withTiming(14, { duration: 90 }),
      withTiming(-11, { duration: 120 }),
      withTiming(7, { duration: 120 }),
      withTiming(-4, { duration: 130 }),
      withSpring(0, { damping: 6 }),
    );
    // Switch once the swing has started, so it is seen before the screen redraws.
    setTimeout(() => setAppearance(current.current === 'dark' ? 'light' : 'dark'), 180);
  };

  // Made once (the handlers read the latest theme through `current`). The handlers only run
  // on touches, never while drawing, so reading the shared values there is safe.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      // Take the touch before the scrolling page can (so pull-to-refresh doesn't start)...
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // ...and keep it until the finger lifts.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => tapFeel(),
      onPanResponderMove: (_, g) => {
        drag.value = Math.max(0, Math.min(MAX, g.dy));
        // Pulling to the side tilts the cord that way and bows it a little.
        swing.value = Math.max(-12, Math.min(12, g.dx / 3));
        bend.value = Math.max(-10, Math.min(10, -g.dx / 4));
      },
      onPanResponderRelease: (_, g) => {
        const pulled = g.dy >= PULL;
        const tapped = Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6;
        drag.value = withSpring(0, { damping: 7, stiffness: 180 });
        // The harder the pull, the bigger the elastic wobble.
        wobble(6 + Math.min(MAX, Math.max(0, g.dy)) / 3);
        if (pulled || tapped) toggle();
        else swing.value = withSpring(0, { damping: 5 });
      },
      onPanResponderTerminate: () => {
        drag.value = withSpring(0);
        swing.value = withSpring(0);
        bend.value = withSpring(0);
      },
    }),
  );

  // The cord and bell turn together around the top, like a pendulum.
  const pendulum = useAnimatedStyle(() => ({
    transform: [{ rotate: `${swing.value + sway.value}deg` }],
  }));
  // The cord itself: a curve from the top to the bell, bowed sideways by `bend`.
  const cordProps = useAnimatedProps(() => {
    const h = length + drag.value;
    const mid = W / 2 + bend.value;
    return { d: `M ${W / 2} 0 Q ${mid} ${h / 2} ${W / 2} ${h}` };
  });
  const bell = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));

  return (
    <View style={[styles.wrap, { height: length + BELL + 8 }]}>
      <Animated.View style={[styles.pendulum, { height: length + BELL + 8 }, pendulum]}>
        <Svg width={W} height={length + MAX + 4} style={styles.cordSvg}>
          <AnimatedPath
            animatedProps={cordProps}
            stroke={Colors.ink}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        {/* The bell is the handle: a wide touch area around it makes it easy to catch. */}
        <Animated.View
          style={[styles.handle, { top: length - 8 }, bell]}
          accessible
          accessibilityRole="switch"
          accessibilityState={{ checked: scheme === 'dark' }}
          accessibilityLabel={t('darkMode')}
          hitSlop={{ top: 14, bottom: 20, left: 14, right: 14 }}
          {...responder.panHandlers}>
          <View style={styles.bell}>
            <Ionicons name={scheme === 'dark' ? 'sunny' : 'moon'} size={13} color={Colors.onDark} />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // The bell may be pulled below the cord's box (overflow stays visible).
    wrap: { width: W, alignItems: 'center', overflow: 'visible', zIndex: 5 },
    pendulum: { width: W, alignItems: 'center', transformOrigin: 'top' },
    cordSvg: { position: 'absolute', top: 0, left: 0, overflow: 'visible' },
    handle: { position: 'absolute', width: W, height: BELL + 12, alignItems: 'center', paddingTop: 6 },
    // A bell shape: rounded on top, wider at the mouth.
    bell: {
      width: BELL,
      height: BELL - 2,
      borderTopLeftRadius: 13,
      borderTopRightRadius: 13,
      borderBottomLeftRadius: 6,
      borderBottomRightRadius: 6,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
