import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackButton } from '@/components/back-button';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

type Props = {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Pinned under the form: main button + link. */
  footer: ReactNode;
  /** Title in the middle and the form a little lower (phone sign up). */
  centered?: boolean;
};

/** Shared layout for sign up / log in / code screens: back button, name, title, form, footer. */
export function FormScreen({ title, subtitle, children, footer, centered = false }: Props) {
  const { t, text, isUrdu } = useLanguage();
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <BackButton />
          <Text style={[styles.brand, isUrdu && styles.brandUrdu]} numberOfLines={1} adjustsFontSizeToFit>
            {t('appName')}
          </Text>
          <View style={[styles.head, centered && styles.headCentered]}>
            <Text style={[styles.title, text, centered && styles.titleCentered]}>{title}</Text>
            {typeof subtitle === 'string' ? <Text style={[styles.subtitle, text]}>{subtitle}</Text> : subtitle}
          </View>
          <View style={styles.form}>{children}</View>
          <View style={styles.footer}>{footer}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg },
    flex: { flex: 1 },
    content: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
      gap: 18,
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
    },
    brand: {
      marginTop: 8,
      fontFamily: Fonts.script,
      fontSize: 38,
      lineHeight: 48,
      color: Colors.ink,
      textAlign: 'center',
    },
    brandUrdu: { fontFamily: Fonts.extrabold, fontSize: 30, lineHeight: 48 },
    head: { gap: 4 },
    // Title in the middle, the form a little further below the name.
    headCentered: { marginTop: 28 },
    titleCentered: { textAlign: 'center' },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    subtitle: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    form: { gap: 14 },
    footer: { marginTop: 'auto', gap: 12 },
  }),
);
