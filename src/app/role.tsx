import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ROLE_HOME, useAuth, type Role } from '@/auth/auth';
import { RoleCard } from '@/components/role-card';
import { Screen } from '@/components/screen';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

// Asked once, right after sign up: which side of the app is this account?
// After this the app always opens on that side (like Foodpanda keeps customers and
// restaurants apart). Donors can still volunteer as riders from their profile.
export default function ChooseRoleScreen() {
  const { t } = useLanguage();
  const { user, setRole } = useAuth();

  if (!user) return <Redirect href="/" />;

  const choose = async (role: Role) => {
    try {
      await setRole(role);
      router.replace(ROLE_HOME[role]);
    } catch {
      // Not saved (no internet): stay here so they can tap again.
    }
  };

  return (
    <Screen back={false} centered>
      <View style={styles.head}>
        <Text style={styles.greeting}>{t('greeting', { name: user.name })}</Text>
        <Text style={styles.title}>{t('chooseRoleTitle')}</Text>
      </View>
      <RoleCard
        variant="dark"
        title={t('getFood')}
        subtitle={t('getFoodSub')}
        icon="location"
        iconBg={Colors.primarySoft}
        iconColor={Colors.ink}
        onPress={() => choose('receiver')}
      />
      <RoleCard
        title={t('shareFood')}
        subtitle={t('shareFoodSub')}
        icon="fast-food-outline"
        iconBg={Colors.primarySoft}
        iconColor={Colors.ink}
        onPress={() => choose('donor')}
      />
      <RoleCard
        title={t('deliver')}
        subtitle={t('deliverSub')}
        icon="bicycle"
        iconBg={Colors.accentSoft}
        iconColor={Colors.ink}
        onPress={() => choose('rider')}
      />
      <RoleCard
        title={t('foodSpot')}
        subtitle={t('foodSpotSub')}
        icon="business-outline"
        iconBg={Colors.accentSoft}
        iconColor={Colors.ink}
        onPress={() => choose('spot')}
      />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: { gap: 8, marginBottom: 8, alignItems: 'center' },
    greeting: { fontFamily: Fonts.extrabold, fontSize: 20, color: Colors.ink, textAlign: 'center' },
    title: { fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.muted, textAlign: 'center' },
  }),
);
