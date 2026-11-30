import { router } from 'expo-router';

import { FormScreen } from '@/components/form-screen';
import { PhoneAuthForm } from '@/components/phone-auth';
import { SwitchLink } from '@/components/switch-link';
import { useLanguage } from '@/i18n/language';

// First screen → "Continue with phone number": name + mobile number (no SMS code, no PIN).
// Next: pick a side.
export default function PhoneSignUpScreen() {
  const { t } = useLanguage();
  return (
    <FormScreen
      title={t('continuePhone')}
      centered
      footer={<SwitchLink prompt={t('haveAccount')} action={t('login')} onPress={() => router.replace('/login')} />}>
      <PhoneAuthForm kind="signup" />
    </FormScreen>
  );
}
