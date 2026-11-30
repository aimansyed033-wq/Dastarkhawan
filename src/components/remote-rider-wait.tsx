import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Notice } from '@/components/notice';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { checkClaim, createClaim } from '@/data/claims-remote';
import { acceptOffer, declineOffer, listOffers, type FareOffer } from '@/data/jobs-remote';
import type { FoodPost } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { useFoodRequest } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const POLL_SECONDS = 4;

// Real delivery: send the request, then wait for the donor, then for a rider to take the job.
export function RemoteRiderWait({ post }: { post: FoodPost }) {
  const { t, text, row } = useLanguage();
  const { coords, status: locStatus } = useMyLocation();
  const { request, update, clear } = useFoodRequest();
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);

  // 1. Send the delivery request once.
  const remoteId = request?.remoteId;
  const send = async () => {
    if (!request || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const payer = request.payer === 'chat' ? 'donor' : request.payer;
      const claim = await createClaim(post.id, request.servings, post.area.en, {
        fare: request.fare,
        payer,
        // Only a real GPS fix is shared, and only with the rider who takes the job.
        drop: locStatus === 'live' ? coords : undefined,
        dropAddress: request.dropAddress,
      });
      update({ remoteId: claim.id, code: claim.code, status: 'new', stage: undefined });
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };
  useEffect(() => {
    if (remoteId) return;
    // Next tick, so the screen draws first and state isn't set inside the effect itself.
    const timer = setTimeout(send, 0);
    return () => clearTimeout(timer);
    // Send once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Check every few seconds: has the donor accepted, has a rider taken it?
  const status = request?.status;
  const stage = request?.stage;
  useEffect(() => {
    if (!remoteId || status === 'declined' || status === 'done') return;
    const poll = () =>
      checkClaim(remoteId, post.id)
        .then((r) =>
          update({
            status: r.status,
            stage: r.stage,
            riderName: r.riderName,
            address: r.address,
            ...(r.payer ? { payer: r.payer } : {}),
            ...(r.fare != null ? { fare: r.fare } : {}),
            ...(r.declinedPayer ? { declinedPayer: r.declinedPayer } : {}),
          }),
        )
        .catch(() => {});
    poll();
    const timer = setInterval(poll, POLL_SECONDS * 1000);
    return () => clearInterval(timer);
    // update is recreated on every render; the id and status are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteId, status, post.id]);

  // 2b. Riders who named their own fare (inDrive style): the receiver picks one.
  const [offers, setOffers] = useState<FareOffer[]>([]);
  const [choosing, setChoosing] = useState<string>();
  const [offerTaken, setOfferTaken] = useState(false);
  useEffect(() => {
    if (!remoteId || stage !== 'open') return;
    const load = () =>
      listOffers(remoteId)
        .then(setOffers)
        .catch(() => {});
    load();
    const timer = setInterval(load, POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [remoteId, stage]);

  const pickOffer = async (offer: FareOffer) => {
    setChoosing(offer.id);
    setOfferTaken(false);
    try {
      const ok = await acceptOffer(offer.id);
      if (ok) update({ stage: 'assigned', riderName: offer.riderName, fare: offer.fare });
      else setOfferTaken(true);
    } catch {
      setOfferTaken(true);
    } finally {
      setChoosing(undefined);
    }
  };
  const skipOffer = (offer: FareOffer) => {
    setOffers((all) => all.filter((o) => o.id !== offer.id));
    declineOffer(offer.id).catch(() => {});
  };

  // 3. A rider took it: go to live tracking.
  const riderFound = !!stage && stage !== 'open';
  useEffect(() => {
    if (riderFound) router.replace('/tracking');
  }, [riderFound]);

  if (!request) return null;

  const declined = status === 'declined';
  const steps: { key: StringKey; done: boolean; active: boolean }[] = [
    { key: 'riderStepSent', done: !!remoteId, active: !remoteId },
    { key: 'riderStepDonor', done: status === 'accepted' || status === 'done', active: !!remoteId && status === 'new' },
    { key: 'riderStepRider', done: riderFound, active: stage === 'open' },
  ];
  const cancel = () => {
    clear();
    router.dismissTo('/needy');
  };

  return (
    <Screen
      title={t('lookingRiders')}
      footer={
        declined ? (
          <PrimaryButton label={t('seeOtherFood')} onPress={() => router.dismissTo('/needy')} />
        ) : failed ? (
          <PrimaryButton label={t('tryAgain')} loading={sending} onPress={send} />
        ) : (
          <PrimaryButton label={t('cancelRequest')} variant="outline" onPress={cancel} />
        )
      }>
      <View style={[shared.card, styles.banner, row]}>
        <Text style={[styles.body, text]}>{t('yourOffer', { fare: request.fare })}</Text>
      </View>

      {/* The donor said no to paying: the receiver pays the rider, or cancels. */}
      <Notice
        visible={!!request.declinedPayer && !request.declinedSeen && !declined}
        tone="warning"
        title={t(request.declinedPayer === 'split' ? 'fareDeclinedSplitTitle' : 'fareDeclinedDonorTitle')}
        message={t('fareDeclinedBody', { fare: request.fare })}
        okLabel={t('continueLabel')}
        onClose={() => update({ declinedSeen: true })}
        cancelLabel={t('cancelRequest')}
        onCancel={cancel}
      />

      {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
      {declined ? (
        <View style={[shared.card, styles.gap]}>
          <Text style={[styles.title, text]}>{t('claimDeclined')}</Text>
          <Text style={[styles.muted, text]}>{t('claimDeclinedNote')}</Text>
        </View>
      ) : (
        <View style={[shared.card, styles.gap]}>
          {steps.map((s) => (
            <View key={s.key} style={[styles.step, row]}>
              {s.done ? (
                <Ionicons name="checkmark-circle" size={22} color={Colors.ink} />
              ) : s.active ? (
                <ActivityIndicator color={Colors.ink} />
              ) : (
                <Ionicons name="ellipse-outline" size={22} color={Colors.line} />
              )}
              <Text style={[styles.stepText, text, !s.done && !s.active && { color: Colors.muted }]}>{t(s.key)}</Text>
            </View>
          ))}
        </View>
      )}
      {offers.length && stage === 'open' ? (
        <>
          <Text style={[styles.title, text]}>{t('riderOffersTitle')}</Text>
          {offerTaken ? <Text style={[styles.error, text]}>{t('errOfferTaken')}</Text> : null}
          {offers.map((o) => (
            <View key={o.id} style={[shared.card, styles.gap]}>
              <View style={[styles.step, row]}>
                <Text style={[styles.stepText, text]}>{t('riderOfferFrom', { name: o.riderName })}</Text>
                <Text style={styles.title}>{t('rs', { n: o.fare })}</Text>
              </View>
              <View style={[styles.offerActions, row]}>
                <View style={styles.flex1}>
                  <PrimaryButton label={t('decline')} variant="outline" onPress={() => skipOffer(o)} />
                </View>
                <View style={styles.flex2}>
                  <PrimaryButton
                    label={t('accept')}
                    loading={choosing === o.id}
                    disabled={!!choosing}
                    onPress={() => pickOffer(o)}
                  />
                </View>
              </View>
            </View>
          ))}
        </>
      ) : null}
      <Text style={[styles.muted, text]}>{t('riderPrivacy')}</Text>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    banner: { alignItems: 'center', gap: 10 },
    body: { flex: 1, fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    gap: { gap: 14 },
    offerActions: { gap: 8 },
    flex1: { flex: 1 },
    flex2: { flex: 2 },
    step: { alignItems: 'center', gap: 12, minHeight: 26 },
    stepText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    muted: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger, borderRadius: Radius.sm },
  }),
);
