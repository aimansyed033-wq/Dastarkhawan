import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useFeedPosts } from '@/data/feed';
import { formatMinutes, nearbyFood } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { listSpots, type FoodSpot } from '@/data/spots';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';

// The search page (like Foodpanda's): tapping a search bar opens this full screen.
// Empty: Popular, Recent searches (each with ✕), Popular searches. Typing: matches right away.
// kind=food → receivers search food near them; kind=hubs → donors search Food hubs.

type Kind = 'food' | 'hubs';
type Bi = { en: string; ur: string };

const POPULAR_FOOD: (Bi & { emoji: string })[] = [
  { emoji: '🍛', en: 'Biryani', ur: 'بریانی' },
  { emoji: '🍚', en: 'Rice', ur: 'چاول' },
  { emoji: '🍞', en: 'Roti', ur: 'روٹی' },
  { emoji: '🥣', en: 'Daal', ur: 'دال' },
  { emoji: '🍲', en: 'Salan', ur: 'سالن' },
  { emoji: '🍮', en: 'Sweets', ur: 'میٹھا' },
];
const POPULAR_SEARCHES: Record<Kind, Bi[]> = {
  food: [
    { en: 'biryani', ur: 'بریانی' },
    { en: 'pulao', ur: 'پلاؤ' },
    { en: 'qorma', ur: 'قورمہ' },
    { en: 'daal chawal', ur: 'دال چاول' },
    { en: 'haleem', ur: 'حلیم' },
    { en: 'nihari', ur: 'نہاری' },
    { en: 'kheer', ur: 'کھیر' },
    { en: 'sabzi', ur: 'سبزی' },
  ],
  hubs: [
    { en: 'langar', ur: 'لنگر' },
    { en: 'welfare', ur: 'ویلفیئر' },
    { en: 'trust', ur: 'ٹرسٹ' },
    { en: 'foundation', ur: 'فاؤنڈیشن' },
  ],
};
const RECENT_MAX = 6;
const recentKey = (kind: Kind) => `dastarkhawan.recent.${kind}`;

