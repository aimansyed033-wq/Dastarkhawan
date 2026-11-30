import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { NotificationSettings } from '@/components/notification-settings';
import { Screen } from '@/components/screen';
import { Chip, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { useTheme } from '@/theme/theme';

// Settings: language, appearance (light / dark), notifications, and deleting the account
// (asked twice, since it cannot be undone). Later (see the project notes): passkey.
export default function SettingsScreen() {
  const { t, text, row, lang, setLang } = useLanguage();
  const { user, deleteAccount } = useAuth();
  const { appearance, setAppearance } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);

  if (!user) return <Redirect href="/" />;

  const remove = async () => {
    setDeleteError(false);
    setDeleting(true);
    try {
      await deleteAccount();
      router.dismissTo('/');
    } catch {
      setDeleteError(true);
      setDeleting(false);
    }
  };

  return (
    <Screen title={t('settingsTitle')}>
      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('languageLabel')}</Text>
        <View style={[styles.chips, row]}>
          <Chip label="English" selected={lang === 'en'} onPress={() => setLang('en')} />
          <Chip label="اردو" selected={lang === 'ur'} onPress={() => setLang('ur')} />
        </View>
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('appearanceLabel')}</Text>
        <View style={[styles.chips, row]}>
          <Chip label={t('themeSystem')} selected={appearance === 'system'} onPress={() => setAppearance('system')} />
          <Chip label={t('themeLight')} selected={appearance === 'light'} onPress={() => setAppearance('light')} />
          <Chip label={t('themeDark')} selected={appearance === 'dark'} onPress={() => setAppearance('dark')} />
        </View>
      </View>

      <NotificationSettings />

      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('accountLabel')}</Text>
        {confirming ? (
          <View style={[shared.card, styles.confirm]}>
            <Text style={[styles.confirmText, text]}>{t('deleteAccountSub')}</Text>
            {deleteError ? <Text style={[styles.error, text]}>{t('errDelete')}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={deleting}
              onPress={remove}
              style={({ pressed }) => [styles.deleteBtn, (pressed || deleting) && { opacity: 0.7 }]}>
              <Text style={styles.deleteBtnText}>{t('deleteConfirm')}</Text>
            </Pressable>
            <PrimaryButton label={t('cancelLabel')} variant="outline" onPress={() => setConfirming(false)} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setConfirming(true)}
            style={({ pressed }) => [shared.card, styles.rowItem, row, pressed && { opacity: 0.85 }]}>
            <Ionicons name="trash-outline" size={20} color={Colors.danger} />
            <Text style={[styles.deleteText, text]}>{t('deleteAccount')}</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    group: { gap: 8 },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    chips: { gap: 8 },
    rowItem: { alignItems: 'center', gap: 12 },
    deleteText: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.danger },
    confirm: { gap: 12, borderColor: Colors.danger },
    confirmText: { fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    deleteBtn: {
      height: 48,
      borderRadius: Radius.sm,
      backgroundColor: Colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteBtnText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.bg },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
