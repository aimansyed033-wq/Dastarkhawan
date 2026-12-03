import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { CountUp } from '@/components/motion';
import { Notice } from '@/components/notice';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { giveToRideFund, rideFundSummary, type FundSummary } from '@/data/ride-fund';
import { useLanguage } from '@/i18n/language';
import { successFeel } from '@/lib/haptics';

// The ride fund, drawn as a wallet. Type an amount, press Give, and green coins drop in:
// a few for a small gift, a shower for a big one. Inside, a pile of coins grows with what the
// fund holds. A demo for now (no account number or transaction ID); only donors use the fund.
// The wallet's parts (front view of a leather wallet standing up, open at the top).
const WRAP_W = 290;
const WRAP_H = 236;
const BODY_W = 262;
const BACK_TOP = 46; // the back pocket rises above the front: that gap is the opening
const FRONT_TOP = 80;
const BODY_BOTTOM = 226;
/** Each coin in the pile stands for this many rupees; the pile stops growing at PILE_MAX. */
const RUPEES_PER_COIN = 100;
const PILE_MAX = 36;
const STACK = 6; // coins per stack

export default function RideFundScreen() {
  const { t, text, row } = useLanguage();
  const [fund, setFund] = useState<FundSummary>();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [thanks, setThanks] = useState(0);
  // Each gift drops a new shower of coins (the key restarts it).
  const [shower, setShower] = useState({ key: 0, coins: 0 });

  const load = useCallback(() => {
    rideFundSummary()
      .then(setFund)
      .catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);

  const gift = Number(amount) || 0;
  const pile = Math.min(PILE_MAX, Math.ceil((fund?.available ?? 0) / RUPEES_PER_COIN));

  const give = async () => {
    if (gift < 10) {
      setError(t('fundErrAmount'));
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await giveToRideFund(gift);
      successFeel();
      // More money, more coins: Rs 100 → 4, Rs 1000 → 20, capped at 30.
      setShower((s) => ({ key: s.key + 1, coins: Math.max(4, Math.min(30, Math.round(gift / 50))) }));
      setTimeout(() => setThanks(gift), 1800);
      setAmount('');
      // The pile grows once the coins have landed.
      setTimeout(load, 900);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('fundTitle')}
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
          <PrimaryButton
            label={gift >= 10 ? t('fundGive', { n: gift }) : t('fundGiveEmpty')}
            loading={busy}
            onPress={give}
          />
        </>
      }>
      <Text style={[styles.lead, text]}>{t('fundLead')}</Text>

      {/* The wallet: a stitched leather wallet with a snap strap. Coins fall into the opening
          at the top, and the pile inside peeks out more as the fund grows. */}
      <View style={styles.walletWrap}>
        {/* Back of the pocket */}
        <View style={styles.back}>
          <View style={styles.backStitch} />
        </View>
        {/* The coins inside, rising out of the opening */}
        <CoinPile count={pile} />
        {/* Front of the wallet */}
        <View style={styles.front}>
          <View style={styles.frontStitch} />
          <View style={styles.inside}>
            <Text style={styles.rs}>{t('rsShort')}</Text>
            <CountUp value={fund?.available ?? 0} style={styles.amount} ms={1100} />
            <Text style={styles.walletLabel}>{t('fundAvailable')}</Text>
          </View>
        </View>
        {/* The strap with its snap button */}
        <View style={styles.strap}>
          <View style={styles.strapStitch} />
          <View style={styles.snap}>
            <View style={styles.snapInner} />
          </View>
        </View>
        {shower.coins ? <CoinShower key={shower.key} count={shower.coins} /> : null}
      </View>

      <View style={[styles.stats, row]}>
        <Stat icon="bicycle" value={fund?.rides ?? 0} label={t('fundRides')} />
        <Stat icon="people" value={fund?.givers ?? 0} label={t('fundGivers')} />
        <Stat icon="cash-outline" value={fund?.paid ?? 0} label={t('fundPaid')} />
      </View>

      <View style={[shared.card, styles.giveBox]}>
        <TextField
          label={t('fundHowMuch')}
          prefix={t('rsShort')}
          placeholder="500"
          value={amount}
          onChangeText={(v) => {
            setAmount(v.replace(/\D/g, '').slice(0, 6));
            if (error) setError('');
          }}
          keyboardType="number-pad"
          error={error}
          ltr
        />
      </View>

      <Notice
        visible={thanks > 0}
        title={t('fundThanksTitle')}
        message={t('fundThanks', { n: thanks })}
        onClose={() => setThanks(0)}
      />
    </Screen>
  );
}

