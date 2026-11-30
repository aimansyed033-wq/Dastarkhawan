import { Redirect, router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { ROLE_HOME, useAuth } from '@/auth/auth';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

// Right after "Continue with Google" (like inDrive): name and email come filled in from
// Google, the photo can be changed, and the mobile number is asked once. Then pick a side.
export default function ConfirmProfileScreen() {
  const { t, text } = useLanguage();
  const { user } = useAuth();

  if (!user) return <Redirect href="/" />;

  return (
    <Screen back={false} title={t('confirmTitle')}>
      <Text style={[styles.sub, text]}>{t('confirmSub')}</Text>
      <ProfileForm
        submitLabel={t('continueLabel')}
        // Read the role from the account as it is now (it may already have one from another phone).
        onSaved={() => router.replace(user.role ? ROLE_HOME[user.role] : '/role')}
      />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
  }),
);
