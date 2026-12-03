import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Greeting, StatTiles } from '@/components/board';
import { CenterPopup } from '@/components/center-popup';
import { successFeel } from '@/lib/haptics';
import { PullCord } from '@/components/pull-cord';
import { SkeletonList } from '@/components/skeleton';
import { PrimaryButton } from '@/components/primary-button';
import { MenuButton } from '@/components/side-menu';
import { Screen } from '@/components/screen';
import { Chip, Stepper, Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { formatMinutes } from '@/data/food';
import {
  acceptSpotOffer,
  acceptSpotOfferRider,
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
  // "A rider brings it": which offer is being set up, who pays, and the fare.
  const [riderFor, setRiderFor] = useState<string>();
  const [riderPayer, setRiderPayer] = useState<'me' | 'donor'>('me');
  const [riderFare, setRiderFare] = useState(150);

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

  // Food a donor just sent pops up in the middle of the screen: accept, a rider brings it, or no.
  const [popupOffer, setPopupOffer] = useState<SpotOffer>();
  const seenOffers = useRef<Set<string> | null>(null);
  const offerIds = offers.map((o) => o.postId).join();
  useEffect(() => {
    const ids = offerIds ? offerIds.split(',') : [];
    if (!seenOffers.current) {
      // The first load only remembers what was already waiting.
      if (spot !== undefined) seenOffers.current = new Set(ids);
      return;
    }
    const known = seenOffers.current;
    const arrived = ids.find((id) => !known.has(id));
    ids.forEach((id) => known.add(id));
    const offer = arrived ? offers.find((o) => o.postId === arrived) : undefined;
    if (offer) {
      successFeel();
      setPopupOffer(offer);
    }
    // Only when the set of offers changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerIds, spot]);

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

  const sendRider = async (offer: SpotOffer) => {
    setBusy(offer.postId);
    setFailed(false);
    try {
      await acceptSpotOfferRider(offer.postId, riderPayer, riderFare);
      setRiderFor(undefined);
      load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(undefined);
    }
  };

  const open = pickups.filter((p) => p.status === 'accepted');
  // Meals this hub has collected so far (handed over to it with the code).
  const collected = pickups.filter((p) => p.status === 'done').reduce((n, p) => n + p.servings, 0);

  return (
    <Screen place back={false} right={<MenuButton />} onRefresh={load}>
      {spot === undefined ? <SkeletonList count={2} /> : null}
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

      <Greeting name={spot?.name} />
      <View style={[styles.tilesRow, row]}>
        <View style={styles.tilesFlex}>
          <StatTiles
            tiles={[
              { label: t('tileCollected'), value: collected, strong: true },
              { label: t('tileOffered'), value: offers.length },
              { label: t('tileToCollect'), value: open.length },
            ]}
          />
        </View>
        <PullCord length={78} />
      </View>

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
          {riderFor === o.postId ? (
            <View style={styles.riderBox}>
              <Text style={[styles.title, text]}>{t('hubRiderWhoPays')}</Text>
              <View style={[styles.chips, row]}>
                {(
                  [
                    ['me', 'hubPayUs'],
                    ['donor', 'payDonor'],
                  ] as const
                ).map(([id, label]) => (
                  <Chip key={id} label={t(label)} selected={riderPayer === id} onPress={() => setRiderPayer(id)} />
                ))}
              </View>
              <Stepper
                value={riderFare}
                prefix={t('rsShort')}
                minusLabel={t('fewer')}
                plusLabel={t('more')}
                onMinus={() => setRiderFare((f) => Math.max(0, f - 10))}
                onPlus={() => setRiderFare((f) => Math.min(5000, f + 10))}
              />
              <PrimaryButton
                label={t('hubRiderConfirm')}
                loading={busy === o.postId}
                disabled={!!busy}
                onPress={() => sendRider(o)}
              />
            </View>
          ) : (
            <PrimaryButton
              label={t('hubRiderBring')}
              variant="outline"
              disabled={!!busy}
              onPress={() => setRiderFor(o.postId)}
            />
          )}
        </View>
      ))}

      {open.length ? <Text style={[styles.section, text]}>{t('spotToCollect')}</Text> : null}
      {open.map((p) => (
        <View key={p.requestId} style={[shared.card, styles.card]}>
          <Text style={[styles.title, text]}>
            {p.dish} · {t('servingsN', { n: p.servings })}
          </Text>
          <Text style={[styles.sub, text]}>{p.donorName}</Text>
          {p.delivery ? (
            <Text style={[styles.title, text]}>
              {t(
                p.stage === 'assigned'
                  ? 'hubRiderComing'
                  : p.stage === 'picked'
                    ? 'hubRiderPicked'
                    : p.stage === 'arrived'
                      ? 'hubRiderArrived'
                      : 'hubRiderLooking',
                { name: p.riderName ?? '' },
              )}
            </Text>
          ) : null}
          {p.address ? <Text style={[styles.title, text]}>{p.address}</Text> : null}
          {p.code ? (
            <View style={styles.codeBox}>
              <Text style={[styles.codeLabel, text]}>{t('pickupCodeNote')}</Text>
              <Text style={styles.code}>{p.code}</Text>
            </View>
          ) : null}
        </View>
      ))}
      <CenterPopup
        visible={!!popupOffer}
        icon="fast-food"
        title={popupOffer ? t('hubPopTitle', { dish: popupOffer.dish }) : ''}
        message={
          popupOffer
            ? `${t('servingsN', { n: popupOffer.servings })} · ${popupOffer.donorName} · ${popupOffer.area}`
            : undefined
        }
        onClose={() => setPopupOffer(undefined)}>
        {popupOffer ? (
          <>
            <PrimaryButton
              label={t('spotAccept')}
              loading={busy === popupOffer.postId}
              onPress={async () => {
                await answer(popupOffer, true);
                setPopupOffer(undefined);
              }}
            />
            <PrimaryButton
              label={t('hubRiderBring')}
              variant="outline"
              onPress={() => {
                setRiderFor(popupOffer.postId);
                setPopupOffer(undefined);
              }}
            />
            <PrimaryButton
              label={t('decline')}
              variant="outline"
              onPress={async () => {
                await answer(popupOffer, false);
                setPopupOffer(undefined);
              }}
            />
          </>
        ) : null}
      </CenterPopup>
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
    tilesRow: { alignItems: 'flex-start', gap: 4 },
    tilesFlex: { flex: 1 },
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
    riderBox: { gap: 10, padding: 10, borderRadius: Radius.sm, backgroundColor: Colors.accentSoft },
    chips: { gap: 8, flexWrap: 'wrap' },
    codeBox: { backgroundColor: Colors.primary, borderRadius: Radius.sm, padding: 12, gap: 4 },
    codeLabel: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.onDarkMuted },
    code: { fontFamily: Fonts.extrabold, fontSize: 26, letterSpacing: 6, color: Colors.onDark },
  }),
);
