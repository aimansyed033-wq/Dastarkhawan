import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { currentAddress } from '@/data/location';
import { useLanguage } from '@/i18n/language';

// Profile → Saved address: typed once, then "Share food" starts with it filled in.
export default function SavedAddressScreen() {
  const { t, text, row } = useLanguage();
  const { user, saveExtras } = useAuth();
  const [address, setAddress] = useState(user?.extras?.address ?? '');
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!user) return <Redirect href="/" />;

  const locate = async () => {
    setLocating(true);
    setLocateFailed(false);
    const found = await currentAddress();
    setLocating(false);
    if (found) setAddress(found.address);
    else setLocateFailed(true);
  };

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await saveExtras({ address: address.trim() || undefined });
      router.back();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('savedAddress')}
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
          <PrimaryButton label={t('saveLabel')} loading={busy} onPress={save} />
        </>
      }>
      <Text style={[styles.sub, text]}>{t('savedAddressSub')}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={locate}
        disabled={locating}
        style={({ pressed }) => [styles.gpsBtn, row, pressed && { opacity: 0.85 }]}>
        {locating ? (
          <ActivityIndicator size="small" color={Colors.ink} />
        ) : (
          <Ionicons name="locate" size={18} color={Colors.ink} />
        )}
        <Text style={styles.gpsText}>{locating ? t('locating') : t('useMyLocation')}</Text>
      </Pressable>
      {locateFailed ? <Text style={[styles.error, text]}>{t('locationFailed')}</Text> : null}
      <TextField
        label={t('locationLabel')}
        placeholder={t('locationPlaceholder')}
        value={address}
        onChangeText={setAddress}
        multiline
      />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    gpsBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 44,
      borderRadius: Radius.sm,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.surface,
    },
    gpsText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
