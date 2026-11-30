import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { ProfileButton } from '@/components/profile-button';
import { Screen } from '@/components/screen';
import { Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { formatMinutes } from '@/data/food';
import {
  acceptSpotOffer,
  declineSpotOffer,
  mySpot,
  spotOffers,
  spotPickups,
  type FoodSpot,
  type SpotOffer,
  type SpotPickup,
} from '@/data/spots';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

const POLL_SECONDS = 10;

// Home of a food spot (NGO, langar, food bank): food donors sent here → accept or say no →
// collect it from the address with the code, like any family would.
export default function SpotHomeScreen() {
  const { t, lang, text, row } = useLanguage();
  const [spot, setSpot] = useState<FoodSpot | null | undefined>(undefined);
  const [offers, setOffers] = useState<SpotOffer[]>([]);
  const [pickups, setPickups] = useState<SpotPickup[]>([]);
  const [busy, setBusy] = useState<string>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    mySpot()
      .then(setSpot)
      .catch(() => setSpot(null));
    spotOffers()
      .then(setOffers)
      .catch(() => {});
    spotPickups()
      .then(setPickups)
      .catch(() => {});
  }, []);

  // Refresh while this screen is open (and when coming back to it).
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_SECONDS * 1000);
      return () => clearInterval(timer);
    }, [load]),
  );

  if (spot === null) return <Redirect href="/spot-register" />;

  const answer = async (offer: SpotOffer, yes: boolean) => {
    setBusy(offer.postId);
    setFailed(false);
    try {
      if (yes) await acceptSpotOffer(offer.postId);
      else await declineSpotOffer(offer.postId);
      load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(undefined);
    }
  };

  const open = pickups.filter((p) => p.status === 'accepted');

  return (
    <Screen brand back={false} right={<ProfileButton />}>
      {spot === undefined ? <ActivityIndicator color={Colors.ink} /> : null}
      {spot ? (
        <View style={[styles.spot, row]}>
          {spot.photo ? (
            <Image source={{ uri: spot.photo }} style={styles.spotIcon} contentFit="cover" />
          ) : (
            <View style={styles.spotIcon}>
              <Ionicons name="business" size={22} color={Colors.onDark} />
            </View>
          )}
          <View style={styles.flex}>
            <Text style={[styles.spotName, text]}>{spot.name}</Text>
            <Text style={[styles.spotSub, text]}>{spot.address}</Text>
            {spot.hours ? <Text style={[styles.spotSub, text]}>{spot.hours}</Text> : null}
          </View>
        </View>
      ) : null}

      {!backendOn ? <Text style={[styles.sub, text]}>{t('spotDemoNote')}</Text> : null}
      {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}

      <Text style={[styles.section, text]}>{t('spotOffersTitle')}</Text>
      {offers.length === 0 ? (
        <View style={[shared.card, styles.empty]}>
          <Ionicons name="fast-food-outline" size={24} color={Colors.ink} />
          <Text style={[styles.sub, styles.center]}>{t('spotOffersEmpty')}</Text>
        </View>
      ) : null}
      {offers.map((o) => (
        <View key={o.postId} style={[shared.card, styles.card]}>
          <View style={[styles.item, row]}>
            {o.photoUrl ? (
              <Image source={{ uri: o.photoUrl }} style={styles.thumb} contentFit="cover" />
            ) : (
              <View style={[styles.thumb, styles.thumbEmpty]}>
                <Ionicons name="restaurant" size={18} color={Colors.ink} />
              </View>
            )}
            <View style={styles.flex}>
              <Text style={[styles.title, text]}>{o.dish}</Text>
              <Text style={[styles.sub, text]}>
                {t('servingsN', { n: o.servings })} · {o.donorName} · {o.area}
              </Text>
              <View style={row}>
                <Tag
                  label={t('left', {
                    t: formatMinutes(o.minutesLeft, lang),
                  })}
                  tone="outline"
                />
              </View>
            </View>
          </View>
          <View style={[styles.actions, row]}>
            <View style={styles.flex}>
              <PrimaryButton
                label={t('decline')}
                variant="outline"
                disabled={!!busy}
                onPress={() => answer(o, false)}
              />
            </View>
            <View style={styles.flex2}>
              <PrimaryButton
                label={t('spotAccept')}
                loading={busy === o.postId}
                disabled={!!busy}
                onPress={() => answer(o, true)}
              />
            </View>
          </View>
        </View>
      ))}

      {open.length ? <Text style={[styles.section, text]}>{t('spotToCollect')}</Text> : null}
      {open.map((p) => (
        <View key={p.requestId} style={[shared.card, styles.card]}>
          <Text style={[styles.title, text]}>
            {p.dish} · {t('servingsN', { n: p.servings })}
          </Text>
          <Text style={[styles.sub, text]}>{p.donorName}</Text>
          {p.address ? <Text style={[styles.title, text]}>{p.address}</Text> : null}
          {p.code ? (
            <View style={styles.codeBox}>
              <Text style={[styles.codeLabel, text]}>{t('pickupCodeNote')}</Text>
              <Text style={styles.code}>{p.code}</Text>
            </View>
          ) : null}
        </View>
      ))}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    spot: {
      alignItems: 'center',
      gap: 12,
      backgroundColor: Colors.primary,
      borderRadius: Radius.md,
      padding: 14,
    },
    spotIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: Colors.primaryDark,
      alignItems: 'center',
      justifyContent: 'center',
    },
    spotName: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
    spotSub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.onDarkMuted },
    flex: { flex: 1, gap: 3 },
    flex2: { flex: 2 },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    empty: { alignItems: 'center', gap: 8, paddingVertical: 20 },
    center: { textAlign: 'center' },
    card: { gap: 10 },
    item: { gap: 12, alignItems: 'center' },
    thumb: { width: 56, height: 56, borderRadius: Radius.sm, overflow: 'hidden' },
    thumbEmpty: { backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    actions: { gap: 8 },
    codeBox: { backgroundColor: Colors.primary, borderRadius: Radius.sm, padding: 12, gap: 4 },
    codeLabel: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.onDarkMuted },
    code: { fontFamily: Fonts.extrabold, fontSize: 26, letterSpacing: 6, color: Colors.onDark },
  }),
);
