import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

// Temporary placeholder until each flow's real screens are built.
export function ComingSoon({ titleKey, descKey }: { titleKey: StringKey; descKey: StringKey }) {
  const { t, text, row, isUrdu } = useLanguage();
  return (
    <SafeAreaView style={styles.safe}>
      <View style={row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.back}>
          <Ionicons name={isUrdu ? 'chevron-forward' : 'chevron-back'} size={22} color={Colors.ink} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, text]}>{t(titleKey)}</Text>
        <Text style={[styles.desc, text]}>{t(descKey)}</Text>
        <View style={row}>
          <Text style={styles.tag}>{t('comingNext')}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg, padding: 20 },
    back: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { flex: 1, justifyContent: 'center', gap: 10 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    desc: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    tag: {
      marginTop: 6,
      fontFamily: Fonts.bold,
      fontSize: Type.body,
      color: Colors.primaryDark,
      backgroundColor: Colors.primarySoft,
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: Radius.pill,
      overflow: 'hidden',
    },
  }),
);
