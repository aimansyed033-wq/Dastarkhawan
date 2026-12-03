import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatPkPhone, useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';
import { useInbox } from '@/lib/inbox';

// The ☰ button in the top corner of every home screen (where the profile button was). It opens a
// menu that slides in from the left, like inDrive's: who you are at the top (tap for your
// profile), then everything you can do, and a big button at the bottom.

type Icon = ComponentProps<typeof Ionicons>['name'];
type Item = { icon: Icon; label: string; href: Href; badge?: string };

/** `riderMode`: a donor using the rider side; the big button then takes them back. */
export function MenuButton({ riderMode = false }: { riderMode?: boolean }) {
  const { t } = useLanguage();
  const [shown, setShown] = useState(false);
  const slide = useSharedValue(1); // 1 = hidden off the left edge, 0 = open
  const unread = useInbox().filter((i) => !i.read).length;

  const open = () => {
    tapFeel();
    setShown(true);
    slide.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
  };
  // Slide out first, then take the menu away.
  const close = () => {
    slide.value = withTiming(1, { duration: 200, easing: Easing.in(Easing.cubic) });
    setTimeout(() => setShown(false), 210);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('menuTitle')}
        hitSlop={6}
        onPress={open}
        style={styles.button}>
        <View style={styles.line} />
        <View style={styles.line} />
        <View style={styles.line} />
        {unread ? <View style={styles.buttonDot} /> : null}
      </Pressable>
      <SideMenu shown={shown} slide={slide} onClose={close} riderMode={riderMode} />
    </>
  );
}

function SideMenu({
  shown,
  slide,
  onClose,
  riderMode,
}: {
  shown: boolean;
  slide: SharedValue<number>;
  onClose: () => void;
  riderMode: boolean;
}) {
  const { t, text, row } = useLanguage();
  const { user, logOut } = useAuth();
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(320, width * 0.82);
  const panel = useAnimatedStyle(() => ({ transform: [{ translateX: -slide.value * panelWidth }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 1 - slide.value }));
  const unread = useInbox().filter((i) => !i.read).length;

  if (!user) return null;
  const role = user.role;

  const go = (href: Href) => {
    tapFeel();
    onClose();
    // After the menu has slid away.
    setTimeout(() => router.push(href), 180);
  };

  const items: Item[] = [
    {
      icon: 'notifications-outline',
      label: t('notificationsLabel'),
      href: '/notifications',
      badge: unread ? (unread > 9 ? '9+' : String(unread)) : undefined,
    },
    ...(role === 'donor' || role === 'receiver'
      ? [{ icon: 'home-outline' as Icon, label: t('savedAddress'), href: '/saved-address' as Href }]
      : []),
    ...(role === 'donor' ? [{ icon: 'water-outline' as Icon, label: t('fundTitle'), href: '/ride-fund' as Href }] : []),
    ...(role === 'spot'
      ? [{ icon: 'business-outline' as Icon, label: t('spotDetails'), href: '/spot-register' as Href }]
      : []),
    // Rider details only on rider accounts; donors just switch with "Rider mode".
    ...(role === 'rider'
      ? [{ icon: 'speedometer-outline' as Icon, label: t('riderDetails'), href: '/rider-details' as Href }]
      : []),
    { icon: 'time-outline', label: t('historyTitle'), href: '/history' },
    { icon: 'chatbox-ellipses-outline', label: t('menuSms'), href: '/sms' },
    { icon: 'settings-outline', label: t('settingsTitle'), href: '/settings' },
    { icon: 'information-circle-outline', label: t('aboutTitle'), href: '/about' },
  ];

  return (
    // Full height on Android too: over the status bar and the bottom navigation bar, so nothing
    // of the screen behind shows above or below the menu.
    <Modal
      visible={shown}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('menuTitle')} />
      </Animated.View>
      <Animated.View style={[styles.panel, { width: panelWidth }, panel]}>
        <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
          {/* Who you are: tap for the full profile */}
          <Pressable
            accessibilityRole="button"
            onPress={() => go('/profile')}
            style={({ pressed }) => [styles.me, row, pressed && { opacity: 0.8 }]}>
            <View style={styles.avatar}>
              {user.photo ? (
                <Image source={{ uri: user.photo }} style={styles.avatarImg} contentFit="cover" />
              ) : (
                <Ionicons name="person" size={26} color={Colors.onDark} />
              )}
            </View>
            <View style={styles.flex}>
              <Text style={[styles.name, text]} numberOfLines={1}>
                {user.name}
              </Text>
              <Text style={[styles.sub, text]} numberOfLines={1}>
                {user.phone ? formatPkPhone(user.phone) : user.email}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.ink} />
          </Pressable>

          <ScrollView contentContainerStyle={styles.items} showsVerticalScrollIndicator={false}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                onPress={() => go(item.href)}
                style={({ pressed }) => [styles.item, row, pressed && styles.itemPressed]}>
                <Ionicons name={item.icon} size={20} color={Colors.ink} />
                <Text style={[styles.itemText, text]}>{item.label}</Text>
                {item.badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                onClose();
                await logOut();
                router.dismissTo('/');
              }}
              style={({ pressed }) => [styles.item, row, pressed && styles.itemPressed]}>
              <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
              <Text style={[styles.itemText, text, { color: Colors.danger }]}>{t('logout')}</Text>
            </Pressable>
          </ScrollView>

          {/* The big button, like inDrive's "Driver mode" */}
          <View style={styles.bottom}>
            {role === 'donor' && riderMode ? (
              <PrimaryButton
                label={t('menuDonorMode')}
                onPress={() => {
                  tapFeel();
                  onClose();
                  setTimeout(() => router.dismissTo('/donor'), 180);
                }}
              />
            ) : role === 'donor' ? (
              <PrimaryButton label={t('menuRiderMode')} onPress={() => go('/rider')} />
            ) : (
              <PrimaryButton label={t('editProfile')} onPress={() => go('/edit-profile')} />
            )}
          </View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    button: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    buttonDot: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: Colors.danger,
      borderWidth: 1.5,
      borderColor: Colors.surface,
    },
    badge: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 6,
      borderRadius: 11,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: Fonts.extrabold, fontSize: 11, color: Colors.onDark },
    line: { width: 18, height: 2, borderRadius: 1, backgroundColor: Colors.ink },
    shade: { backgroundColor: 'rgba(0,0,0,0.4)' },
    // Slides in from the left edge (like inDrive), even though the ☰ button sits on the right.
    panel: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      backgroundColor: Colors.surface,
      borderTopRightRadius: Radius.lg,
      borderBottomRightRadius: Radius.lg,
    },
    me: {
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 18,
      paddingVertical: 18,
      borderBottomWidth: 1,
      borderBottomColor: Colors.line,
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImg: { width: 52, height: 52 },
    name: { fontFamily: Fonts.extrabold, fontSize: 16, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    items: { paddingVertical: 8 },
    item: { alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 15 },
    itemPressed: { backgroundColor: Colors.accentSoft },
    itemText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.ink },
    bottom: { padding: 16, borderTopWidth: 1, borderTopColor: Colors.line },
  }),
);
