import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/back-button';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Standard inner screen: back button + title row, scrolling body, footer pinned at the bottom. */
export function Screen({
  title,
  children,
  footer,
  back = true,
  right,
  brand = false,
  centered = false,
}: {
  title?: string;
  /** Show the app's name in its logo font instead of a title (home screens). */
  brand?: boolean;
  /** Short pages: put the content in the middle of the screen instead of at the top. */
  centered?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  back?: boolean;
  /** Something in the top corner, e.g. the profile button on a home screen. */
  right?: ReactNode;
}) {
  const { t, text, row, isUrdu } = useLanguage();
  return (
    <SafeAreaView style={styles.safe}>
      {back || title || right || brand ? (
        <View style={[styles.header, row]}>
          {back ? <BackButton /> : null}
          {brand ? (
            <Text style={[styles.brand, isUrdu && styles.brandUrdu, text]} numberOfLines={1}>
              {t('appName')}
            </Text>
          ) : title ? (
            <Text style={[styles.title, text]}>{title}</Text>
          ) : (
            <View style={styles.spacer} />
          )}
          {right}
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={[styles.body, centered && styles.bodyCentered]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg },
    header: { alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
    spacer: { flex: 1 },
    title: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    // Same look as the name on the first screen.
    brand: { flex: 1, fontFamily: Fonts.script, fontSize: 32, lineHeight: 42, color: Colors.ink },
    brandUrdu: { fontFamily: Fonts.extrabold, fontSize: 24, lineHeight: 40 },
    body: { paddingHorizontal: 16, paddingBottom: 16, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' },
    bodyCentered: { flexGrow: 1, justifyContent: 'center', paddingVertical: 16 },
    footer: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 12,
      gap: 10,
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
    },
  }),
);
