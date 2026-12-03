import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';

// Small moving pieces shared by several screens (inspired by the cookie-shop site the
// user liked, 2026-11-30): numbers that count up, plates that fill, a step bar.

/** A number that counts up from 0 (or from its last value) to `value`. */
export function CountUp({ value, style, ms = 700 }: { value: number; style?: StyleProp<TextStyle>; ms?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now();
    const begin = from.current;
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      const eased = 1 - (1 - t) ** 3; // fast at first, gentle at the end
      setShown(Math.round(begin + (value - begin) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return <Text style={style}>{shown}</Text>;
}

/** A number that pops (grows and settles) whenever it changes. */
export function PopNumber({ value, style }: { value: number | string; style?: StyleProp<TextStyle> }) {
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.value = withSequence(withTiming(1.35, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 220 }));
  }, [value, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.Text style={[style, pop]}>{value}</Animated.Text>;
}

/** One plate per serving: filled plates for what is chosen, empty ones for the rest. */
export function Plates({ chosen, max }: { chosen: number; max: number }) {
  return (
    <View style={styles.plates}>
      {Array.from({ length: max }, (_, i) => (
        <Plate key={i} filled={i < chosen} />
      ))}
    </View>
  );
}

function Plate({ filled }: { filled: boolean }) {
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (filled) scale.value = withSequence(withTiming(1.3, { duration: 110 }), withSpring(1, { damping: 7 }));
  }, [filled, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.plate, filled && styles.plateOn, pop]}>
      <Ionicons name="restaurant" size={13} color={filled ? Colors.onDark : Colors.line} />
    </Animated.View>
  );
}

/** "Step 2 of 3" with a bar for each step; the current one fills in smoothly. */
export function StepBar({ step, labels, caption }: { step: number; labels: string[]; caption: string }) {
  return (
    <View style={styles.stepWrap}>
      <Text style={styles.stepCaption}>{caption}</Text>
      <View style={styles.stepRow}>
        {labels.map((label, i) => (
          <View key={label} style={styles.stepCol}>
            <StepFill done={i <= step} />
            <Text style={[styles.stepLabel, i === step && styles.stepLabelOn]} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function StepFill({ done }: { done: boolean }) {
  const fill = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    fill.value = withTiming(done ? 1 : 0, { duration: 350 });
  }, [done, fill]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={styles.stepTrack}>
      <Animated.View style={[styles.stepBar, bar]} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    plates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    plate: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plateOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
    stepWrap: { gap: 6 },
    stepCaption: { fontFamily: Fonts.bold, fontSize: 11, letterSpacing: 0.6, color: Colors.muted },
    stepRow: { flexDirection: 'row', gap: 6 },
    stepCol: { flex: 1, gap: 4 },
    stepTrack: { height: 5, borderRadius: Radius.pill, backgroundColor: Colors.line, overflow: 'hidden' },
    stepBar: { height: 5, borderRadius: Radius.pill, backgroundColor: Colors.primary },
    stepLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    stepLabelOn: { fontFamily: Fonts.extrabold, color: Colors.ink, fontSize: Type.body },
  }),
);
