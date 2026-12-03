import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CountUp } from '@/components/motion';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { loadHistory } from '@/data/history-remote';
import { useLanguage } from '@/i18n/language';
import { backendOn } from '@/lib/supabase';

type Today = { rides: number; earned: number; free: number };

/** "Today: 3 rides · Rs 450 · 1 free ride", with numbers that count up. */
export function RiderEarnings() {
  const { t, text, row } = useLanguage();
  const [today, setToday] = useState<Today>({ rides: 0, earned: 0, free: 0 });

  useFocusEffect(
    useCallback(() => {
      if (!backendOn) return;
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      loadHistory('delivered')
        .then((all) => {
          const done = all.filter((x) => x.status === 'done' && x.createdAt >= start.getTime());
          setToday({
            rides: done.length,
            earned: done.reduce((sum, x) => sum + (x.fare ?? 0), 0),
            free: done.filter((x) => !x.fare).length,
          });
        })
        .catch(() => {});
    }, []),
  );

  return (
    <View style={styles.card}>
      <Text style={[styles.title, text]}>{t('earnToday')}</Text>
      <View style={[styles.row, row]}>
        <View style={styles.cell}>
          <View style={[styles.valueRow, row]}>
            <Text style={styles.rs}>{t('rsShort')}</Text>
            <CountUp value={today.earned} style={styles.big} />
          </View>
          <Text style={[styles.label, text]}>{t('earnEarned')}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.cell}>
          <CountUp value={today.rides} style={styles.big} />
          <Text style={[styles.label, text]}>{t('earnRides')}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.cell}>
          <View style={[styles.valueRow, row]}>
            <Ionicons name="heart" size={14} color="#E8B931" />
            <CountUp value={today.free} style={styles.big} />
          </View>
          <Text style={[styles.label, text]}>{t('earnFree')}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: { gap: 8, padding: 14, borderRadius: Radius.md, backgroundColor: Colors.primaryDark },
    title: { fontFamily: Fonts.bold, fontSize: 11, letterSpacing: 0.6, color: Colors.onDarkMuted },
    row: { alignItems: 'stretch' },
    cell: { flex: 1, gap: 2 },
    valueRow: { alignItems: 'center', gap: 4 },
    rs: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.onDarkMuted },
    big: { fontFamily: Fonts.extrabold, fontSize: 26, lineHeight: 32, color: Colors.onDark },
    label: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.onDarkMuted },
    divider: { width: 1, marginHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.18)' },
  }),
);
