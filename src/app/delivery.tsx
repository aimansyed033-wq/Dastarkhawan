import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';

import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Stepper, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { distanceKm, positionOf } from '@/data/food';
import { currentAddress, useMyLocation } from '@/data/location';
import { requestFood, useFoodRequest, type Payer } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';
import type { StringKey } from '@/i18n/strings';

const PAYERS: { id: Payer; title: StringKey; sub: StringKey }[] = [
  { id: 'donor', title: 'payDonor', sub: 'payDonorSub' },
  { id: 'me', title: 'payMe', sub: 'payMeSub' },
  { id: 'split', title: 'paySplit', sub: 'paySplitSub' },
  { id: 'chat', title: 'payChat', sub: 'payChatSub' },
];

// inDrive-style: the receiver offers a fare and chooses who pays the rider.
export default function DeliveryScreen() {
  const { t, lang, text, row } = useLanguage();
  const { coords } = useMyLocation();
  const { request, update } = useFoodRequest();
  const { user } = useAuth();
  const post = requestFood(request);
  // Where the rider brings the food: starts with the saved address.
  const [dropAddress, setDropAddress] = useState(request?.dropAddress ?? user?.extras?.address ?? '');
  const [locating, setLocating] = useState(false);
  const [dropError, setDropError] = useState('');
  if (!request || !post) return <Redirect href="/needy" />;

  const locate = async () => {
    setLocating(true);
    const found = await currentAddress();
    setLocating(false);
    if (found) {
      setDropAddress(found.address);
      setDropError('');
    } else setDropError(t('locationFailed'));
  };

  const findRider = () => {
    if (backendOn && !dropAddress.trim()) {
      setDropError(t('errAddress'));
      return;
    }
    update({ dropAddress: dropAddress.trim() || undefined });
    router.push('/offers');
  };

  const km = distanceKm(coords, positionOf(post, coords));
  const minutes = Math.max(5, Math.round(km * 4));

  return (
    <Screen
      title={t('deliveryTitle')}
      footer={
        request.payer === 'chat' ? (
          // Agree on the fare with the donor first, then find a rider.
          <PrimaryButton label={t('chatWithDonor')} onPress={() => router.push('/chat')} />
        ) : (
          <PrimaryButton label={t('findRider')} onPress={findRider} />
        )
      }>
      <View style={[shared.card, styles.route]}>
        <View style={[styles.routeRow, row]}>
          <View style={[styles.dot, { backgroundColor: Colors.primary }]} />
          <Text style={[styles.body, text]}>
            <Text style={styles.bold}>{t('pickupFrom')} </Text>
            {post.donor[lang]}
          </Text>
        </View>
        <View style={[styles.routeRow, row]}>
          <View style={[styles.dot, { backgroundColor: '#2563EB' }]} />
          <Text style={[styles.body, text]}>
            <Text style={styles.bold}>{t('dropTo')} </Text>
            {t('myLocation')}
          </Text>
        </View>
        <Text style={[styles.muted, text]}>{t('aboutMin', { km: km.toFixed(1), min: minutes })}</Text>
      </View>

      <TextField
        label={t('dropAddressLabel')}
        placeholder={t('locationPlaceholder')}
        value={dropAddress}
        onChangeText={(v) => {
          setDropAddress(v);
          if (dropError) setDropError('');
        }}
        multiline
        error={dropError}
      />
      <Pressable
        accessibilityRole="button"
        onPress={locate}
        disabled={locating}
        style={({ pressed }) => [styles.gpsBtn, row, pressed && { opacity: 0.85 }]}>
        {locating ? (
          <ActivityIndicator size="small" color={Colors.ink} />
        ) : (
          <Ionicons name="locate" size={18} color={Colors.ink} />
        )}
        <Text style={styles.gpsText}>{locating ? t('locating') : t('useMyLocation')}</Text>
      </Pressable>

      <Text style={[styles.section, text]}>{t('whoPays')}</Text>
      <View style={styles.grid}>
        {/* Chat with the donor is still a demo (no real messages yet), so it's hidden with the database. */}
        {PAYERS.filter((p) => !(backendOn && p.id === 'chat')).map((p) => {
          const on = request.payer === p.id;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => update({ payer: p.id })}
              style={[styles.option, on && styles.optionOn]}>
              <Text style={[styles.optionTitle, text]}>{t(p.title)}</Text>
              <Text style={[styles.muted, text]}>{t(p.sub)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.section, text]}>{t('offerFare')}</Text>
      <View style={[shared.card, styles.fareBox]}>
        <Stepper
          value={request.fare}
          prefix={t('rsShort')}
          minusLabel={t('fewer')}
          plusLabel={t('more')}
          onMinus={() => update({ fare: Math.max(0, request.fare - 10) })}
          onPlus={() => update({ fare: request.fare + 10 })}
        />
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    route: { gap: 8 },
    gpsBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 44,
      borderRadius: Radius.sm,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.surface,
    },
    gpsText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    routeRow: { alignItems: 'center', gap: 10 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    body: { flex: 1, fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.ink },
    bold: { fontFamily: Fonts.extrabold },
    muted: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    center: { textAlign: 'center' },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    option: {
      width: '48.5%',
      minHeight: 62,
      padding: 10,
      gap: 2,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    optionOn: { borderWidth: 2, borderColor: Colors.ink, backgroundColor: Colors.accentSoft },
    optionTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    fareBox: { alignItems: 'center', gap: 8 },
  }),
);
