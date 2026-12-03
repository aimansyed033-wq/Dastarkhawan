import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { Chip } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';

// Auto-accept, like inDrive's: switch it on, pick a distance, and anything that comes from
// within that many km is accepted by itself. Donors: requests for their food. Riders: jobs
// whose pickup is that close. Saved on the account, works while the app is open.

const KMS = [1, 2, 3, 5] as const;

export function AutoAccept({ kind }: { kind: 'donor' | 'rider' }) {
  const { t, text, row } = useLanguage();
  const { user, saveExtras } = useAuth();
  const [failed, setFailed] = useState(false);
  const field = kind === 'donor' ? 'autoAcceptKm' : 'riderAutoKm';
  const km = user?.extras?.[field] ?? 0;
  const on = km > 0;

  const save = async (next: number) => {
    tapFeel();
    setFailed(false);
    try {
      await saveExtras({ [field]: next });
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={[styles.card, on && styles.cardOn]}>
      <View style={[styles.head, row]}>
        <View style={[styles.icon, on && styles.iconOn]}>
          <Ionicons name="flash" size={18} color={on ? Colors.onDark : Colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.title, text]}>{t('autoTitle')}</Text>
          <Text style={[styles.sub, text]}>
            {on
              ? t(kind === 'donor' ? 'autoOnDonor' : 'autoOnRider', { km })
              : t(kind === 'donor' ? 'autoOffDonor' : 'autoOffRider')}
          </Text>
        </View>
        <Switch
          accessibilityLabel={t('autoTitle')}
          value={on}
          onValueChange={(v) => save(v ? 2 : 0)}
          trackColor={{ true: Colors.primary, false: Colors.line }}
          thumbColor={Colors.surface}
        />
      </View>
      {on ? (
        <View style={[styles.chips, row]}>
          {KMS.map((k) => (
            <Chip key={k} label={t('withinKm', { km: k })} selected={km === k} onPress={() => save(k)} />
          ))}
        </View>
      ) : null}
      {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      gap: 12,
      padding: 14,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
    },
    cardOn: { borderColor: Colors.primary, borderWidth: 1.5 },
    head: { alignItems: 'center', gap: 12 },
    icon: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconOn: { backgroundColor: Colors.primary },
    flex: { flex: 1, gap: 2 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 17, color: Colors.muted },
    chips: { gap: 8, flexWrap: 'wrap' },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
