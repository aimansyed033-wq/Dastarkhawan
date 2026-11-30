import { Screen } from '@/components/screen';
import { SmsExplainer } from '@/components/sms-explainer';
import { useLanguage } from '@/i18n/language';

// For people with a keypad phone and no internet: where to send the SMS and what happens next.
export default function SmsDemoScreen() {
  const { t } = useLanguage();
  return (
    <Screen title={t('smsTitle')}>
      <SmsExplainer />
    </Screen>
  );
}
