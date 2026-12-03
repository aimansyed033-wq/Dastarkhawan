import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

// The handover moment: grains of rice and little leaves rain down the screen and a card says
// how many people will eat tonight. It closes by itself after a few seconds, or on a tap.

const PIECES = 34;
const SHOW_MS = 3000;

export function Celebrate({ people, onDone }: { people: number; onDone: () => void }) {
  const { t, text } = useLanguage();
  const visible = people > 0;

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(timer);
  }, [visible, onDone]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDone}>
      <Pressable style={styles.backdrop} onPress={onDone}>
        {visible ? <Rain /> : null}
        <Card>
          <View style={styles.icon}>
            <Ionicons name="heart" size={30} color={Colors.onDark} />
          </View>
          <Text style={[styles.title, text, styles.center]}>{t('celebrateTitle')}</Text>
          <Text style={[styles.body, text, styles.center]}>{t('celebrateBody', { n: people })}</Text>
        </Card>
      </Pressable>
    </Modal>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const grow = useSharedValue(0.6);
  useEffect(() => {
    grow.value = withSpring(1, { damping: 8 });
  }, [grow]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));
  return <Animated.View style={[styles.card, pop]}>{children}</Animated.View>;
}

/** Falling rice grains (cream) and leaves (green), each at its own place, speed and spin. */
function Rain() {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      x: Math.random() * width,
      delay: Math.random() * 700,
      fall: 1400 + Math.random() * 1000,
      spin: (Math.random() - 0.5) * 720,
      leaf: i % 3 === 0,
    })),
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Piece key={i} {...p} height={height} />
      ))}
    </View>
  );
}

function Piece({
  x,
  delay,
  fall,
  spin,
  leaf,
  height,
}: {
  x: number;
  delay: number;
  fall: number;
  spin: number;
  leaf: boolean;
  height: number;
}) {
  const y = useSharedValue(-30);
  useEffect(() => {
    y.value = withDelay(delay, withTiming(height + 30, { duration: fall, easing: Easing.in(Easing.quad) }));
  }, [y, delay, fall, height]);
  const move = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }, { rotate: `${(y.value / height) * spin}deg` }],
  }));
  return <Animated.View style={[leaf ? styles.leaf : styles.grain, { left: x }, move]} />;
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.35)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    card: {
      width: '100%',
      maxWidth: 320,
      alignItems: 'center',
      gap: 8,
      padding: 22,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
    },
    icon: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    title: { fontFamily: Fonts.extrabold, fontSize: 20, lineHeight: 26, color: Colors.ink },
    body: { fontFamily: Fonts.semibold, fontSize: Type.title, lineHeight: 20, color: Colors.muted },
    center: { textAlign: 'center' },
    grain: { position: 'absolute', top: 0, width: 5, height: 11, borderRadius: 3, backgroundColor: '#F6F1E3' },
    leaf: {
      position: 'absolute',
      top: 0,
      width: 10,
      height: 6,
      borderTopLeftRadius: 6,
      borderBottomRightRadius: 6,
      backgroundColor: '#3F8F5F',
    },
  }),
);
