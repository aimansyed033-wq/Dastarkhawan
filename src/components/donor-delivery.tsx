import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import type { ClaimRequest } from '@/data/donations';
import { acceptOffer, declineOffer, listOffers, setDeliveryPayer, type FareOffer } from '@/data/jobs-remote';
import { useDonations } from '@/data/donations';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

const POLL_SECONDS = 5;

/**
 * Delivery requests on the donor's side: the rider fare and who the receiver asked to pay it.
 * The donor is never forced to pay: "I won't pay" makes the receiver pay instead.
 */
export function PayerNote({ request }: { request: ClaimRequest }) {
  const { t, text, row } = useLanguage();
  const { mode } = useDonations();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const fare = request.fare ?? 0;
  const payer = request.payer ?? 'donor';

  const message = request.declinedPayer
    ? request.declinedPayer === 'split'
      ? t('payerDeclinedSplit')
      : t('payerDeclinedDonor')
    : fare === 0
      ? t('payerFree')
      : payer === 'donor'
        ? t('payerAskDonor', { fare })
        : payer === 'split'
          ? t('payerAskSplit', { fare, half: Math.round(fare / 2) })
          : payer === 'fund'
            ? t('payerFund', { fare })
            : t('payerReceiver', { fare });

  const change = async (next: 'donor' | 'me' | 'fund') => {
    setBusy(true);
    setFailed(false);
    try {
      await setDeliveryPayer(request.id, next);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.box, row]}>
      <Ionicons name="wallet-outline" size={18} color={Colors.ink} />
      <View style={styles.flex}>
        <Text style={[styles.text, text]}>{message}</Text>
        {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
        {mode === 'remote' && fare > 0 && payer !== 'fund' ? (
          // Only the donor can use the ride fund: the family who can't pay asks, the donor decides.
          <PrimaryButton label={t('payerUseFund')} loading={busy} onPress={() => change('fund')} />
        ) : null}
        {mode === 'remote' && fare > 0 && payer !== 'me' && payer !== 'fund' ? (
          <PrimaryButton label={t('payerWontPay')} variant="outline" loading={busy} onPress={() => change('me')} />
        ) : null}
      </View>
    </View>
  );
}

/** Riders who named their own fare: the donor can pick one too (the receiver can as well). */
export function DonorRiderOffers({ requestId }: { requestId: string }) {
  const { t, text, row } = useLanguage();
  const [offers, setOffers] = useState<FareOffer[]>([]);
  const [choosing, setChoosing] = useState<string>();
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!backendOn) return;
    const load = () =>
      listOffers(requestId)
        .then(setOffers)
        .catch(() => {});
    load();
    const timer = setInterval(load, POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [requestId]);

  if (!offers.length) return null;

  const pick = async (o: FareOffer) => {
    setChoosing(o.id);
    setTaken(false);
    try {
      if (!(await acceptOffer(o.id))) setTaken(true);
    } catch {
      setTaken(true);
    } finally {
      setChoosing(undefined);
    }
  };

  return (
    <View style={styles.offers}>
      <Text style={[styles.title, text]}>{t('riderOffersTitle')}</Text>
      {taken ? <Text style={[styles.error, text]}>{t('errOfferTaken')}</Text> : null}
      {offers.map((o) => (
        <View key={o.id} style={[shared.card, styles.offer]}>
          <View style={[styles.offerTop, row]}>
            <Text style={[styles.text, styles.flex, text]}>{t('riderOfferFrom', { name: o.riderName })}</Text>
            <Text style={styles.title}>{t('rs', { n: o.fare })}</Text>
          </View>
          <View style={[styles.offerTop, row]}>
            <View style={styles.flex}>
              <PrimaryButton
                label={t('decline')}
                variant="outline"
                onPress={() => {
                  setOffers((all) => all.filter((x) => x.id !== o.id));
                  declineOffer(o.id).catch(() => {});
                }}
              />
            </View>
            <View style={styles.flex}>
              <PrimaryButton
                label={t('accept')}
                loading={choosing === o.id}
                disabled={!!choosing}
                onPress={() => pick(o)}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: {
      gap: 10,
      alignItems: 'flex-start',
      backgroundColor: Colors.accentSoft,
      borderRadius: Radius.sm,
      padding: 10,
    },
    flex: { flex: 1, gap: 8 },
    text: { fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    offers: { gap: 8 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    offer: { gap: 8 },
    offerTop: { alignItems: 'center', gap: 8 },
  }),
);
