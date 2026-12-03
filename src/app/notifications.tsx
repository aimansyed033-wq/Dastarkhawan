import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { clearInbox, markAllRead, useInbox, type InboxItem } from '@/lib/inbox';

// Menu → Notifications (like inDrive's): every alert the app has shown, newest first.
// New ones have a green dot until you leave this page.
export default function NotificationsScreen() {
  const { t, text, row, lang } = useLanguage();
  const items = useInbox();

  // Seen: clear the dots when leaving.
  useEffect(() => () => markAllRead(), []);

  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const today = items.filter((i) => i.at >= startOfToday);
  const earlier = items.filter((i) => i.at < startOfToday);
  const locale = lang === 'ur' ? 'ur-PK' : 'en-PK';
  const when = (i: InboxItem) =>
    i.at >= startOfToday
      ? new Date(i.at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
      : new Date(i.at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  const section = (title: string, list: InboxItem[]) =>
    list.length ? (
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, text]}>{title}</Text>
        <View style={styles.card}>
          {list.map((i, n) => (
            <View key={i.id} style={[styles.item, row, n > 0 && styles.divider]}>
              <View style={[styles.icon, !i.read && styles.iconNew]}>
                <Ionicons name="notifications" size={18} color={i.read ? Colors.muted : Colors.onDark} />
              </View>
              <View style={styles.flex}>
                <View style={[styles.titleRow, row]}>
                  <Text style={[styles.title, text]} numberOfLines={2}>
                    {i.title}
                  </Text>
                  <Text style={styles.time}>{when(i)}</Text>
                </View>
                <Text style={[styles.body, text]}>{i.body}</Text>
              </View>
              {!i.read ? <View style={styles.dot} /> : null}
            </View>
          ))}
        </View>
      </View>
    ) : null;

  return (
    <Screen
      title={t('notificationsLabel')}
      footer={
        items.length ? <PrimaryButton label={t('inboxClear')} variant="outline" onPress={clearInbox} /> : undefined
      }>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyBell}>
            <Ionicons name="notifications-outline" size={40} color={Colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, text]}>{t('inboxEmpty')}</Text>
          <Text style={[styles.emptySub, text]}>{t('inboxEmptySub')}</Text>
        </View>
      ) : (
        <>
          {section(t('inboxToday'), today)}
          {section(t('inboxEarlier'), earlier)}
        </>
      )}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1, gap: 3 },
    section: { gap: 8 },
    sectionTitle: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    card: {
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      overflow: 'hidden',
    },
    item: { gap: 12, padding: 14, alignItems: 'flex-start' },
    divider: { borderTopWidth: 1, borderTopColor: Colors.line },
    icon: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: Colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconNew: { backgroundColor: Colors.primary },
    titleRow: { gap: 8, alignItems: 'flex-start' },
    title: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    time: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted, paddingTop: 2 },
    body: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginTop: 6 },
    empty: { alignItems: 'center', gap: 10, paddingTop: 60 },
    emptyBell: {
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    emptyTitle: { fontFamily: Fonts.extrabold, fontSize: 18, color: Colors.ink, textAlign: 'center' },
    emptySub: {
      fontFamily: Fonts.regular,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.muted,
      textAlign: 'center',
      maxWidth: 280,
    },
  }),
);
