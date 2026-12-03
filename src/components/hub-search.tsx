import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';

/**
 * A search bar that isn't typed into here: tapping it opens the full search page (like
 * Foodpanda), with Popular, Recent searches and Popular searches.
 * kind="hubs" on the donor home (Food hubs), kind="food" on the receiver's (food nearby).
 */
export function SearchBar({ kind }: { kind: 'food' | 'hubs' }) {
  const { t, text, row } = useLanguage();
  const label = kind === 'food' ? t('searchFood') : t('searchHubs');
  return (
    <Pressable
      accessibilityRole="search"
      accessibilityLabel={label}
      onPress={() => {
        tapFeel();
        router.push({ pathname: '/search', params: { kind } });
      }}
      style={({ pressed }) => [styles.bar, row, pressed && { opacity: 0.8 }]}>
      <Ionicons name="search" size={18} color={Colors.muted} />
      <Text style={[styles.placeholder, text]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bar: {
      alignItems: 'center',
      gap: 8,
      height: 46,
      paddingHorizontal: 14,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    placeholder: { flex: 1, fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.placeholder },
  }),
);
