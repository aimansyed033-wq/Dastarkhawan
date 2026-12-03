import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { PopNumber } from '@/components/motion';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { Stepper, Tag, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { createClaim } from '@/data/claims-remote';
import { useFeedPosts } from '@/data/feed';
import { distanceKm, findFood, formatMinutes, nearbyFood, positionOf, type FoodPost } from '@/data/food';
import { useMyLocation } from '@/data/location';
import { useFoodRequest } from '@/data/request';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';
import { successFeel, tapFeel } from '@/lib/haptics';

const MAX_PER_FAMILY = 15;
const PHOTO_HEIGHT = 240;

// One food per page, like the cookie site's "one flavour per scroll": swipe left/right for the
// next food nearby, with "02 / 05" on the photo. The photo grows into place as it slides in.
export default function FoodDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, text, row } = useLanguage();
  const { coords } = useMyLocation();
  const { start, update } = useFoodRequest();
  const remote = useFeedPosts();

  // The foods to swipe through: everything nearby, closest first (always including this one).
  const nearby = nearbyFood(coords, 10, remote).items.map((x) => x.post);
  const opened = findFood(id);
  const foods = opened && !nearby.some((p) => p.id === opened.id) ? [opened, ...nearby] : nearby;
  const firstIndex = Math.max(
    0,
    foods.findIndex((p) => p.id === id),
  );

  const [index, setIndex] = useState(firstIndex);
  const [pageWidth, setPageWidth] = useState(0);
  // 4 to start (a typical family); never more than this food has, see `chosen`.
  const [servings, setServings] = useState(4);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const x = useSharedValue(0);
  const pager = useRef<Animated.ScrollView>(null);
  const drop = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });

  // "One click drops it": a plate falls into the request, the phone buzzes, then we move on.
  const dropped = useAnimatedStyle(() => ({
    opacity: interpolate(drop.value, [0, 0.1, 0.85, 1], [0, 1, 1, 0]),
    transform: [
      { translateY: interpolate(drop.value, [0, 1], [0, 170]) },
      { scale: interpolate(drop.value, [0, 1], [1.2, 0.5]) },
    ],
  }));
  // Open on the food that was tapped (contentOffset alone isn't honoured everywhere).
  useEffect(() => {
    if (pageWidth) pager.current?.scrollTo({ x: firstIndex * pageWidth, animated: false });
    // Only when the page size is first known: later swipes move it themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth]);

  const post = foods[index];
  if (!post) {
    return (
      <Screen>
        <Text style={[styles.sub, text]}>{t('notFound')}</Text>
      </Screen>
    );
  }
  const max = Math.min(MAX_PER_FAMILY, post.servings);
  const chosen = Math.min(servings, max);

  const turnTo = (i: number) => {
    if (i === index || !foods[i]) return;
    tapFeel();
    setIndex(i);
    setServings(4);
    setFailed(false);
  };

  const changeServings = (next: number) => {
    if (next === servings) return;
    tapFeel();
    setServings(next);
  };

  const playDrop = () =>
    new Promise<void>((done) => {
      drop.value = 0;
      drop.value = withTiming(1, { duration: 450 });
      successFeel();
      setTimeout(done, 450);
    });

  const go = async (mode: 'pickup' | 'delivery') => {
    // Food from a real donor: ask them through the database, then wait for their answer.
    // (Rider delivery is still a demo, so only pickup creates a real request.)
    if (post.remote && mode === 'pickup') {
      setBusy(true);
      setFailed(false);
      try {
        const claim = await createClaim(post.id, chosen, post.area.en, undefined, coords);
        start(post.id, chosen, mode);
        update({ remoteId: claim.id, code: claim.code, status: 'new' });
      } catch {
        setFailed(true);
        setBusy(false);
        return;
      }
      setBusy(false);
    } else {
      start(post.id, chosen, mode);
    }
    await playDrop();
    router.push(mode === 'delivery' ? '/delivery' : '/tracking');
  };

  return (
    <Screen
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
          <PrimaryButton label={t('getDelivered')} disabled={busy} onPress={() => go('delivery')} />
          <PrimaryButton label={t('pickupMyself')} variant="outline" loading={busy} onPress={() => go('pickup')} />
        </>
      }>
      <View onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
        {pageWidth ? (
          <Animated.ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentOffset={{ x: firstIndex * pageWidth, y: 0 }}
            onMomentumScrollEnd={(e) => turnTo(Math.round(e.nativeEvent.contentOffset.x / pageWidth))}>
            {foods.map((p, i) => (
              <FoodPage key={p.id} post={p} index={i} total={foods.length} width={pageWidth} x={x} coords={coords} />
            ))}
          </Animated.ScrollView>
        ) : null}
      </View>
      {foods.length > 1 ? <Text style={[styles.swipeHint, text]}>{t('swipeMore')}</Text> : null}

      {/* How much to ask for. With only 1 left there is nothing to choose. */}
      <View style={[shared.card, styles.qty]}>
        <View style={[styles.qtyHead, row]}>
          <View style={styles.qtyText}>
            <Text style={[styles.qtyTitle, text]}>{t('howMany')}</Text>
            <Text style={[styles.sub, text]}>
              {max === 1 ? t('servingsN', { n: 1 }) : t('maxPerFamily', { n: max })}
            </Text>
          </View>
          {max === 1 ? (
            <PopNumber value={1} style={styles.bigCount} />
          ) : (
            <Stepper
              value={chosen}
              minusLabel={t('fewer')}
              plusLabel={t('more')}
              onMinus={() => changeServings(Math.max(1, chosen - 1))}
              onPlus={() => changeServings(Math.min(max, chosen + 1))}
            />
          )}
        </View>
        <Animated.View pointerEvents="none" style={[styles.drop, dropped]}>
          <Ionicons name="restaurant" size={18} color={Colors.onDark} />
        </Animated.View>
      </View>
    </Screen>
  );
}

