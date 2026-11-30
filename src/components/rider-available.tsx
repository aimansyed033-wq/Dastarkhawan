import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** "Available now" switch for riders. Off = on a break: no jobs listed, no job alerts. */
export function RiderAvailable() {
  const { t, text, row } = useLanguage();
  const { user, saveExtras } = useAuth();
  const [failed, setFailed] = useState(false);
  const available = user?.extras?.available !== false;

  const toggle = async (on: boolean) => {
    setFailed(false);
    try {
      await saveExtras({ available: on });
    } catch {
      setFailed(true);
    }
  };

  return (
    <View style={[shared.card, styles.box]}>
      <View style={[styles.row, row]}>
        <View style={styles.flex}>
          <Text style={[styles.title, text]}>{t('riderAvailable')}</Text>
          {available ? <Text style={[styles.sub, text]}>{t('availableOnSub')}</Text> : null}
        </View>
        <Switch
          value={available}
          onValueChange={toggle}
          accessibilityLabel={t('riderAvailable')}
          trackColor={{ true: Colors.primary, false: Colors.line }}
          thumbColor={Colors.surface}
        />
      </View>
      {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: { gap: 6 },
    row: { alignItems: 'center', gap: 10 },
    flex: { flex: 1, gap: 2 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
