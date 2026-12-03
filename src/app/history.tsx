import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { CenterPopup } from '@/components/center-popup';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useDonations } from '@/data/donations';
import { loadHistory, type HistoryItem } from '@/data/history-remote';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

type Row = {
  id: string;
  title: string;
  sub: string;
  photo?: string;
  when: number;
  status: string;
  good: boolean;
};

// Profile → History: only finished things, in each side's own words.
//  Donor: posts that are over ("You shared 4 · 3 handed over").
//  Receiver / Food hub: food they received (code matched), or requests that were declined.
//  Rider: deliveries they completed.
// Anything still in progress stays off this list until it's done.
export default function HistoryScreen() {
  const { t, lang, text, row } = useLanguage();
  const { user } = useAuth();
  const { posts } = useDonations();
  const role = user?.role;
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(role !== 'donor' && backendOn);
  const [failed, setFailed] = useState(false);
  // Deleted from this list (on this phone). The food, requests and the other person's records stay.
  const [hidden, setHidden] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<string | 'all'>();
  const hiddenKey = `dastarkhawan.history.hidden.${role ?? 'none'}`;

  useEffect(() => {
    AsyncStorage.getItem(hiddenKey)
      .then((v) => setHidden(v ? JSON.parse(v) : []))
      .catch(() => {});
  }, [hiddenKey]);

  useEffect(() => {
    if (role === 'donor' || !role || !backendOn) return;
    loadHistory(role === 'rider' ? 'delivered' : 'received')
      .then(setItems)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [role]);

  if (!user) return <Redirect href="/" />;

  const allRows: Row[] =
    role === 'donor'
      ? posts
          .filter((p) => p.remaining === 0 || p.minutesLeft <= 0)
          .map((p) => {
            const given = p.requests.filter((r) => r.status === 'done').reduce((s, r) => s + r.servings, 0);
            return {
              id: p.id,
              title: p.dish,
              sub: t('histYouShared', { n: p.servings, given }),
              photo: p.photoUri,
              when: p.createdAt,
              status: given > 0 ? t('histHandedOver') : t('histNotCollected'),
              good: given > 0,
            };
          })
      : items
          .filter((i) => i.status === 'done' || (role !== 'rider' && i.status === 'declined'))
          .map((i) => {
            const done = i.status === 'done';
            return {
              id: i.id,
              title: i.dish,
              sub:
                role === 'rider'
                  ? t(i.fare ? 'histRiderSub' : 'histRiderFreeSub', {
                      n: i.servings,
                      donor: i.donorName,
                      fare: i.fare ?? 0,
                    })
                  : t(i.mode === 'delivery' ? 'histGotDelivery' : 'histGotPickup', {
                      n: i.servings,
                      donor: i.donorName,
                    }),
              photo: i.photoUrl,
              when: i.createdAt,
              status: role === 'rider' ? t('histDelivered2') : done ? t('histReceived2') : t('histDeclinedByDonor'),
              good: done,
            };
          });

  const rows = allRows.filter((r) => !hidden.includes(r.id));

  const remove = () => {
    const next = confirm === 'all' ? [...hidden, ...rows.map((r) => r.id)] : confirm ? [...hidden, confirm] : hidden;
    setHidden(next);
    AsyncStorage.setItem(hiddenKey, JSON.stringify(next)).catch(() => {});
    setConfirm(undefined);
  };

  const date = (ms: number) =>
    new Date(ms).toLocaleString(lang === 'ur' ? 'ur-PK' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <Screen
      title={t('historyTitle')}
      footer={
        rows.length ? (
          <PrimaryButton label={t('histClearAll')} variant="outline" onPress={() => setConfirm('all')} />
        ) : undefined
      }>
      <Text style={[styles.sub, text]}>
        {role === 'donor' ? t('histIntroDonor') : role === 'rider' ? t('histIntroRider') : t('histIntroReceiver')}
      </Text>
      {loading ? <ActivityIndicator color={Colors.ink} /> : null}
      {failed ? <Text style={[styles.sub, text]}>{t('errNetwork')}</Text> : null}
      {!loading && !failed && rows.length === 0 ? (
        <View style={[shared.card, styles.empty]}>
          <Ionicons name="time-outline" size={26} color={Colors.ink} />
          <Text style={[styles.sub, text]}>{t('histEmpty')}</Text>
        </View>
      ) : null}
      {rows.map((r) => (
        <View key={r.id} style={[shared.card, styles.item, row]}>
          {r.photo ? (
            <Image source={{ uri: r.photo }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}>
              <Ionicons name="restaurant" size={18} color={Colors.ink} />
            </View>
          )}
          <View style={styles.body}>
            <Text style={[styles.title, text]} numberOfLines={1}>
              {r.title}
            </Text>
            <Text style={[styles.sub, text]}>{r.sub}</Text>
            <View style={[styles.meta, row]}>
              <Tag label={r.status} tone={r.good ? 'green' : 'outline'} />
              <Text style={styles.date}>{date(r.when)}</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('histDelete')}
            hitSlop={10}
            onPress={() => setConfirm(r.id)}
            style={({ pressed }) => [styles.trash, pressed && { opacity: 0.6 }]}>
            <Ionicons name="trash-outline" size={18} color={Colors.danger} />
          </Pressable>
        </View>
      ))}

      <CenterPopup
        visible={!!confirm}
        icon="trash-outline"
        title={confirm === 'all' ? t('histClearAllQ') : t('histDeleteQ')}
        message={t('histDeleteNote')}
        onClose={() => setConfirm(undefined)}>
        <PrimaryButton label={t('histDelete')} onPress={remove} />
        <PrimaryButton label={t('cancelLabel')} variant="outline" onPress={() => setConfirm(undefined)} />
      </CenterPopup>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    empty: { alignItems: 'center', gap: 8, paddingVertical: 22 },
    item: { gap: 12, alignItems: 'center' },
    thumb: { width: 56, height: 56, borderRadius: Radius.sm, overflow: 'hidden' },
    thumbEmpty: { backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, gap: 3 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    meta: { alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    trash: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    date: { fontFamily: Fonts.semibold, fontSize: 12, color: Colors.muted },
  }),
);
