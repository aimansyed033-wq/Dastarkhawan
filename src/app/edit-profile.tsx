import { Redirect, router } from 'expo-router';

import { useAuth } from '@/auth/auth';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { useLanguage } from '@/i18n/language';

// Profile → Edit profile: change photo, name and mobile number.
export default function EditProfileScreen() {
  const { t } = useLanguage();
  const { user } = useAuth();

  if (!user) return <Redirect href="/" />;

  return (
    <Screen title={t('editProfile')}>
      <ProfileForm submitLabel={t('saveLabel')} onSaved={() => router.back()} />
    </Screen>
  );
}
