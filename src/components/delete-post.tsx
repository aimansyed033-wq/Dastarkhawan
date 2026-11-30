import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { shared } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useDonations, type DonorPost } from '@/data/donations';
import { useLanguage } from '@/i18n/language';

/** "Delete this post" at the bottom of a food post, with a confirm step (it can't be undone). */
export function DeletePost({ post }: { post: DonorPost }) {
  const { t, text, row } = useLanguage();
  const { deletePost } = useDonations();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // People already accepted lose their request too, so say so.
  const accepted = post.requests.some((r) => r.status === 'accepted');

  const remove = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await deletePost(post.id);
      router.dismissTo('/donor');
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  if (!asking) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setAsking(true)} style={[styles.link, row]}>
        <Ionicons name="trash-outline" size={16} color={Colors.danger} />
        <Text style={styles.linkText}>{t('deletePost')}</Text>
      </Pressable>
    );
  }
  return (
    <View style={[shared.card, styles.box]}>
      <Text style={[styles.title, text]}>{t('deletePostConfirm')}</Text>
      <Text style={[styles.sub, text]}>{accepted ? t('deletePostAccepted') : t('deletePostSub')}</Text>
      {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
      <View style={[styles.actions, row]}>
        <View style={styles.flex}>
          <PrimaryButton label={t('cancelLabel')} variant="outline" onPress={() => setAsking(false)} />
        </View>
        <View style={styles.flex}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={remove}
            style={({ pressed }) => [styles.danger, (pressed || busy) && { opacity: 0.8 }]}>
            <Text style={styles.dangerText}>{t('deleteLabel')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    link: { alignSelf: 'center', alignItems: 'center', gap: 6, padding: 8 },
    linkText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.danger },
    box: { gap: 8 },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    actions: { gap: 8, marginTop: 4 },
    flex: { flex: 1 },
    danger: {
      height: 48,
      borderRadius: 12,
      backgroundColor: Colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dangerText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.bg },
  }),
);