export default function SearchScreen() {
  const { t, lang, text, row } = useLanguage();
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind: Kind = params.kind === 'hubs' ? 'hubs' : 'food';
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [hubs, setHubs] = useState<FoodSpot[]>();
  const { coords } = useMyLocation();
  const remote = useFeedPosts();

  useEffect(() => {
    AsyncStorage.getItem(recentKey(kind))
      .then((v) => setRecent(v ? JSON.parse(v) : []))
      .catch(() => {});
    if (kind === 'hubs')
      listSpots()
        .then(setHubs)
        .catch(() => setHubs([]));
  }, [kind]);

  const saveRecent = (next: string[]) => {
    setRecent(next);
    AsyncStorage.setItem(recentKey(kind), JSON.stringify(next)).catch(() => {});
  };
  const remember = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    saveRecent([clean, ...recent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, RECENT_MAX));
  };
  const use = (q: string) => {
    tapFeel();
    setQuery(q);
    remember(q);
  };

  const needle = query.trim().toLowerCase();
  const food = nearbyFood(coords, 10, remote).items;
  const foodMatches = needle
    ? food.filter(({ post }) =>
        [post.dish.en, post.dish.ur, post.area.en, post.area.ur].some((s) => s.toLowerCase().includes(needle)),
      )
    : [];
  const hubMatches = needle ? (hubs ?? []).filter((h) => `${h.name} ${h.address}`.toLowerCase().includes(needle)) : [];
  const matches = kind === 'food' ? foodMatches.length : hubMatches.length;

  const openHubs = (q: string) => {
    remember(q);
    router.push({ pathname: '/spots', params: q ? { q } : {} });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.top, row]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={8}
          onPress={() => router.back()}
          style={styles.back}>
          <Ionicons name="arrow-back" size={22} color={Colors.ink} />
        </Pressable>
        <View style={[styles.input, row]}>
          <Ionicons name="search" size={18} color={Colors.muted} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={kind === 'food' ? t('searchFood') : t('searchHubs')}
            placeholderTextColor={Colors.placeholder}
            accessibilityLabel={kind === 'food' ? t('searchFood') : t('searchHubs')}
            returnKeyType="search"
            onSubmitEditing={() => (kind === 'hubs' ? openHubs(query.trim()) : remember(query))}
            style={[styles.field, text]}
          />
          {query ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={Colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {needle ? (
          <>
            <Text style={[styles.heading, text]}>{t('searchResults')}</Text>
            {matches === 0 ? (
              <Text style={[styles.none, text]}>{t('searchNoResults', { q: query.trim() })}</Text>
            ) : null}
            {kind === 'food'
              ? foodMatches.map(({ post, km }) => (
                  <Pressable
                    key={post.id}
                    accessibilityRole="button"
                    onPress={() => {
                      remember(query);
                      router.push({ pathname: '/food/[id]', params: { id: post.id } });
                    }}
                    style={({ pressed }) => [styles.result, row, pressed && { opacity: 0.8 }]}>
                    {post.photoUrl ? (
                      <Image source={{ uri: post.photoUrl }} style={styles.thumb} contentFit="cover" />
                    ) : (
                      <View style={styles.thumb}>
                        <Ionicons name={post.veg ? 'leaf' : 'restaurant'} size={18} color={Colors.ink} />
                      </View>
                    )}
                    <View style={styles.flex}>
                      <Text style={[styles.resultTitle, text]} numberOfLines={1}>
                        {post.dish[lang]}
                      </Text>
                      <Text style={[styles.resultSub, text]} numberOfLines={1}>
                        {post.area[lang]} · {t('kmAway', { km: km.toFixed(1) })} ·{' '}
                        {t('left', { t: formatMinutes(post.minutesLeft, lang) })}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
                  </Pressable>
                ))
              : hubMatches.slice(0, 8).map((h) => (
                  <Pressable
                    key={h.id}
                    accessibilityRole="button"
                    onPress={() => openHubs(h.name)}
                    style={({ pressed }) => [styles.result, row, pressed && { opacity: 0.8 }]}>
                    <View style={styles.thumb}>
                      <Ionicons name="business-outline" size={18} color={Colors.ink} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.resultTitle, text]} numberOfLines={1}>
                        {h.name}
                      </Text>
                      <Text style={[styles.resultSub, text]} numberOfLines={1}>
                        {h.address}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
                  </Pressable>
                ))}
            {kind === 'hubs' && matches > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => openHubs(query.trim())}
                style={[styles.mapLink, row]}>
                <Ionicons name="map-outline" size={16} color={Colors.primary} />
                <Text style={styles.mapLinkText}>{t('searchSeeOnMap')}</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            {kind === 'food' ? (
              <View style={styles.section}>
                <Text style={[styles.heading, text]}>{t('searchPopular')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circles}>
                  {POPULAR_FOOD.map((f) => (
                    <Pressable
                      key={f.en}
                      accessibilityRole="button"
                      onPress={() => use(f[lang])}
                      style={({ pressed }) => [styles.circleItem, pressed && { transform: [{ scale: 0.95 }] }]}>
                      <View style={styles.circle}>
                        <Text style={styles.emoji}>{f.emoji}</Text>
                      </View>
                      <Text style={styles.circleLabel}>{f[lang]}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {recent.length ? (
              <View style={styles.section}>
                <View style={[styles.headRow, row]}>
                  <Text style={[styles.heading, text]}>{t('searchRecent')}</Text>
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={() => saveRecent([])}>
                    <Text style={styles.clearAll}>{t('searchClearAll')}</Text>
                  </Pressable>
                </View>
                {recent.map((r) => (
                  <View key={r} style={[styles.recent, row]}>
                    <Pressable accessibilityRole="button" onPress={() => use(r)} style={[styles.recentMain, row]}>
                      <Ionicons name="time-outline" size={18} color={Colors.muted} />
                      <Text style={[styles.recentText, text]} numberOfLines={1}>
                        {r}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t('cancelLabel')} ${r}`}
                      hitSlop={10}
                      onPress={() => saveRecent(recent.filter((x) => x !== r))}>
                      <Ionicons name="close" size={18} color={Colors.muted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={[styles.heading, text]}>{t('searchPopularSearches')}</Text>
              <View style={[styles.chips, row]}>
                {POPULAR_SEARCHES[kind].map((p) => (
                  <Pressable
                    key={p.en}
                    accessibilityRole="button"
                    onPress={() => use(p[lang])}
                    style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}>
                    <Text style={styles.chipText}>{p[lang]}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg },
    top: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
    back: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
    input: {
      flex: 1,
      alignItems: 'center',
      gap: 8,
      height: 46,
      paddingHorizontal: 14,
      borderRadius: Radius.pill,
      borderWidth: 1.5,
      borderColor: Colors.primary,
      backgroundColor: Colors.surface,
    },
    field: { flex: 1, height: '100%', fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    body: { paddingHorizontal: 16, paddingBottom: 32, gap: 22 },
    section: { gap: 12 },
    headRow: { justifyContent: 'space-between', alignItems: 'center' },
    heading: { fontFamily: Fonts.extrabold, fontSize: 17, color: Colors.ink },
    clearAll: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.primary },
    circles: { gap: 14, paddingRight: 8 },
    circleItem: { alignItems: 'center', gap: 6, width: 68 },
    circle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emoji: { fontSize: 32 },
    circleLabel: { fontFamily: Fonts.bold, fontSize: 12, color: Colors.ink, textAlign: 'center' },
    recent: { alignItems: 'center', gap: 10 },
    recentMain: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 4 },
    recentText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.ink },
    chips: { flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    chipText: { fontFamily: Fonts.bold, fontSize: 12, color: Colors.ink },
    none: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    result: {
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    thumb: {
      width: 46,
      height: 46,
      borderRadius: Radius.sm,
      overflow: 'hidden',
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flex: { flex: 1, gap: 2 },
    resultTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    resultSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.muted },
    mapLink: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
    mapLinkText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.primary },
  }),
);
