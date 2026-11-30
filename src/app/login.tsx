import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { normalizePkPhone, useAuth } from '@/auth/auth';
import { FormScreen } from '@/components/form-screen';
import { GoogleButton } from '@/components/google-button';
import { OrLine, PhoneAuthForm } from '@/components/phone-auth';
import { PrimaryButton } from '@/components/primary-button';
import { SwitchLink } from '@/components/switch-link';
import { TextField } from '@/components/text-field';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

export default function LogInScreen() {
  const { t } = useLanguage();
  const { startLogIn, mode, signInWithGoogle } = useAuth();
  const [googleFailed, setGoogleFailed] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [busy, setBusy] = useState(false);

  const signUpLink = <SwitchLink prompt={t('noAccount')} action={t('signup')} onPress={() => router.dismissTo('/')} />;

  // Real accounts: the same Google account logs back in; the app then opens on its own side.
  if (mode === 'google') {
    const google = async () => {
      setGoogleFailed(false);
      setBusy(true);
      const result = await signInWithGoogle();
      setBusy(false);
      if (result === 'error') setGoogleFailed(true);
      else if (result === 'ok') router.dismissTo('/');
    };
    return (
      <FormScreen title={t('loginTitle')} footer={signUpLink}>
        <GoogleButton onPress={google} busy={busy} />
        {googleFailed ? <Text style={styles.error}>{t('errGoogle')}</Text> : null}
        <OrLine />
        <PhoneAuthForm kind="login" />
      </FormScreen>
    );
  }

  const submit = async () => {
    const normalized = normalizePkPhone(phone);
    if (!normalized) {
      setPhoneError(t('errPhone'));
      return;
    }
    setBusy(true);
    const err = await startLogIn(normalized);
    setBusy(false);
    if (err === 'noAccount') {
      setPhoneError(t('errNoAccount'));
      return;
    }
    router.push('/verify');
  };

  return (
    <FormScreen
      title={t('loginTitle')}
      subtitle={t('loginSub')}
      footer={
        <>
          <PrimaryButton label={t('login')} onPress={submit} loading={busy} />
          {signUpLink}
        </>
      }>
      <TextField
        label={t('phone')}
        prefix="+92"
        ltr
        placeholder="300 1234567"
        value={phone}
        onChangeText={(v) => {
          setPhone(v);
          if (phoneError) setPhoneError('');
        }}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={14}
        returnKeyType="done"
        onSubmitEditing={submit}
        error={phoneError}
      />
    </FormScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    error: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      color: Colors.danger,
      textAlign: 'center',
    },
  }),
);