/** One food: big photo with its number, then the name, donor and facts. */
function FoodPage({
  post,
  index,
  total,
  width,
  x,
  coords,
}: {
  post: FoodPost;
  index: number;
  total: number;
  width: number;
  x: SharedValue<number>;
  coords: ReturnType<typeof useMyLocation>['coords'];
}) {
  const { t, lang, text, row } = useLanguage();
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const zoom = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(x.value, range, [1.25, 1, 1.25], Extrapolation.CLAMP) }],
  }));
  const rise = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, range, [0.2, 1, 0.2], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(x.value, range, [18, 0, 18], Extrapolation.CLAMP) }],
  }));

  const km = distanceKm(coords, positionOf(post, coords));
  const facts: { key: StringKey; value: string }[] = [
    { key: post.servings === 1 ? 'serving1' : 'servings', value: String(post.servings) },
    { key: 'distance', value: t('kmAway', { km: km.toFixed(1) }) },
    { key: 'cooked', value: post.cookedAt },
  ];

  return (
    <View style={[styles.page, { width }]}>
      <View style={styles.photo}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.photoInner, zoom]}>
          {post.photoUrl ? (
            <Image source={{ uri: post.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <>
              <Ionicons name={post.veg ? 'leaf' : 'restaurant'} size={48} color={Colors.ink} />
              <Text style={styles.photoText}>{t('donorPhoto')}</Text>
            </>
          )}
        </Animated.View>
        <View style={styles.number}>
          <Text style={styles.numberBig}>{String(index + 1).padStart(2, '0')}</Text>
          <Text style={styles.numberOf}>/ {String(total).padStart(2, '0')}</Text>
        </View>
        <View style={styles.expiry}>
          <Tag label={t('expiresIn', { t: formatMinutes(post.minutesLeft, lang) })} tone="green" />
        </View>
      </View>

      <Animated.View style={[styles.head, rise]}>
        <Text style={[styles.title, text]}>{post.dish[lang]}</Text>
        {/* The donor's name stays private on the receiver's side (user's rule, 2026-12-01). */}
        {post.verified ? (
          <View style={[styles.donorRow, row]}>
            <Tag label={t('verified')} tone="green" />
          </View>
        ) : null}
      </Animated.View>

      <Animated.View style={[styles.facts, row, rise]}>
        {facts.map((f) => (
          <View key={f.key} style={[shared.card, styles.fact]}>
            <Text style={[styles.factLabel, text]}>{t(f.key)}</Text>
            <Text style={[styles.factValue, text]}>{f.value}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { gap: 14 },
    photo: {
      height: PHOTO_HEIGHT,
      borderRadius: Radius.lg,
      backgroundColor: Colors.primarySoft,
      overflow: 'hidden',
    },
    photoInner: { alignItems: 'center', justifyContent: 'center', gap: 6 },
    number: {
      position: 'absolute',
      top: 12,
      left: 14,
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 4,
      backgroundColor: Colors.surface,
      borderRadius: Radius.sm,
      paddingHorizontal: 10,
      paddingVertical: 2,
    },
    numberBig: { fontFamily: Fonts.extrabold, fontSize: 28, color: Colors.ink },
    numberOf: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    photoText: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.ink },
    expiry: { position: 'absolute', left: 12, bottom: 12 },
    head: { gap: 4 },
    title: { fontFamily: Fonts.extrabold, fontSize: 22, lineHeight: 30, color: Colors.ink },
    donorRow: { alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    sub: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    swipeHint: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted, textAlign: 'center' },
    facts: { gap: 8 },
    fact: { flex: 1, gap: 2, padding: 10 },
    factLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    factValue: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    qty: { gap: 12 },
    qtyHead: { alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    qtyText: { flex: 1, gap: 2 },
    qtyTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    bigCount: { fontFamily: Fonts.extrabold, fontSize: 28, color: Colors.ink },
    drop: {
      position: 'absolute',
      alignSelf: 'center',
      bottom: 8,
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
