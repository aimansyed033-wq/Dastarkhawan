import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HubSearch } from '@/components/hub-search';
import { PrimaryButton } from '@/components/primary-button';
import { ProfileButton } from '@/components/profile-button';
import { Screen } from '@/components/screen';
import { Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { servingsHandedOver, useDonations } from '@/data/donations';
import { useLanguage } from '@/i18n/language';

// Donor home: the food this phone has posted, and a button to post more.
export default function DonorHomeScreen() {
  const { t, text, row } = useLanguage();
  const { posts } = useDonations();
  const fed = servingsHandedOver(posts);

  return (
    <Screen
      brand
      // The donor's home: no back button, profile in the corner.
      back={false}
      right={<ProfileButton />}
      footer={<PrimaryButton label={t('postFood')} onPress={() => router.push('/donor/new')} />}>
      {/* Search Food hubs (NGOs, langars); matches show while typing. */}
      <HubSearch />
      {posts.length === 0 ? (
        <View style={[shared.card, styles.empty]}>
          <View style={styles.emptyIcon}>
            <Ionicons name="fast-food-outline" size={28} color={Colors.ink} />
          </View>
          <Text style={[styles.emptyText, text]}>{t('donorEmpty')}</Text>
        </View>
      ) : (
        <>
          {fed > 0 ? (
            <View style={[styles.impact, row]}>
              <Ionicons name="heart" size={18} color={Colors.onDark} />
              <Text style={[styles.impactText, text]}>{t('fedSoFar', { n: fed })}</Text>
            </View>
          ) : null}
          <Text style={[styles.section, text]}>{t('myPosts')}</Text>
          {posts.map((p) => {
            const fresh = p.requests.filter((r) => r.status === 'new').length;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/donor/[id]', params: { id: p.id } })}
                style={({ pressed }) => [shared.card, styles.post, row, pressed && { opacity: 0.85 }]}>
                {p.photoUri ? (
                  <Image source={{ uri: p.photoUri }} style={styles.thumb} contentFit="cover" />
                ) : (
                  <View style={[styles.thumb, styles.thumbEmpty]}>
                    <Ionicons name={p.veg ? 'leaf' : 'restaurant'} size={20} color={Colors.ink} />
                  </View>
                )}
                <View style={styles.postBody}>
                  <Text style={[styles.postTitle, text]} numberOfLines={1}>
                    {p.dish}
                  </Text>
                  <Text style={[styles.postSub, text]}>
                    {t('servingsLeftOf', { left: p.remaining, total: p.servings })} · {p.area}
                  </Text>
                  {fresh ? (
                    <View style={row}>
                      <Tag label={t('newRequestsN', { n: fresh })} tone="green" />
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    empty: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 18, marginTop: 12 },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: Radius.md,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      lineHeight: 18,
      color: Colors.muted,
      textAlign: 'center',
    },
    impact: {
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: Radius.md,
      backgroundColor: Colors.primary,
    },
    impactText: { flex: 1, fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.onDark },
    section: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    post: { alignItems: 'center', gap: 12 },
    thumb: { width: 54, height: 54, borderRadius: Radius.sm },
    thumbEmpty: { backgroundColor: Colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    postBody: { flex: 1, gap: 4 },
    postTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    postSub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
  }),
);
