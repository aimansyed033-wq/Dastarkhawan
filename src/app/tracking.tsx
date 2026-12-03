import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/back-button';
import { FoodMap } from '@/components/food-map';
import { PrimaryButton } from '@/components/primary-button';
import { Avatar, Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { checkClaim } from '@/data/claims-remote';
import { distanceKm, positionOf, type LatLng } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { requestFood, useFoodRequest, type Stage } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const STAGES: Stage[] = ['accepted', 'picked', 'onway', 'delivered'];
/** Demo: seconds before moving to the next stage. */
const STAGE_SECONDS = 6;

function lerp(a: LatLng, b: LatLng, f: number): LatLng {
  return {
    latitude: a.latitude + (b.latitude - a.latitude) * f,
    longitude: a.longitude + (b.longitude - a.longitude) * f,
  };
}

export default function TrackingScreen() {
  const { t, lang, text, row } = useLanguage();
  const { coords } = useMyLocation({ live: true });
  const { request, update } = useFoodRequest();
  const [stageIndex, setStageIndex] = useState(0);
  const post = requestFood(request);
  const delivery = request?.mode === 'delivery';

  // Food from a real donor: check every few seconds whether they accepted.
  const remoteId = request?.remoteId;

  // Demo delivery only: move through the stages on a timer.
  useEffect(() => {
    if (remoteId || !delivery || stageIndex >= STAGES.length - 1) return;
    const id = setTimeout(() => setStageIndex((i) => i + 1), STAGE_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [remoteId, delivery, stageIndex]);

  const foodId = request?.foodId;
  const remoteStatus = request?.status;
  useEffect(() => {
    if (!remoteId || !foodId || remoteStatus === 'done' || remoteStatus === 'declined') return;
    const poll = () =>
      checkClaim(remoteId, foodId)
        .then((r) => update({ status: r.status, address: r.address, stage: r.stage, riderName: r.riderName }))
        .catch(() => {});
    poll();
    const timer = setInterval(poll, 4000);
    return () => clearInterval(timer);
    // update is recreated on every render; the ids and status are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteId, foodId, remoteStatus]);

  // Real pickup: the donor types the receiver's code and confirms the handover. Only then is the
  // request finished, and this screen moves on by itself (no "I received the food" tap).
  useEffect(() => {
    if (remoteId && remoteStatus === 'done') router.replace('/received');
  }, [remoteId, remoteStatus]);

  // Demo delivery (no database): the pretend rider "checks the code" a moment after arriving.
  const demoDelivered = !remoteId && delivery && stageIndex === STAGES.length - 1;
  useEffect(() => {
    if (!demoDelivered) return;
    const timer = setTimeout(() => router.replace('/received'), 3000);
    return () => clearTimeout(timer);
  }, [demoDelivered]);

  if (!request || !post) return <Redirect href="/needy" />;
  const waitingForDonor = !!remoteId && remoteStatus === 'new';
  const declined = !!remoteId && remoteStatus === 'declined';

  const donorPos = positionOf(post, coords);
  const km = distanceKm(coords, donorPos);
  // Real delivery: the stage comes from the rider's app instead of the timer.
  const shownIndex = remoteId
    ? remoteStatus === 'done' || request.stage === 'arrived'
      ? 3
      : request.stage === 'picked'
        ? 2
        : 0
    : stageIndex;
  const stage = STAGES[shownIndex];
  // Rider starts a bit away from the donor, reaches the donor, then comes to the user.
  const start = lerp(donorPos, coords, -0.35);
  const riderPos =
    stage === 'accepted'
      ? lerp(start, donorPos, 0.6)
      : stage === 'picked'
        ? donorPos
        : stage === 'onway'
          ? lerp(donorPos, coords, 0.55)
          : coords;
  const minutesLeft = Math.max(1, Math.round(km * 4 * (1 - shownIndex / 3)));

  const payerKey = `pay${request.payer[0].toUpperCase()}${request.payer.slice(1)}` as StringKey;

  return (
    <View style={styles.root}>
      <View style={styles.mapArea}>
        <FoodMap
          center={coords}
          spanKm={Math.max(2, km * 1.8)}
          route={[donorPos, coords]}
          pins={[{ id: post.id, coord: donorPos, label: String(request.servings), highlight: true }]}
          rider={delivery ? riderPos : undefined}
        />
        <SafeAreaView edges={['top']} style={styles.topBar}>
          <View style={[styles.topRow, row]}>
            <BackButton />
            {delivery && stage !== 'delivered' ? (
              <View style={styles.eta}>
                <Text style={styles.etaLabel}>{t('arrivingIn')}</Text>
                <Text style={styles.etaValue}>{t('minShort', { min: minutesLeft })}</Text>
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, text]}>
            {delivery
              ? t(`track_${stage}` as StringKey)
              : waitingForDonor
                ? t('waitDonor')
                : declined
                  ? t('claimDeclined')
                  : t('pickupTitle')}
          </Text>

          {delivery ? (
            <View style={[styles.steps, row]}>
              {STAGES.map((s, i) => (
                <View key={s} style={styles.step}>
                  <View style={[styles.bar, i <= shownIndex && styles.barOn]} />
                  <Text style={[styles.stepText, i <= shownIndex && styles.stepTextOn]}>
                    {t(`stage_${s}` as StringKey)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={[shared.card, styles.gap6]}>
              <Text style={[styles.bold, text]}>{post.donor[lang]}</Text>
              {request.address ? <Text style={[styles.bold, text]}>{request.address}</Text> : null}
              <Text style={[styles.muted, text]}>
                {waitingForDonor
                  ? t('waitDonorNote')
                  : declined
                    ? t('claimDeclinedNote')
                    : remoteId
                      ? t('pickupAddressCode')
                      : t('pickupAddress')}
              </Text>
              <Text style={[styles.muted, text]}>{t('kmAway', { km: km.toFixed(1) })}</Text>
            </View>
          )}

          {delivery && remoteId && request.riderName ? (
            // Real rider from the database (no phone number is shared yet).
            <View style={[shared.card, styles.riderRow, row]}>
              <Avatar
                initials={request.riderName
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
                dark
              />
              <View style={styles.flex1}>
                <Text style={[styles.bold, text]}>{request.riderName}</Text>
                <Text style={[styles.muted, text]}>{t('yourRider')}</Text>
              </View>
            </View>
          ) : delivery && request.rider ? (
            <View style={[shared.card, styles.riderRow, row]}>
              <Avatar initials={request.rider.initials} dark />
              <View style={styles.flex1}>
                <Text style={[styles.bold, text]}>{request.rider.name}</Text>
                <Text style={[styles.muted, text]}>
                  {request.rider.volunteer ? t('volunteer') : request.rider.vehicle}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('callRider')}
                onPress={() => Linking.openURL('tel:').catch(() => {})}
                style={styles.round}>
                <Ionicons name="call" size={18} color={Colors.ink} />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.codeBox}>
            <Text style={[styles.codeLabel, text]}>{delivery ? t('handoverCode') : t('pickupCodeNote')}</Text>
            <View style={[styles.codeRow, row]}>
              {request.code.split('').map((d, i) => (
                <Text key={i} style={styles.codeDigit}>
                  {d}
                </Text>
              ))}
            </View>
          </View>

          <View style={[styles.summary, row]}>
            <Tag label={t('summary', { servings: request.servings, dish: post.dish[lang] })} tone="outline" />
            {delivery ? <Tag label={t('farePaidBy', { payer: t(payerKey) })} tone="outline" /> : null}
          </View>
        </ScrollView>

        {declined ? (
          <View style={styles.footer}>
            <PrimaryButton label={t('seeOtherFood')} onPress={() => router.dismissTo('/needy')} />
          </View>
        ) : !delivery && !waitingForDonor && !remoteId ? (
          <View style={styles.footer}>
            <PrimaryButton label={t('gotFood')} onPress={() => router.replace('/received')} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: Colors.bg },
    mapArea: { height: '42%' },
    topBar: { position: 'absolute', left: 0, right: 0, top: 0 },
    topRow: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
    eta: {
      backgroundColor: Colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: Colors.line,
      paddingVertical: 6,
      paddingHorizontal: 12,
      alignItems: 'center',
    },
    etaLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    etaValue: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sheet: {
      flex: 1,
      marginTop: -24,
      backgroundColor: Colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    },
    sheetBody: { padding: 16, gap: 12 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    steps: { gap: 6 },
    step: { flex: 1, gap: 6 },
    bar: { height: 5, borderRadius: 3, backgroundColor: Colors.line },
    barOn: { backgroundColor: Colors.primary },
    stepText: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    stepTextOn: { fontFamily: Fonts.extrabold, color: Colors.ink },
    riderRow: { alignItems: 'center', gap: 10 },
    flex1: { flex: 1, gap: 2 },
    gap6: { gap: 6 },
    bold: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    muted: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    round: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: Colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    codeBox: { backgroundColor: Colors.primary, borderRadius: Radius.md, padding: 14, gap: 10 },
    codeLabel: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.onDarkMuted },
    codeRow: { gap: 8 },
    codeDigit: {
      width: 44,
      height: 48,
      lineHeight: 48,
      textAlign: 'center',
      borderRadius: Radius.sm,
      overflow: 'hidden',
      backgroundColor: Colors.primaryDark,
      fontFamily: Fonts.extrabold,
      fontSize: 18,
      color: Colors.onDark,
    },
    summary: { gap: 6, flexWrap: 'wrap' },
    footer: { paddingHorizontal: 16, paddingBottom: 16 },
  }),
);
