import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatPkPhone, useAuth } from '@/auth/auth';
import { FormScreen } from '@/components/form-screen';
import { PrimaryButton } from '@/components/primary-button';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

export default function VerifyScreen() {
  const { t, text } = useLanguage();
  const { pending, verifyCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  // Opened directly without starting sign up / log in: go back to the start.
  if (!pending) return <Redirect href="/" />;

  const submit = async () => {
    if (code.length !== CODE_LENGTH) {
      setError(t('errCode'));
      return;
    }
    setBusy(true);
    const err = await verifyCode(code);
    setBusy(false);
    if (err) {
      setError(t('errCode'));
      return;
    }
    // Back to the Welcome screen, clearing sign up / code screens from history.
    router.dismissTo('/');
  };

  const digits = Array.from({ length: CODE_LENGTH }, (_, i) => code[i] ?? '');

  return (
    <FormScreen
      title={t('verifyTitle')}
      subtitle={
        <View style={styles.subWrap}>
          <Text style={[styles.sub, text]}>{t('verifySub')}</Text>
          <Text style={[styles.phone, text]}>{formatPkPhone(pending.phone)}</Text>
        </View>
      }
      footer={<PrimaryButton label={t('verify')} onPress={submit} loading={busy} />}>
      {/* One hidden-looking input drives six boxes, so paste and SMS autofill work. */}
      <Pressable accessibilityRole="none" onPress={() => inputRef.current?.focus()} style={styles.boxes}>
        {digits.map((d, i) => (
          <View key={i} style={[styles.box, i === code.length && styles.boxActive, !!error && styles.boxError]}>
            <Text style={styles.digit}>{d}</Text>
          </View>
        ))}
        <TextInput
          ref={inputRef}
          accessibilityLabel={t('verifyTitle')}
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\D/g, '').slice(0, CODE_LENGTH));
            if (error) setError('');
          }}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={CODE_LENGTH}
          autoFocus
          style={styles.hiddenInput}
        />
      </Pressable>
      {error ? <Text style={[styles.error, text]}>{error}</Text> : null}

      <Text style={[styles.demo, text]}>{t('demoCodeNote')}</Text>

      <View style={styles.links}>
        {secondsLeft > 0 ? (
          <Text style={styles.muted}>{t('resendIn', { s: secondsLeft })}</Text>
        ) : (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setSecondsLeft(RESEND_SECONDS)}>
            <Text style={styles.link}>{t('resend')}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.back()}>
          <Text style={styles.link}>{t('changeNumber')}</Text>
        </Pressable>
      </View>
    </FormScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    subWrap: { gap: 2 },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    phone: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink, writingDirection: 'ltr' },
    boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    box: {
      flex: 1,
      height: 56,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxActive: { borderColor: Colors.ink, borderWidth: 2 },
    boxError: { borderColor: Colors.danger },
    digit: { fontFamily: Fonts.extrabold, fontSize: 18, color: Colors.ink },
    hiddenInput: { position: 'absolute', width: '100%', height: '100%', opacity: 0.01 },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    demo: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.primaryDark,
      backgroundColor: Colors.accentSoft,
      padding: 10,
      borderRadius: Radius.sm,
      overflow: 'hidden',
    },
    links: { flexDirection: 'row', justifyContent: 'space-between' },
    muted: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    link: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.ink, textDecorationLine: 'underline' },
  }),
);
