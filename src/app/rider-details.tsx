import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth, type Vehicle } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { RiderAvailable } from '@/components/rider-available';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Chip } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const VEHICLES: { key: Vehicle; label: StringKey }[] = [
  { key: 'bike', label: 'vehicleBike' },
  { key: 'cycle', label: 'vehicleCycle' },
  { key: 'foot', label: 'vehicleFoot' },
];

// Profile → Rider details: how they travel, where they usually deliver, available or not.
export default function RiderDetailsScreen() {
  const { t, text, row } = useLanguage();
  const { user, saveExtras } = useAuth();
  const [vehicle, setVehicle] = useState<Vehicle | undefined>(user?.extras?.vehicle);
  const [area, setArea] = useState(user?.extras?.riderArea ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!user) return <Redirect href="/" />;

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await saveExtras({ vehicle, riderArea: area.trim() || undefined });
      router.back();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('riderDetails')}
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
          <PrimaryButton label={t('saveLabel')} loading={busy} onPress={save} />
        </>
      }>
      <RiderAvailable />
      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('vehicleLabel')}</Text>
        <View style={[styles.chips, row]}>
          {VEHICLES.map((v) => (
            <Chip key={v.key} label={t(v.label)} selected={vehicle === v.key} onPress={() => setVehicle(v.key)} />
          ))}
        </View>
      </View>
      <TextField label={t('riderAreaLabel')} placeholder={t('areaPlaceholder')} value={area} onChangeText={setArea} />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    group: { gap: 8 },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    chips: { gap: 8, flexWrap: 'wrap' },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
