import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';
import { tapFeel } from '@/lib/haptics';
import { markOnboarded } from '@/lib/onboarding';

// "How it works", told by swiping (like the cookie-shop site's "told by the scroll"):
// share → ask → code → someone eats. Shown once, on the first launch.
/** How long each step stays before the next one slides in. */
const AUTO_MS = 3500;

const PAGES: { icon: keyof typeof Ionicons.glyphMap; title: StringKey; body: StringKey }[] = [
  { icon: 'fast-food', title: 'onb1Title', body: 'onb1Body' },
  { icon: 'hand-left', title: 'onb2Title', body: 'onb2Body' },
  { icon: 'keypad', title: 'onb3Title', body: 'onb3Body' },
  { icon: 'heart', title: 'onb4Title', body: 'onb4Body' },
];

export default function OnboardingScreen() {
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const list = useRef<Animated.ScrollView>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });

  // Moves on by itself every few seconds (a swipe or "Next" also works, and restarts the wait).
  useEffect(() => {
    if (last) return;
    const timer = setTimeout(() => {
      list.current?.scrollTo({ x: (page + 1) * width, animated: true });
      setPage(page + 1);
    }, AUTO_MS);
    return () => clearTimeout(timer);
  }, [page, last, width]);

  const finish = async () => {
    await markOnboarded();
    router.replace('/');
  };

  const next = () => {
    tapFeel();
    if (last) return finish();
    list.current?.scrollTo({ x: (page + 1) * width, animated: true });
    setPage(page + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <Text style={styles.counter}>
          {String(page + 1).padStart(2, '0')}
          <Text style={styles.counterOf}> / {String(PAGES.length).padStart(2, '0')}</Text>
        </Text>
        {last ? null : (
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={10}>
            <Text style={styles.skip}>{t('onbSkip')}</Text>
          </Pressable>
        )}
      </View>

      <Animated.ScrollView
        ref={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {PAGES.map((p, i) => (
          <Page key={p.title} index={i} width={width} x={x} icon={p.icon} title={t(p.title)} body={t(p.body)} />
        ))}
      </Animated.ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {PAGES.map((p, i) => (
            <Dot key={p.title} index={i} width={width} x={x} />
          ))}
        </View>
        <PrimaryButton label={last ? t('onbStart') : t('onbNext')} onPress={next} />
      </View>
    </SafeAreaView>
  );
}

/** One step. As it slides in, the picture grows into place and the words rise and fade in. */
function Page({
  index,
  width,
  x,
  icon,
  title,
  body,
}: {
  index: number;
  width: number;
  x: SharedValue<number>;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
}) {
  const { text } = useLanguage();
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const art = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(x.value, range, [0.55, 1, 0.55], Extrapolation.CLAMP) },
      { rotate: `${interpolate(x.value, range, [-12, 0, 12], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const words = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(x.value, range, [30, 0, 30], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={[styles.page, { width }]}>
      <Animated.View style={[styles.art, art]}>
        <Ionicons name={icon} size={84} color={Colors.onDark} />
      </Animated.View>
      <Animated.View style={[styles.words, words]}>
        <Text style={[styles.title, text, styles.center]}>{title}</Text>
        <Text style={[styles.body, text, styles.center]}>{body}</Text>
      </Animated.View>
    </View>
  );
}

function Dot({ index, width, x }: { index: number; width: number; x: SharedValue<number> }) {
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const dot = useAnimatedStyle(() => ({
    width: interpolate(x.value, range, [8, 24, 8], Extrapolation.CLAMP),
    opacity: interpolate(x.value, range, [0.35, 1, 0.35], Extrapolation.CLAMP),
  }));
  return <Animated.View style={[styles.dot, dot]} />;
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
    },
    counter: { fontFamily: Fonts.extrabold, fontSize: 28, color: Colors.ink },
    counterOf: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.muted },
    skip: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32, paddingHorizontal: 28 },
    art: {
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    words: { gap: 10, alignItems: 'center', maxWidth: 420 },
    title: { fontFamily: Fonts.extrabold, fontSize: 24, lineHeight: 32, color: Colors.ink, textAlign: 'center' },
    body: { fontFamily: Fonts.regular, fontSize: Type.title, lineHeight: 21, color: Colors.muted, textAlign: 'center' },
    center: { textAlign: 'center' },
    bottom: { paddingHorizontal: 16, paddingBottom: 16, gap: 18, width: '100%', maxWidth: 520, alignSelf: 'center' },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
    dot: { height: 8, borderRadius: Radius.pill, backgroundColor: Colors.primary },
  }),
);
