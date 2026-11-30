import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** "Continue with Google" button, used on sign up and log in. */
export function GoogleButton({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.google, pressed && { opacity: 0.85 }, busy && { opacity: 0.6 }]}>
      <Ionicons name="logo-google" size={18} color={Colors.ink} />
      <Text style={styles.text}>{t('continueGoogle')}</Text>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    google: {
      height: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      borderRadius: Radius.sm,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.surface,
    },
    text: {
      fontFamily: Fonts.extrabold,
      fontSize: Type.title,
      color: Colors.ink,
    },
  }),
);
