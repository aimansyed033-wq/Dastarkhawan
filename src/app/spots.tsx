import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Image } from 'expo-image';

import { FoodMap } from '@/components/food-map';
import { Notice } from '@/components/notice';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { distanceKm } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { listSpots, sendToSpot, type FoodSpot } from '@/data/spots';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

// Food spots near the donor (NGOs, langars, food banks). With ?post=<id> each spot gets a
// "Send this food here" button: for when nobody nearby has asked for the food.
export default function SpotsScreen() {
  const { post, q } = useLocalSearchParams<{ post?: string; q?: string }>();
  const { t, text, row } = useLanguage();
  const { coords } = useMyLocation();
  const [spots, setSpots] = useState<FoodSpot[]>();
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const [showSent, setShowSent] = useState(false);

  useEffect(() => {
    listSpots()
      .then(setSpots)
      .catch(() => setFailed(true));
  }, []);

  const needle = (q ?? '').toLowerCase();
  const withKm = (spots ?? [])
    .filter((s) => !needle || `${s.name} ${s.address}`.toLowerCase().includes(needle))
    .map((s) => ({ spot: s, km: s.coord ? distanceKm(coords, s.coord) : undefined }))
    .sort((a, b) => (a.km ?? 999) - (b.km ?? 999));

  const send = async (spot: FoodSpot) => {
    if (!post) return;
    setSending(spot.id);
    setFailed(false);
    try {
      await sendToSpot(post, spot.id);
      setSentTo(spot.id);
      setShowSent(true);
    } catch {
      setFailed(true);
    } finally {
      setSending(undefined);
    }
  };

  const directions = (s: FoodSpot) =>
    Linking.openURL(
      s.coord
        ? `https://www.google.com/maps/dir/?api=1&destination=${s.coord.latitude},${s.coord.longitude}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`,
    ).catch(() => {});

  return (
    <Screen title={t('spotsTitle')}>
      <Text style={[styles.sub, text]}>{post ? t('spotsSendSub') : t('spotsSub')}</Text>
      <View style={styles.map}>
        <FoodMap
          center={coords}
          spanKm={Math.max(4, Math.min(20, (withKm[0]?.km ?? 2) * 2.5))}
          pins={withKm
            .filter((x) => x.spot.coord)
            .map((x, i) => ({ id: x.spot.id, coord: x.spot.coord!, label: String(i + 1), highlight: i === 0 }))}
        />
      </View>

      {!spots && !failed ? <ActivityIndicator color={Colors.ink} /> : null}
      {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
      {spots && spots.length === 0 ? <Text style={[styles.sub, text]}>{t('spotsEmpty')}</Text> : null}
      <Notice
        visible={showSent}
        title={t('spotSentTitle')}
        message={backendOn ? t('spotSent') : t('spotSentDemo')}
        onClose={() => {
          setShowSent(false);
          router.back();
        }}
      />

      {withKm.map(({ spot, km }, i) => (
        <View key={spot.id} style={[shared.card, styles.card]}>
          <View style={[styles.head, row]}>
            {spot.photo ? (
              <Image source={{ uri: spot.photo }} style={styles.photo} contentFit="cover" />
            ) : (
              <View style={styles.num}>
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
            )}
            <View style={styles.flex}>
              <Text style={[styles.title, text]}>{spot.name}</Text>
              <Text style={[styles.sub, text]}>{spot.address}</Text>
              {spot.hours ? <Text style={[styles.sub, text]}>{spot.hours}</Text> : null}
              {km != null ? <Text style={[styles.km, text]}>{t('kmAway', { km: km.toFixed(1) })}</Text> : null}
            </View>
          </View>
          <View style={[styles.actions, row]}>
            {spot.phone ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('callSpot')}
                onPress={() => Linking.openURL(`tel:${spot.phone}`).catch(() => {})}
                style={styles.round}>
                <Ionicons name="call" size={18} color={Colors.ink} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('openMaps')}
              onPress={() => directions(spot)}
              style={styles.round}>
              <Ionicons name="navigate" size={18} color={Colors.ink} />
            </Pressable>
            {post ? (
              <View style={styles.flex}>
                <PrimaryButton
                  label={sentTo === spot.id ? t('spotSentShort') : t('sendHere')}
                  loading={sending === spot.id}
                  disabled={!!sending || sentTo === spot.id}
                  onPress={() => send(spot)}
                />
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    map: { height: 200, borderRadius: Radius.md, overflow: 'hidden' },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    card: { gap: 10 },
    head: { gap: 12, alignItems: 'flex-start' },
    num: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numText: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.onDark },
    flex: { flex: 1, gap: 2 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    km: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    actions: { gap: 8, alignItems: 'center' },
    round: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: Colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photo: { width: 44, height: 44, borderRadius: 22 },
  }),
);
