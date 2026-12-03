import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useAuth } from '@/auth/auth';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { successFeel } from '@/lib/haptics';

const KNOB = 44;
const TRACK_PAD = 5;

/**
 * The rider's big Online / On a break switch, like Careem or inDrive: a wide pill that is green
 * with a pulsing dot when online, grey when on a break. Tap it (or slide the knob) to switch.
 * Off = on a break: no jobs listed, no job alerts.
 */
export function RiderAvailable() {
  const { t, text } = useLanguage();
  const { user, saveExtras } = useAuth();
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const available = user?.extras?.available !== false;

  const knob = useSharedValue(available ? 1 : 0);
  const pulse = useSharedValue(1);
  useEffect(() => {
    knob.value = withSpring(available ? 1 : 0, { damping: 14, stiffness: 160 });
  }, [available, knob]);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.8, { duration: 1100, easing: Easing.out(Easing.quad) }), -1, false);
  }, [pulse]);

  const travel = Math.max(0, width - KNOB - TRACK_PAD * 2);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: knob.value * travel }] }));
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 2 - pulse.value }));

  const toggle = async () => {
    setFailed(false);
    successFeel();
    try {
      await saveExtras({ available: !available });
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: available }}
        accessibilityLabel={t('riderAvailable')}
        onPress={toggle}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[styles.track, available ? styles.trackOn : styles.trackOff]}>
        <Text
          style={[
            styles.label,
            text,
            available ? styles.labelOn : styles.labelOff,
            // Online: words start a little in from the left edge; on a break they sit after the knob.
            available ? { paddingLeft: 22, paddingRight: KNOB + 10 } : { paddingLeft: KNOB + 16 },
          ]}
          numberOfLines={1}>
          {available ? t('riderOnline') : t('riderOnBreak')}
        </Text>
        <Animated.View style={[styles.knob, knobStyle]}>
          {available ? <Animated.View style={[styles.ring, ring]} /> : null}
          <View style={[styles.knobDot, available ? styles.knobDotOn : styles.knobDotOff]} />
        </Animated.View>
      </Pressable>
      {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { gap: 6 },
    track: {
      height: KNOB + TRACK_PAD * 2,
      borderRadius: Radius.pill,
      padding: TRACK_PAD,
      justifyContent: 'center',
    },
    trackOn: { backgroundColor: Colors.primary },
    trackOff: { backgroundColor: Colors.line },
    label: { fontFamily: Fonts.extrabold, fontSize: 16, textAlign: 'left' },
    labelOn: { color: Colors.onDark },
    labelOff: { color: Colors.muted },
    knob: {
      position: 'absolute',
      left: TRACK_PAD,
      width: KNOB,
      height: KNOB,
      borderRadius: KNOB / 2,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ring: {
      position: 'absolute',
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: '#3FBF6F',
    },
    knobDot: { width: 14, height: 14, borderRadius: 7 },
    knobDotOn: { backgroundColor: '#2E9E5B' },
    knobDotOff: { backgroundColor: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
