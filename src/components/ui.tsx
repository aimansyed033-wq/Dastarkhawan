import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';

/** Small rounded label: "Verified", "Halal", "1h 42m left". */
export function Tag({ label, tone = 'sand' }: { label: string; tone?: 'sand' | 'green' | 'outline' }) {
  return (
    <Text
      style={[
        styles.tag,
        tone === 'green' && { backgroundColor: Colors.primary, color: Colors.onDark },
        tone === 'outline' && { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.line },
      ]}>
      {label}
    </Text>
  );
}

/** Selectable pill, e.g. "Within 2 km". */
export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && { color: Colors.onDark }]}>{label}</Text>
    </Pressable>
  );
}

/** − 12 + counter. */
export function Stepper({
  value,
  onMinus,
  onPlus,
  minusLabel,
  plusLabel,
  prefix,
}: {
  value: number;
  onMinus: () => void;
  onPlus: () => void;
  minusLabel: string;
  plusLabel: string;
  prefix?: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={minusLabel} onPress={onMinus} style={styles.stepBtn}>
        <Ionicons name="remove" size={18} color={Colors.ink} />
      </Pressable>
      <Text style={styles.stepValue}>
        {prefix ? `${prefix} ` : ''}
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={plusLabel}
        onPress={onPlus}
        style={[styles.stepBtn, styles.stepBtnDark]}>
        <Ionicons name="add" size={18} color={Colors.onDark} />
      </Pressable>
    </View>
  );
}

/** Circle with initials, for riders. */
export function Avatar({ initials, dark }: { initials: string; dark?: boolean }) {
  return (
    <View style={[styles.avatar, dark && { backgroundColor: Colors.primary }]}>
      <Text style={[styles.avatarText, dark && { color: Colors.onDark }]}>{initials}</Text>
    </View>
  );
}

/**
 * Styles other screens share, e.g. `shared.card`. Always read `shared.card` while rendering:
 * that is the real style for the current light/dark scheme. (Passing `shared` or a themed
 * wrapper itself as a style crashes on the phone, because React Native freezes styles.)
 */
export const shared = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: Radius.md,
      padding: 12,
    },
  }),
);

const styles = themed(() =>
  StyleSheet.create({
    tag: {
      alignSelf: 'flex-start',
      fontFamily: Fonts.bold,
      fontSize: 11,
      color: Colors.ink,
      backgroundColor: Colors.primarySoft,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: Radius.pill,
      overflow: 'hidden',
    },
    chip: {
      height: 34,
      paddingHorizontal: 12,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: Colors.primary, borderColor: Colors.ink },
    chipText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBtn: {
      width: 40,
      height: 40,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnDark: { backgroundColor: Colors.primary, borderColor: Colors.ink },
    stepValue: {
      minWidth: 32,
      textAlign: 'center',
      fontFamily: Fonts.extrabold,
      fontSize: Type.title,
      color: Colors.ink,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.ink },
  }),
);
