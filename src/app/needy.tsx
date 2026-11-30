import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileButton } from '@/components/profile-button';
import { FoodMap } from '@/components/food-map';
import { Chip, Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { RADII_KM, formatMinutes, nearbyFood, positionOf, type Radius as Km } from '@/data/food';
import { useFeedPosts } from '@/data/feed';
import { useMyLocation } from '@/data/location';
import { useLanguage } from '@/i18n/language';

// inDrive-style "Food near you": map on top, closest food first in a sheet below.
export default function NeedyScreen() {
  const { t, lang, text, row } = useLanguage();
  const { coords, status } = useMyLocation();
  const [radius, setRadius] = useState<Km>(2);
  // Food from the database (empty in demo mode).
  const remote = useFeedPosts();
  const { items, usedRadius, widened } = nearbyFood(coords, radius, remote);

  const pins = items.map(({ post }) => ({
    id: post.id,
    coord: positionOf(post, coords),
    label: String(post.servings),
    highlight: post.id === items[0]?.post.id,
  }));

  return (
    <View style={styles.root}>
      <View style={styles.mapArea}>
        <FoodMap
          center={coords}
          spanKm={usedRadius * 2.4}
          radiusKm={usedRadius}
          pins={pins}
          onPinPress={(id) => router.push({ pathname: '/food/[id]', params: { id } })}
        />
        <SafeAreaView edges={['top']} style={styles.topBar}>
          <View style={[styles.topRow, row]}>
            <ProfileButton />
            <View style={[styles.locPill, row]}>
              <Ionicons name="navigate" size={16} color="#2563EB" />
              <Text style={[styles.locText, text]} numberOfLines={1}>
                {status === 'loading' ? t('locating') : status === 'fallback' ? t('fallbackLoc') : t('myLocation')}
              </Text>
            </View>
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={[styles.sheetHead, row]}>
          <Text style={[styles.title, text]}>{t('needyTitle')}</Text>
          <Text style={styles.count}>{t('availableNow', { n: items.length })}</Text>
        </View>
        <View style={[styles.chips, row]}>
          {RADII_KM.map((r) => (
            <Chip key={r} label={t('withinKm', { km: r })} selected={radius === r} onPress={() => setRadius(r)} />
          ))}
        </View>
        {!items.length ? (
          <Text style={[styles.note, text]}>{t('noFoodNear')}</Text>
        ) : widened ? (
          <Text style={[styles.note, text]}>{t('widened', { from: radius, to: usedRadius })}</Text>
        ) : null}

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {items.map(({ post, km }, i) => (
            <Pressable
              key={post.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/food/[id]', params: { id: post.id } })}
              style={({ pressed }) => [
                shared.card,
                styles.item,
                row,
                i === 0 && styles.itemFirst,
                pressed && { opacity: 0.85 },
              ]}>
              {post.photoUrl ? (
                <Image source={{ uri: post.photoUrl }} style={styles.itemIcon} contentFit="cover" />
              ) : (
                <View style={styles.itemIcon}>
                  <Ionicons name={post.veg ? 'leaf' : 'restaurant'} size={20} color={Colors.ink} />
                </View>
              )}
              <View style={styles.itemBody}>
                <View style={[styles.itemTop, row]}>
                  <Text style={[styles.itemTitle, text]} numberOfLines={1}>
                    {post.dish[lang]}
                  </Text>
                  <Text style={styles.itemServings}>{t('servingsN', { n: post.servings })}</Text>
                </View>
                <Text style={[styles.itemSub, text]} numberOfLines={1}>
                  {post.donor[lang]} · {t('kmAway', { km: km.toFixed(1) })}
                </Text>
                <View style={[styles.itemTags, row]}>
                  {post.verified ? <Tag label={t('verified')} tone="green" /> : null}
                  {post.veg ? <Tag label={t('veg')} /> : null}
                  <Tag label={t('left', { t: formatMinutes(post.minutesLeft, lang) })} tone="outline" />
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: Colors.bg },
    mapArea: { height: '46%' },
    topBar: { position: 'absolute', left: 0, right: 0, top: 0 },
    topRow: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
    locPill: {
      flex: 1,
      height: 44,
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: 14,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    locText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    sheet: {
      flex: 1,
      marginTop: -24,
      backgroundColor: Colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 16,
      paddingTop: 8,
      gap: 10,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.line, alignSelf: 'center' },
    sheetHead: { justifyContent: 'space-between', alignItems: 'center' },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    count: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    chips: { gap: 8, flexWrap: 'wrap' },
    note: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.muted },
    list: { gap: 10, paddingBottom: 24 },
    item: { alignItems: 'center', gap: 12 },
    itemFirst: { borderColor: Colors.ink, borderWidth: 1.5 },
    itemIcon: {
      width: 56,
      height: 56,
      overflow: 'hidden',
      borderRadius: Radius.sm,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemBody: { flex: 1, gap: 4 },
    itemTop: { justifyContent: 'space-between', gap: 8 },
    itemTitle: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    itemServings: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.ink },
    itemSub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    itemTags: { gap: 6, flexWrap: 'wrap' },
  }),
);
