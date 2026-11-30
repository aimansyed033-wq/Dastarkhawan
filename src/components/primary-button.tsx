import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';

type Props = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** "outline" = cream button with a green border, for the second choice. */
  variant?: 'solid' | 'outline';
};

/** The deep-green button used for the main action on a screen. */
export function PrimaryButton({ label, onPress, disabled, loading, variant = 'solid' }: Props) {
  const inactive = disabled || loading;
  const outline = variant === 'outline';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        outline && styles.outline,
        inactive && styles.inactive,
        pressed && !inactive && { opacity: 0.9 },
      ]}>
      {loading ? (
        <ActivityIndicator color={outline ? Colors.ink : Colors.onDark} />
      ) : (
        <Text style={[styles.label, outline && { color: Colors.ink }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    button: {
      width: '100%',
      height: 46,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outline: { backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.ink },
    inactive: { opacity: 0.55 },
    label: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
  }),
);