/** The coins already in the wallet, in little stacks along the bottom. */
function CoinPile({ count }: { count: number }) {
  const stacks = Math.ceil(count / STACK);
  return (
    <View pointerEvents="none" style={styles.pile}>
      {Array.from({ length: stacks }, (_, s) => (
        <View key={s} style={styles.stack}>
          {Array.from({ length: Math.min(STACK, count - s * STACK) }, (_, c) => (
            <PileCoin key={c} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** One coin lying in the pile; it pops in when it is added. */
function PileCoin() {
  const grow = useSharedValue(0.3);
  useEffect(() => {
    grow.value = withSpring(1, { damping: 9 });
  }, [grow]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));
  return <Animated.View style={[styles.pileCoin, pop]} />;
}

/** Coins dropping from above into the wallet, one after another, at random spots. */
function CoinShower({ count }: { count: number }) {
  // Positions are picked once per shower.
  const [coins] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      x: 40 + Math.random() * (BODY_W - 110),
      // They land in the opening, just above the front of the wallet.
      land: BACK_TOP + 10 + Math.random() * (FRONT_TOP - BACK_TOP),
      delay: i * 70,
      spin: Math.random() > 0.5 ? 1 : -1,
    })),
  );
  return (
    <View pointerEvents="none" style={styles.shower}>
      {coins.map((c, i) => (
        <Coin key={i} {...c} />
      ))}
    </View>
  );
}

function Coin({ x, land, delay, spin }: { x: number; land: number; delay: number; spin: number }) {
  const y = useSharedValue(-90);
  const fade = useSharedValue(1);
  useEffect(() => {
    y.value = withDelay(delay, withTiming(land, { duration: 650, easing: Easing.in(Easing.quad) }));
    // Each coin joins the pile a moment after it lands.
    fade.value = withDelay(delay + 750, withSequence(withTiming(1, { duration: 1 }), withTiming(0, { duration: 350 })));
  }, [y, fade, delay, land]);
  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: y.value }, { rotate: `${(y.value / land) * 360 * spin}deg` }],
  }));
  return (
    <Animated.View style={[styles.coin, { left: x }, style]}>
      <Text style={styles.coinText}>Rs</Text>
    </Animated.View>
  );
}

function Stat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: number; label: string }) {
  const { text } = useLanguage();
  return (
    <View style={[shared.card, styles.stat]}>
      <Ionicons name={icon} size={16} color={Colors.ink} />
      <CountUp value={value} style={styles.statValue} />
      <Text style={[styles.statLabel, text]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const COIN = '#4FA86E'; // a green coin, lighter than the wallet so it stands out

const styles = themed(() =>
  StyleSheet.create({
    lead: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    walletWrap: { alignSelf: 'center', width: WRAP_W, height: WRAP_H },
    back: {
      position: 'absolute',
      left: 0,
      top: BACK_TOP,
      width: BODY_W,
      height: BODY_BOTTOM - BACK_TOP,
      borderRadius: 24,
      backgroundColor: Colors.primaryDark,
    },
    backStitch: {
      position: 'absolute',
      left: 8,
      right: 8,
      top: 7,
      height: 20,
      borderTopWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(255,255,255,0.28)',
    },
    front: {
      position: 'absolute',
      left: 0,
      top: FRONT_TOP,
      width: BODY_W,
      height: BODY_BOTTOM - FRONT_TOP,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
      backgroundColor: Colors.primary,
      // A soft edge where the front meets the opening.
      borderTopWidth: 3,
      borderTopColor: 'rgba(255,255,255,0.14)',
    },
    frontStitch: {
      position: 'absolute',
      left: 8,
      right: 8,
      top: 8,
      bottom: 8,
      borderRadius: 16,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(255,255,255,0.35)',
    },
    inside: { position: 'absolute', left: 22, top: 26, gap: 0 },
    rs: { fontFamily: Fonts.bold, fontSize: 11, color: 'rgba(255,255,255,0.75)' },
    amount: { fontFamily: Fonts.extrabold, fontSize: 32, lineHeight: 38, color: '#FFFFFF' },
    walletLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: 'rgba(255,255,255,0.75)' },
    strap: {
      position: 'absolute',
      right: 0,
      top: FRONT_TOP + 34,
      width: 96,
      height: 60,
      borderTopLeftRadius: 30,
      borderBottomLeftRadius: 30,
      borderTopRightRadius: 8,
      borderBottomRightRadius: 8,
      backgroundColor: Colors.primaryDark,
      justifyContent: 'center',
      paddingLeft: 14,
    },
    strapStitch: {
      position: 'absolute',
      left: 6,
      right: 6,
      top: 6,
      bottom: 6,
      borderTopLeftRadius: 24,
      borderBottomLeftRadius: 24,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(255,255,255,0.3)',
    },
    snap: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: '#E8E2D2',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'rgba(0,0,0,0.15)',
    },
    snapInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#B9B1A0' },
    pile: {
      position: 'absolute',
      left: 26,
      width: BODY_W - 110,
      // The pile stands on a floor hidden behind the front; only its top peeks out.
      top: FRONT_TOP + 30 - 60,
      height: 60,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'flex-end',
      gap: 2,
    },
    stack: { flexDirection: 'column-reverse', alignItems: 'center' },
    pileCoin: {
      width: 30,
      height: 10,
      marginTop: -3,
      borderRadius: 15,
      backgroundColor: COIN,
      borderWidth: 1.5,
      borderColor: '#2A6B43',
    },
    shower: { position: 'absolute', top: 0, left: 0, width: BODY_W, height: WRAP_H },
    coin: {
      position: 'absolute',
      top: 0,
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: COIN,
      borderWidth: 2,
      borderColor: '#2A6B43',
      alignItems: 'center',
      justifyContent: 'center',
    },
    coinText: { fontFamily: Fonts.extrabold, fontSize: 8, color: '#FFFFFF' },
    stats: { gap: 8 },
    stat: { flex: 1, flexBasis: 0, minWidth: 0, gap: 2, padding: 10 },
    statValue: { fontFamily: Fonts.extrabold, fontSize: 22, lineHeight: 28, color: Colors.ink },
    statLabel: { fontFamily: Fonts.semibold, fontSize: 11, color: Colors.muted },
    giveBox: { gap: 12, borderRadius: Radius.md },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
