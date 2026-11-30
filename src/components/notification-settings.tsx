import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { askNotifyPermission, notify, notifyAllowed, notifyPref, notifySupported, setNotifyPref } from '@/lib/notify';

/** Settings → Notifications: one switch, plus a test alert so people can see it works. */
export function NotificationSettings() {
  const { t, text, row } = useLanguage();
  const [on, setOn] = useState(false);
  const [denied, setDenied] = useState(false);

  // Show the saved choice (and whether the phone blocks alerts).
  useEffect(() => {
    if (!notifySupported) return;
    Promise.all([notifyPref(), notifyAllowed()])
      .then(([pref, allowed]) => setOn(pref && allowed))
      .catch(() => {});
  }, []);

  if (!notifySupported) return null;

  const toggle = async (next: boolean) => {
    setDenied(false);
    if (next) {
      const allowed = await askNotifyPermission();
      if (!allowed) {
        setDenied(true);
        setOn(false);
        return;
      }
    }
    await setNotifyPref(next);
    setOn(next);
  };

  return (
    <View style={styles.group}>
      <Text style={[styles.label, text]}>{t('notificationsLabel')}</Text>
      <View style={[shared.card, styles.box]}>
        <View style={[styles.switchRow, row]}>
          <View style={styles.flex}>
            <Text style={[styles.title, text]}>{on ? t('notifyOn') : t('notifyOff')}</Text>
            <Text style={[styles.sub, text]}>{t('notifySub')}</Text>
          </View>
          <Switch
            accessibilityLabel={t('notificationsLabel')}
            value={on}
            onValueChange={toggle}
            trackColor={{ true: Colors.primary, false: Colors.line }}
            thumbColor={Colors.surface}
          />
        </View>
        {denied ? <Text style={[styles.error, text]}>{t('notifyDenied')}</Text> : null}
        {on ? (
          <PrimaryButton
            label={t('notifyTest')}
            variant="outline"
            onPress={() => notify(t('notifyTestTitle'), t('notifyTestBody'))}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    group: { gap: 8 },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    box: { gap: 12 },
    switchRow: { alignItems: 'center', gap: 12 },
    flex: { flex: 1, gap: 3 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
