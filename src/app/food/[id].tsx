import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Stepper, Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { createClaim } from '@/data/claims-remote';
import { distanceKm, findFood, formatMinutes, positionOf } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { useFoodRequest } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const MAX_PER_FAMILY = 15;

export default function FoodDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, lang, text, row } = useLanguage();
  const { coords } = useMyLocation();
  const { start, update } = useFoodRequest();
  const post = findFood(id);
  const [servings, setServings] = useState(Math.min(4, post?.servings ?? 1));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!post) {
    return (
      <Screen>
        <Text style={[styles.sub, text]}>{t('notFound')}</Text>
      </Screen>
    );
  }

  const km = distanceKm(coords, positionOf(post, coords));
  const max = Math.min(MAX_PER_FAMILY, post.servings);

  const facts: { key: StringKey; value: string }[] = [
    { key: post.servings === 1 ? 'serving1' : 'servings', value: String(post.servings) },
    { key: 'distance', value: t('kmAway', { km: km.toFixed(1) }) },
    { key: 'cooked', value: post.cookedAt },
  ];

  const go = async (mode: 'pickup' | 'delivery') => {
    // Food from a real donor: ask them through the database, then wait for their answer.
    // (Rider delivery is still a demo, so only pickup creates a real request.)
    if (post.remote && mode === 'pickup') {
      setBusy(true);
      setFailed(false);
      try {
        const claim = await createClaim(post.id, servings, post.area.en);
        start(post.id, servings, mode);
        update({ remoteId: claim.id, code: claim.code, status: 'new' });
      } catch {
        setFailed(true);
        setBusy(false);
        return;
      }
      setBusy(false);
    } else {
      start(post.id, servings, mode);
    }
    router.push(mode === 'delivery' ? '/delivery' : '/tracking');
  };

  return (
    <Screen
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
          <PrimaryButton label={t('getDelivered')} disabled={busy} onPress={() => go('delivery')} />
          <PrimaryButton label={t('pickupMyself')} variant="outline" loading={busy} onPress={() => go('pickup')} />
        </>
      }>
      <View style={styles.photo}>
        {post.photoUrl ? (
          <Image source={{ uri: post.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <>
            <Ionicons name={post.veg ? 'leaf' : 'restaurant'} size={40} color={Colors.ink} />
            <Text style={styles.photoText}>{t('donorPhoto')}</Text>
          </>
        )}
        <View style={styles.expiry}>
          <Tag label={t('expiresIn', { t: formatMinutes(post.minutesLeft, lang) })} tone="green" />
        </View>
      </View>

      <View style={styles.head}>
        <Text style={[styles.title, text]}>{post.dish[lang]}</Text>
        <View style={[styles.donorRow, row]}>
          <Text style={styles.sub}>{post.donor[lang]}</Text>
          {/* Ratings aren't stored yet, so real posts show none instead of a made-up 5. */}
          {post.remote ? null : (
            <>
              <Ionicons name="star" size={12} color={Colors.ink} />
              <Text style={styles.sub}>{post.rating}</Text>
            </>
          )}
          {post.verified ? <Tag label={t('verified')} tone="green" /> : null}
        </View>
      </View>

      <View style={[styles.facts, row]}>
        {facts.map((f) => (
          <View key={f.key} style={[shared.card, styles.fact]}>
            <Text style={[styles.factLabel, text]}>{t(f.key)}</Text>
            <Text style={[styles.factValue, text]}>{f.value}</Text>
          </View>
        ))}
      </View>

      {/* How much to ask for. With only 1 serving left there is nothing to choose, so no +/-. */}
      <View style={[shared.card, styles.qty, row]}>
        <View style={styles.qtyText}>
          <Text style={[styles.qtyTitle, text]}>{t('howMany')}</Text>
          <Text style={[styles.sub, text]}>{max === 1 ? t('servingsN', { n: 1 }) : t('maxPerFamily', { n: max })}</Text>
        </View>
        {max === 1 ? null : (
          <Stepper
            value={servings}
            minusLabel={t('fewer')}
            plusLabel={t('more')}
            onMinus={() => setServings((s) => Math.max(1, s - 1))}
            onPlus={() => setServings((s) => Math.min(max, s + 1))}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    photo: {
      height: 170,
      borderRadius: Radius.md,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      overflow: 'hidden',
    },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    photoText: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    expiry: { position: 'absolute', left: 10, bottom: 10 },
    head: { gap: 4 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    donorRow: { alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    facts: { gap: 8 },
    fact: { flex: 1, gap: 2, padding: 10 },
    factLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    factValue: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    qty: { alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    qtyText: { flex: 1, gap: 2 },
    qtyTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
  }),
);
