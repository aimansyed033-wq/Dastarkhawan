import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CountUp } from '@/components/motion';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

// The donor's and Food hub's home as a "kitchen board" (like the cookie site's order desk):
// a greeting, big numbers that count up, then requests in columns by where they are.

/** "Good evening, Ali" by the phone's clock. */
export function Greeting({ name }: { name?: string }) {
  const { t, text } = useLanguage();
  const hour = new Date().getHours();
  const key: StringKey = hour < 12 ? 'goodMorning' : hour < 17 ? 'goodAfternoon' : 'goodEvening';
  const first = name?.trim().split(/\s+/)[0];
  return (
    <Text style={[styles.greeting, text]}>
      {t(key)}
      {first ? `, ${first}` : ''}
    </Text>
  );
}

/** A row of tiles with big counting numbers. */
export function StatTiles({ tiles }: { tiles: { label: string; value: number; strong?: boolean }[] }) {
  const { text, row } = useLanguage();
  return (
    <View style={[styles.tiles, row]}>
      {tiles.map((tile) => (
        <View key={tile.label} style={[styles.tile, tile.strong && styles.tileStrong]}>
          <CountUp value={tile.value} style={[styles.tileNumber, tile.strong && styles.onStrong]} />
          <Text style={[styles.tileLabel, text, tile.strong && styles.onStrongMuted]} numberOfLines={2}>
            {tile.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Columns side by side (swipe sideways on a phone), each with a title and a count. */
export function BoardColumns({ columns }: { columns: { title: string; count: number; children: ReactNode }[] }) {
  const { text } = useLanguage();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}>
      {columns.map((col) => (
        <View key={col.title} style={styles.column}>
          <View style={styles.columnHead}>
            <Text style={[styles.columnTitle, text]}>{col.title}</Text>
            <Text style={styles.columnCount}>{col.count}</Text>
          </View>
          {col.children}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    greeting: { fontFamily: Fonts.extrabold, fontSize: 24, lineHeight: 32, color: Colors.ink },
    tiles: { gap: 8, width: '100%' },
    tile: {
      flex: 1,
      flexBasis: 0,
      minWidth: 0,
      minHeight: 66,
      padding: 10,
      gap: 4,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      justifyContent: 'space-between',
    },
    tileStrong: { backgroundColor: Colors.primary, borderColor: Colors.primary },
    tileNumber: { fontFamily: Fonts.extrabold, fontSize: 24, lineHeight: 30, color: Colors.ink },
    tileLabel: { fontFamily: Fonts.semibold, fontSize: 11, lineHeight: 14, color: Colors.muted },
    onStrong: { color: Colors.onDark },
    onStrongMuted: { color: Colors.onDarkMuted },
    columns: { gap: 10, paddingRight: 4 },
    column: {
      width: 220,
      gap: 8,
      padding: 10,
      borderRadius: Radius.md,
      backgroundColor: Colors.accentSoft,
    },
    columnHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    columnTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    columnCount: {
      minWidth: 24,
      textAlign: 'center',
      fontFamily: Fonts.extrabold,
      fontSize: 11,
      color: Colors.onDark,
      backgroundColor: Colors.primary,
      borderRadius: Radius.pill,
      paddingHorizontal: 6,
      paddingVertical: 2,
      overflow: 'hidden',
    },
  }),
);
