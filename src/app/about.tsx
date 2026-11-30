import Constants from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/screen';
import { shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const TERMS: StringKey[] = ['rule1', 'rule2', 'rule3', 'rule4', 'rule5', 'rule6', 'rule7'];

// Profile → About: what the app is, its version, and the simple rules everyone agrees to.
export default function AboutScreen() {
  const { t, text, row, isUrdu } = useLanguage();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen title={t('aboutTitle')}>
      <View style={[shared.card, styles.head]}>
        <Text style={[styles.brand, isUrdu && styles.brandUrdu]}>{t('appName')}</Text>
        <Text style={styles.version}>{t('versionN', { v: version })}</Text>
        <Text style={[styles.body, styles.center]}>{t('aboutBody')}</Text>
      </View>

      <Text style={[styles.section, text]}>{t('termsTitle')}</Text>
      <View style={[shared.card, styles.terms]}>
        {TERMS.map((k) => (
          <View key={k} style={[styles.bullet, row]}>
            <Text style={styles.dot}>•</Text>
            <Text style={[styles.body, styles.flex, text]}>{t(k)}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: { alignItems: 'center', gap: 4, paddingVertical: 18 },
    brand: { fontFamily: Fonts.script, fontSize: 36, lineHeight: 46, color: Colors.ink },
    brandUrdu: { fontFamily: Fonts.extrabold, fontSize: 28, lineHeight: 44 },
    version: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    center: { textAlign: 'center', marginTop: 6 },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    terms: { gap: 10 },
    body: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 19, color: Colors.ink },
    bullet: { gap: 8, alignItems: 'flex-start' },
    dot: { fontFamily: Fonts.bold, fontSize: Type.body, lineHeight: 19, color: Colors.ink },
    flex: { flex: 1 },
  }),
);
