import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

type Props = {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  variant?: 'dark' | 'light';
  iconBg: string;
  iconColor: string;
  onPress: () => void;
};

export function RoleCard({ title, subtitle, icon, variant = 'light', iconBg, iconColor, onPress }: Props) {
  const { row, text, isUrdu } = useLanguage();
  const dark = variant === 'dark';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        row,
        dark ? styles.cardDark : styles.cardLight,
        pressed && { opacity: 0.85 },
      ]}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={21} color={iconColor} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, text, { color: dark ? Colors.onDark : Colors.ink }]}>{title}</Text>
        <Text style={[styles.subtitle, text, { color: dark ? Colors.onDarkMuted : Colors.muted }]}>{subtitle}</Text>
      </View>
      <Ionicons
        name={isUrdu ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={dark ? Colors.onDark : Colors.ink}
      />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      minHeight: 66,
      borderRadius: Radius.md,
    },
    cardDark: { backgroundColor: Colors.primary },
    cardLight: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.line },
    iconBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1, gap: 2 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title },
    subtitle: { fontFamily: Fonts.regular, fontSize: Type.body },
  }),
);
