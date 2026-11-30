import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { RemoteRiderWait } from '@/components/remote-rider-wait';
import { Screen } from '@/components/screen';
import { Avatar, Tag, shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { demoRiders, requestFood, useFoodRequest, type Rider } from '@/data/request';
import { useLanguage } from '@/i18n/language';

// Riders "respond" one by one, like ride offers on inDrive (demo timing).
export default function OffersScreen() {
  const { t, text, row } = useLanguage();
  const { request, update, clear } = useFoodRequest();
  const [shown, setShown] = useState(0);
  const [declined, setDeclined] = useState<string[]>([]);
  const riders = demoRiders(request?.fare ?? 150);

  useEffect(() => {
    if (shown >= riders.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 1200 : 1800);
    return () => clearTimeout(id);
  }, [shown, riders.length]);

  if (!request) return <Redirect href="/needy" />;
  // Food from a real donor: a real rider takes the job instead of the demo offers.
  const post = requestFood(request);
  if (post?.remote) return <RemoteRiderWait post={post} />;

  const visible = riders.slice(0, shown).filter((r) => !declined.includes(r.id));

  const accept = (rider: Rider) => {
    update({ rider, fare: rider.fare });
    router.replace('/tracking');
  };

  const fareLabel = (r: Rider) => (r.volunteer ? t('free') : t('rs', { n: r.fare }));

  return (
    <Screen
      title={t('lookingRiders')}
      footer={
        <PrimaryButton
          label={t('cancelRequest')}
          variant="outline"
          onPress={() => {
            clear();
            router.dismissTo('/needy');
          }}
        />
      }>
      <View style={[shared.card, styles.banner, row]}>
        {shown < riders.length ? <ActivityIndicator color={Colors.ink} /> : null}
        <Text style={[styles.body, text]}>{t('yourOffer', { fare: request.fare })}</Text>
      </View>

      <Text style={[styles.section, text]}>
        {visible.length ? t('ridersResponded', { n: visible.length }) : t('waitingRiders')}
      </Text>

      {visible.map((r) => (
        <View key={r.id} style={[shared.card, styles.offer, r.volunteer && styles.offerVolunteer]}>
          <View style={[styles.offerTop, row]}>
            <Avatar initials={r.initials} dark={r.volunteer} />
            <View style={styles.offerInfo}>
              <View style={[styles.nameRow, row]}>
                <Text style={styles.name}>{r.name}</Text>
                {r.volunteer ? <Tag label={t('volunteer')} tone="green" /> : null}
                {r.id === 'bilal' ? <Tag label={t('counterOffer')} tone="outline" /> : null}
              </View>
              <Text style={[styles.muted, text]}>
                {r.vehicle} · ★ {r.rating} · {t('minAway', { min: r.etaMin })}
              </Text>
            </View>
            <Text style={styles.fare}>{fareLabel(r)}</Text>
          </View>
          <View style={[styles.actions, row]}>
            <View style={styles.flex1}>
              <PrimaryButton label={t('decline')} variant="outline" onPress={() => setDeclined((d) => [...d, r.id])} />
            </View>
            <View style={styles.flex2}>
              <PrimaryButton label={t('accept')} onPress={() => accept(r)} />
            </View>
          </View>
        </View>
      ))}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    banner: { alignItems: 'center', gap: 10 },
    body: { flex: 1, fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    offer: { gap: 10 },
    offerVolunteer: { borderColor: Colors.ink, borderWidth: 1.5, backgroundColor: Colors.accentSoft },
    offerTop: { alignItems: 'center', gap: 10 },
    offerInfo: { flex: 1, gap: 3 },
    nameRow: { alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    name: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    muted: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    fare: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    actions: { gap: 8 },
    flex1: { flex: 1 },
    flex2: { flex: 2 },
  }),
);
