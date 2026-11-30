import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, router, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatPkPhone, useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

const ROLE_LABEL: Record<string, StringKey> = {
  receiver: 'getFood',
  donor: 'shareFood',
  rider: 'deliver',
  spot: 'foodSpot',
};

// Profile (same on all three sides): photo, name, mobile, side → Edit profile, Saved address,
// Rider details (riders and volunteering donors), Settings, About, SMS help, Log out.
// Donors (who can afford to give) may also volunteer as riders; receivers are not asked to.
export default function ProfileScreen() {
  const { t, text, row } = useLanguage();
  const { user, logOut } = useAuth();

  if (!user) return <Redirect href="/" />;

  return (
    <Screen
      title={t('profileTitle')}
      footer={
        <PrimaryButton
          label={t('logout')}
          variant="outline"
          onPress={async () => {
            await logOut();
            router.dismissTo('/');
          }}
        />
      }>
      <View style={[shared.card, styles.me, row]}>
        <View style={styles.avatar}>
          {user.photo ? (
            <Image source={{ uri: user.photo }} style={styles.avatarImg} contentFit="cover" />
          ) : (
            <Text style={styles.initial}>{(user.name[0] ?? '?').toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.flex}>
          <Text style={[styles.name, text]}>{user.name}</Text>
          <Text style={styles.sub}>{user.phone ? formatPkPhone(user.phone) : user.email}</Text>
          {user.role ? <Text style={[styles.sub, text]}>{t(ROLE_LABEL[user.role])}</Text> : null}
        </View>
      </View>

      <MenuRow icon="create-outline" label={t('editProfile')} href="/edit-profile" />
      {user.role === 'donor' ? (
        <MenuRow icon="bicycle" label={t('volunteerAsRider')} sub={t('volunteerAsRiderSub')} href="/rider" highlight />
      ) : null}
      {user.role === 'donor' || user.role === 'receiver' ? (
        <MenuRow
          icon="home-outline"
          label={t('savedAddress')}
          sub={user.extras?.address || undefined}
          href="/saved-address"
        />
      ) : null}
      {user.role === 'spot' ? <MenuRow icon="business-outline" label={t('spotDetails')} href="/spot-register" /> : null}
      {user.role === 'rider' || user.role === 'donor' ? (
        <MenuRow
          icon="speedometer-outline"
          label={t('riderDetails')}
          sub={t('riderDetailsSub')}
          href="/rider-details"
        />
      ) : null}
      <MenuRow icon="time-outline" label={t('historyTitle')} href="/history" />
      <MenuRow icon="settings-outline" label={t('settingsTitle')} href="/settings" />
      <MenuRow icon="information-circle-outline" label={t('aboutTitle')} href="/about" />

      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/sms')} style={[styles.link, row]}>
        <Ionicons name="chatbox-ellipses-outline" size={15} color={Colors.muted} />
        <Text style={styles.linkText}>{t('smsHomeLink')}</Text>
      </Pressable>
    </Screen>
  );
}

function MenuRow({
  icon,
  label,
  sub,
  href,
  highlight,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  sub?: string;
  href: Href;
  highlight?: boolean;
}) {
  const { text, row, isUrdu } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href)}
      style={({ pressed }) => [
        shared.card,
        styles.menu,
        row,
        highlight && styles.highlight,
        pressed && { opacity: 0.85 },
      ]}>
      <Ionicons name={icon} size={20} color={Colors.ink} />
      <View style={styles.flex}>
        <Text style={[styles.menuLabel, text]}>{label}</Text>
        {sub ? <Text style={[styles.sub, text]}>{sub}</Text> : null}
      </View>
      <Ionicons name={isUrdu ? 'chevron-back' : 'chevron-forward'} size={18} color={Colors.muted} />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1, gap: 3 },
    me: { alignItems: 'center', gap: 12 },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImg: { width: 56, height: 56 },
    initial: { fontFamily: Fonts.extrabold, fontSize: 22, color: Colors.ink },
    name: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    menu: { alignItems: 'center', gap: 12 },
    menuLabel: { fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.ink },
    highlight: { borderColor: Colors.ink, borderRadius: Radius.md },
    link: { alignItems: 'center', gap: 6, alignSelf: 'center', padding: 6 },
    linkText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted, textDecorationLine: 'underline' },
  }),
);
