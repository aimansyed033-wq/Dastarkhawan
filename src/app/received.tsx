import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Chip, shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { requestFood, useFoodRequest } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const { t, row, text } = useLanguage();
  return (
    <View style={[styles.rateRow, row]}>
      <Text style={[styles.bold, text]}>{label}</Text>
      <View style={[styles.stars, row]}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={t('rateN', { n })}
            accessibilityState={{ selected: n <= value }}
            hitSlop={4}
            onPress={() => onChange(n)}>
            <Ionicons name={n <= value ? 'star' : 'star-outline'} size={24} color={Colors.ink} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const THANKS: StringKey[] = ['thanks1', 'thanks2', 'thanks3'];

export default function ReceivedScreen() {
  const { t, lang, text } = useLanguage();
  const { request, clear } = useFoodRequest();
  const [donorStars, setDonorStars] = useState(5);
  const [riderStars, setRiderStars] = useState(5);
  const [thanks, setThanks] = useState<StringKey | null>(null);
  const post = requestFood(request);
  if (!request || !post) return <Redirect href="/needy" />;

  const finish = () => {
    clear();
    router.dismissTo('/');
  };

  return (
    <Screen back={false} footer={<PrimaryButton label={t('done')} onPress={finish} />}>
      <View style={styles.hero}>
        <View style={styles.check}>
          <Ionicons name="checkmark" size={36} color={Colors.onDark} />
        </View>
        <Text style={styles.title}>{t('receivedTitle')}</Text>
        <Text style={styles.sub}>
          {t('receivedSub', { servings: request.servings, dish: post.dish[lang], donor: post.donor[lang] })}
        </Text>
      </View>

      <View style={[shared.card, styles.gap12]}>
        <Stars label={t('rateDonor')} value={donorStars} onChange={setDonorStars} />
        {request.mode === 'delivery' ? (
          <Stars label={t('rateRider')} value={riderStars} onChange={setRiderStars} />
        ) : null}
      </View>

      <Text style={[styles.bold, text]}>{t('sendThanks')}</Text>
      <View style={styles.chips}>
        {THANKS.map((k) => (
          <Chip key={k} label={t(k)} selected={thanks === k} onPress={() => setThanks(k)} />
        ))}
      </View>
      {thanks ? <Text style={[styles.sent, text]}>{t('thanksSent')}</Text> : null}

      <View style={[shared.card, styles.privacy]}>
        <Ionicons name="shield-checkmark" size={18} color={Colors.ink} />
        <Text style={[styles.sub, styles.flex1, text]}>{t('privacyReceived', { area: post.area[lang] })}</Text>
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    hero: { alignItems: 'center', gap: 6, paddingTop: 24 },
    check: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink, textAlign: 'center' },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted, textAlign: 'center' },
    gap12: { gap: 12 },
    rateRow: { alignItems: 'center', justifyContent: 'space-between' },
    stars: { gap: 4 },
    bold: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    sent: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    privacy: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    flex1: { flex: 1, textAlign: 'auto' },
  }),
);
