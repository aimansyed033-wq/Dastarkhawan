import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { listSpots, type FoodSpot } from '@/data/spots';
import { useLanguage } from '@/i18n/language';

/**
 * Donor home: search Food hubs (NGOs, langars). Matching hubs show up below while typing
 * ("AL" → Alfalah); the keyboard's search key opens the map with every match.
 */
export function HubSearch() {
  const { t, text, row } = useLanguage();
  const [query, setQuery] = useState('');
  const [hubs, setHubs] = useState<FoodSpot[]>();

  // Hubs are loaded once, the first time the field is used.
  const load = () => {
    if (hubs) return;
    listSpots()
      .then(setHubs)
      .catch(() => setHubs([]));
  };

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? (hubs ?? []).filter((h) => `${h.name} ${h.address}`.toLowerCase().includes(needle)).slice(0, 5)
    : [];

  const open = (q: string) => {
    setQuery('');
    router.push({ pathname: '/spots', params: q ? { q } : {} });
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.search, row]}>
        <Ionicons name="search" size={18} color={Colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={load}
          placeholder={t('spotSearchPlaceholder')}
          placeholderTextColor={Colors.placeholder}
          accessibilityLabel={t('spotSearchLabel')}
          returnKeyType="search"
          onSubmitEditing={() => open(query.trim())}
          style={[styles.input, text]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cancelLabel')}
            hitSlop={8}
            onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={Colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {matches.length ? (
        <View style={styles.list}>
          {matches.map((h, i) => (
            <Pressable
              key={h.id}
              accessibilityRole="button"
              onPress={() => open(h.name)}
              style={({ pressed }) => [styles.item, row, i > 0 && styles.itemLine, pressed && { opacity: 0.7 }]}>
              <Ionicons name="business-outline" size={18} color={Colors.ink} />
              <View style={styles.flex}>
                <Text style={[styles.name, text]} numberOfLines={1}>
                  {h.name}
                </Text>
                <Text style={[styles.address, text]} numberOfLines={1}>
                  {h.address}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : needle && hubs ? (
        <Text style={[styles.none, text]}>{t('spotsEmpty')}</Text>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { gap: 6 },
    search: {
      alignItems: 'center',
      gap: 8,
      height: 48,
      paddingHorizontal: 14,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    input: { flex: 1, height: '100%', fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    list: {
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      overflow: 'hidden',
    },
    item: { alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
    itemLine: { borderTopWidth: 1, borderTopColor: Colors.line },
    flex: { flex: 1, gap: 1 },
    name: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    address: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.muted },
    none: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.muted, paddingHorizontal: 12 },
  }),
);
