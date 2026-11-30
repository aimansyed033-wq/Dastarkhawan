import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { normalizePkPhone, useAuth, type PhoneError } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const ERROR_TEXT: Record<PhoneError, StringKey> = {
  phoneTaken: 'errPhoneTaken',
  noPhoneAccount: 'errNoPhoneAccount',
  notSwitchedOn: 'errPhoneOff',
  offline: 'errOffline',
};

/** "Continue with phone number" button for the first screen. */
export function PhoneButton({ onPress }: { onPress: () => void }) {
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.phoneBtn, pressed && { opacity: 0.85 }]}>
      <Ionicons name="call-outline" size={18} color={Colors.ink} />
      <Text style={styles.phoneBtnText}>{t('continuePhone')}</Text>
    </Pressable>
  );
}

/** ——— or ——— between the two ways in. */
export function OrLine() {
  const { t } = useLanguage();
  return (
    <View style={styles.orRow}>
      <View style={styles.orLine} />
      <Text style={styles.orText}>{t('orLabel')}</Text>
      <View style={styles.orLine} />
    </View>
  );
}

/**
 * "signup": full name + mobile number. "login": mobile number.
 * No SMS code and no PIN. On success the first screen sends the person on to their side.
 */
export function PhoneAuthForm({ kind }: { kind: 'signup' | 'login' }) {
  const { t, text } = useLanguage();
  const { phoneSignUp, phoneLogIn } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const cleanName = name.trim();
    const normalized = normalizePkPhone(phone);
    const nameOk = kind === 'login' || cleanName.length >= 2;
    setNameError(nameOk ? '' : t('errName'));
    setPhoneError(normalized ? '' : t('errPhone'));
    setFormError('');
    if (!nameOk || !normalized) return;
    setBusy(true);
    const err = kind === 'signup' ? await phoneSignUp(cleanName, normalized) : await phoneLogIn(normalized);
    setBusy(false);
    if (err === 'phoneTaken') setPhoneError(t('errPhoneTaken'));
    else if (err) setFormError(t(ERROR_TEXT[err]));
    else router.dismissTo('/');
  };

  return (
    <View style={styles.form}>
      {kind === 'signup' ? (
        <TextField
          label={t('fullName')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (nameError) setNameError('');
          }}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          error={nameError}
        />
      ) : null}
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
      {formError ? <Text style={[styles.error, text]}>{formError}</Text> : null}
      <PrimaryButton label={kind === 'signup' ? t('continueLabel') : t('login')} onPress={submit} loading={busy} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    phoneBtn: {
      height: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      borderRadius: Radius.sm,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.surface,
    },
    phoneBtnText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    orLine: { flex: 1, height: 1, backgroundColor: Colors.line },
    orText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    form: { gap: 12 },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
