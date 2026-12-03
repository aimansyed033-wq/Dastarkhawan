import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/**
 * A card that springs up in the middle of the screen, like the iPhone's "low battery" alert:
 * an icon, a title, a line or two, then whatever controls are passed in (buttons, a code box).
 */
export function CenterPopup({
  visible,
  icon,
  title,
  message,
  children,
  onClose,
}: {
  visible: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  children?: ReactNode;
  onClose: () => void;
}) {
  const { text } = useLanguage();
  const grow = useSharedValue(0.85);
  useEffect(() => {
    grow.value = visible ? withTiming(1, { duration: 220, easing: Easing.out(Easing.back(1.6)) }) : 0.85;
  }, [visible, grow]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        {/* Taps inside the card don't close it. */}
        <Pressable onPress={() => {}} style={styles.cardTouch}>
          <Animated.View style={[styles.card, pop]}>
            <View style={styles.icon}>
              <Ionicons name={icon} size={30} color={Colors.onDark} />
            </View>
            <Text style={[styles.title, text, styles.center]}>{title}</Text>
            {message ? <Text style={[styles.message, text, styles.center]}>{message}</Text> : null}
            <View style={styles.controls}>{children}</View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
    },
    cardTouch: { width: '100%', maxWidth: 340 },
    card: {
      alignItems: 'center',
      gap: 8,
      padding: 20,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
    },
    icon: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    title: { fontFamily: Fonts.extrabold, fontSize: 18, lineHeight: 24, color: Colors.ink },
    message: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    center: { textAlign: 'center' },
    controls: { alignSelf: 'stretch', gap: 8, marginTop: 6 },
  }),
);
