import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Colors, themed } from '@/constants/brand';

// The rider side's loader, like inDrive's: a little car drives clockwise round a green ring,
// leaving a trail behind it. Only on the rider side (user's choice, 2026-12-02).

const SIZE = 150;
const R = 58; // radius of the ring
const LAP_MS = 1300;

/** The ring and the car (no background), for inside a screen while something loads. */
export function CarSpinner({ size = SIZE }: { size?: number }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withRepeat(withTiming(1, { duration: LAP_MS, easing: Easing.linear }), -1, false);
  }, [turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));

  const c = SIZE / 2;
  // A quarter-and-a-bit of the ring behind the car (from 10 o'clock round to 3 o'clock).
  const start = { x: c + R * Math.cos((-150 * Math.PI) / 180), y: c + R * Math.sin((-150 * Math.PI) / 180) };
  const end = { x: c + R, y: c };

  return (
    <View style={{ width: size, height: size }}>
      <View style={{ transform: [{ scale: size / SIZE }], width: SIZE, height: SIZE }}>
        {/* The faint full ring */}
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={c} cy={c} r={R} stroke={Colors.line} strokeWidth={3} fill="none" />
        </Svg>
        {/* The trail and the car turn together, clockwise */}
        <Animated.View style={[StyleSheet.absoluteFill, spin]}>
          <Svg width={SIZE} height={SIZE}>
            <Path
              d={`M ${start.x} ${start.y} A ${R} ${R} 0 0 1 ${end.x} ${end.y}`}
              stroke={TRAIL}
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
          {/* The car sits at the head of the trail (3 o'clock), pointing the way it drives (down) */}
          <View style={[styles.car, { left: end.x - CAR_W / 2, top: end.y - CAR_H / 2 }]}>
            <View style={styles.windscreen} />
            <View style={styles.roof} />
            <View style={styles.rearWindow} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * Full-screen version: covers the screen for a moment (e.g. right after a rider logs in),
 * then `onDone` is called after about two laps.
 */
export function CarLoader({ visible, onDone, ms = 2400 }: { visible: boolean; onDone: () => void; ms?: number }) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onDone, ms);
    return () => clearTimeout(timer);
  }, [visible, onDone, ms]);
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {}}>
      <View style={styles.full}>
        <CarSpinner />
      </View>
    </Modal>
  );
}

const TRAIL = '#9BD13B'; // a fresh green, like the reference
const CAR_W = 16;
const CAR_H = 26;

const styles = themed(() =>
  StyleSheet.create({
    full: { flex: 1, backgroundColor: Colors.bg, alignItems: 'center', justifyContent: 'center' },
    car: {
      position: 'absolute',
      width: CAR_W,
      height: CAR_H,
      borderRadius: 6,
      backgroundColor: '#5E6B85',
      alignItems: 'center',
      paddingVertical: 3,
      justifyContent: 'space-between',
      // Pointing down: the way a car going clockwise moves at 3 o'clock.
      transform: [{ rotate: '180deg' }],
    },
    windscreen: { width: CAR_W - 5, height: 5, borderRadius: 2, backgroundColor: '#2E3647' },
    roof: { width: CAR_W - 6, height: 8, borderRadius: 2, backgroundColor: '#7A87A2' },
    rearWindow: { width: CAR_W - 6, height: 3, borderRadius: 1, backgroundColor: '#2E3647' },
  }),
);
