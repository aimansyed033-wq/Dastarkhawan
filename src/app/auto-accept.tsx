import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { AutoAccept } from '@/components/auto-accept';
import { Screen } from '@/components/screen';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

// Donor home → Auto-accept: a short explanation, then the switch. Once it's on, the distance
// choices appear under it.
const HOW: { icon: keyof typeof Ionicons.glyphMap; key: StringKey }[] = [
  { icon: 'navigate-outline', key: 'autoHow1' },
  { icon: 'notifications-outline', key: 'autoHow2' },
  { icon: 'hand-left-outline', key: 'autoHow3' },
  { icon: 'restaurant-outline', key: 'autoHow4' },
  { icon: 'phone-portrait-outline', key: 'autoHow5' },
];

export default function AutoAcceptScreen() {
  const { t, text, row } = useLanguage();
  return (
    <Screen title={t('autoTitle')}>
      <View style={styles.hero}>
        <View style={styles.bolt}>
          <Ionicons name="flash" size={34} color={Colors.onDark} />
        </View>
        <Text style={[styles.lead, text]}>{t('autoPageLead')}</Text>
      </View>

      <View style={styles.how}>
        {HOW.map((h) => (
          <View key={h.key} style={[styles.howRow, row]}>
            <View style={styles.howIcon}>
              <Ionicons name={h.icon} size={16} color={Colors.primary} />
            </View>
            <Text style={[styles.howText, text]}>{t(h.key)}</Text>
          </View>
        ))}
      </View>

      <AutoAccept kind="donor" />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    hero: { alignItems: 'center', gap: 12, paddingTop: 6 },
    bolt: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lead: {
      fontFamily: Fonts.semibold,
      fontSize: Type.title,
      lineHeight: 21,
      color: Colors.ink,
      textAlign: 'center',
    },
    how: {
      gap: 12,
      padding: 14,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    howRow: { gap: 10, alignItems: 'flex-start' },
    howIcon: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    howText: {
      flex: 1,
      fontFamily: Fonts.regular,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.muted,
      paddingTop: 5,
    },
  }),
);
