import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { SHORT_CODE } from '@/data/sms';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';

// A short "how it works" animation for the SMS feature, like the clips apps show when
// they launch something new. It follows the real SMS flow, so nobody is left wondering
// what to do next. Plays by itself and loops:
//  1. keypad phone types Ichhra (just the area)  2. sent to 8040, Dastarkhawan looks for food
//  3. a list of nearby food comes back  4. they reply 1; the donor gets an alert
//  5. donor taps Accept  6. address + code come back by SMS  7. collect the food

const STEP_MS = 3000;
const STEPS: StringKey[] = [
  'explainerStep1',
  'explainerStep2',
  'explainerStep3',
  'explainerStep4',
  'explainerStep5',
  'explainerStep6',
  'explainerStep7',
];
const REQUEST = 'Ichhra';
// The keypad screen is small: show the first food in full rather than a cut-off list.
const LIST = '1) Biryani\n5 logon ke liye\nIchhra, 1 km\n2) Daal roti…';
const REPLY = 'Pata:\nGali 3, Ichhra\nCode: 4821';

export function SmsExplainer() {
  const { t, text, row } = useLanguage();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [typed, setTyped] = useState(0);
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  // One value per moving thing (kept in state, created once).
  const envelope = useState(() => new Animated.Value(0))[0]; // 0 = keypad phone, 1 = app, 2 = donor phone
  const envelopeOpacity = useState(() => new Animated.Value(0))[0];
  const notif = useState(() => new Animated.Value(0))[0]; // 0 hidden, 1 shown
  const tap = useState(() => new Animated.Value(1))[0]; // Accept button press
  const pop = useState(() => new Animated.Value(0))[0]; // "Here you go!"

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => {});
  }, []);

  // Move to the next step on a timer, looping back to the start.
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step === STEPS.length - 1) setTyped(0); // looping: type the SMS again
      setStep((s) => (s + 1) % STEPS.length);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step]);

  // Typewriter for "Ichhra" in step 1.
  useEffect(() => {
    if (step !== 0) return;
    let i = 0;
    const timer = setInterval(
      () => {
        i += 1;
        setTyped(i);
        if (i >= REQUEST.length) clearInterval(timer);
      },
      Math.min(110, (STEP_MS * 0.6) / REQUEST.length),
    );
    return () => clearInterval(timer);
  }, [step]);

  // Run each step's animation.
  useEffect(() => {
    const ms = reduceMotion ? 0 : 900;
    const ease = Easing.inOut(Easing.cubic);
    const fly = (to: number) =>
      Animated.sequence([
        Animated.timing(envelopeOpacity, { toValue: 1, duration: ms / 4, useNativeDriver: true }),
        Animated.timing(envelope, { toValue: to, duration: ms, easing: ease, useNativeDriver: true }),
        Animated.timing(envelopeOpacity, { toValue: 0, duration: ms / 4, useNativeDriver: true }),
      ]);
    if (step !== 6) pop.setValue(0); // "Here you go!" only on the last step
    if (step === 0) {
      envelope.setValue(0);
      envelopeOpacity.setValue(0);
      notif.setValue(0);
      pop.setValue(0);
    } else if (step === 1) {
      envelope.setValue(0);
      fly(1).start();
    } else if (step === 2) {
      envelope.setValue(1);
      fly(0).start();
    } else if (step === 3) {
      envelope.setValue(0);
      Animated.sequence([fly(2), Animated.spring(notif, { toValue: 1, useNativeDriver: true, friction: 6 })]).start();
    } else if (step === 4) {
      notif.setValue(1); // also right when a dot jumps straight here
      Animated.sequence([
        Animated.timing(tap, { toValue: 0.88, duration: ms / 3, useNativeDriver: true }),
        Animated.timing(tap, { toValue: 1, duration: ms / 3, useNativeDriver: true }),
      ]).start();
    } else if (step === 5) {
      notif.setValue(0);
      envelope.setValue(2);
      fly(0).start();
    } else if (step === 6) {
      notif.setValue(0);
      envelopeOpacity.setValue(0);
      pop.setValue(0);
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 5 }).start();
    }
  }, [step, reduceMotion, envelope, envelopeOpacity, notif, tap, pop]);

  const replay = () => {
    setTyped(0);
    setStep(0);
    setPlaying(true);
  };

  // Horizontal centres of the three things, from the measured width.
  const phoneW = Math.max(84, width * 0.3);
  const xKeypad = phoneW / 2;
  const xApp = width / 2;
  const xDonor = width - phoneW / 2;
  const envelopeX = envelope.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [xKeypad - 14, xApp - 14, xDonor - 14],
  });
  const envelopeY = envelope.interpolate({ inputRange: [0, 0.5, 1, 1.5, 2], outputRange: [40, 0, 40, 0, 40] });

  const keypadText =
    step === 0 ? REQUEST.slice(0, typed) : step <= 1 ? REQUEST : step === 2 ? LIST : step <= 4 ? '1' : REPLY;

  return (
    <View style={styles.wrap}>
      <View style={[styles.head, row]}>
        <Text style={[styles.title, text]}>{t('explainerTitle')}</Text>
        <View style={[styles.controls, row]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('explainerPause') : t('explainerPlay')}
            onPress={() => setPlaying((p) => !p)}
            style={styles.ctrl}>
            <Ionicons name={playing ? 'pause' : 'play'} size={16} color={Colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('explainerReplay')}
            onPress={replay}
            style={styles.ctrl}>
            <Ionicons name="refresh" size={16} color={Colors.ink} />
          </Pressable>
        </View>
      </View>

      {/* Where to send it: the one thing people must know before anything else. */}
      <View style={[styles.sendTo, row]}>
        <View style={styles.sendToText}>
          <Text style={[styles.sendToLabel, text]}>{t('explainerSendTo')}</Text>
          <Text style={styles.sendToNumber}>{SHORT_CODE}</Text>
        </View>
        <View style={styles.sendToText}>
          <Text style={[styles.sendToLabel, text]}>{t('explainerWrite')}</Text>
          <Text style={styles.sendToMsg}>{t('explainerArea')}</Text>
          <Text style={[styles.sendToExample, text]}>{t('explainerExample')} Ichhra</Text>
        </View>
      </View>

      {/* The stage: keypad phone · Dastarkhawan · donor's smartphone (always left-to-right) */}
      <View style={styles.stage} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {/* Keypad phone */}
        <View style={[styles.keypad, { width: phoneW }]}>
          <View style={styles.keypadScreen}>
            <Text style={styles.keypadText} numberOfLines={6}>
              {keypadText}
              {step === 0 && typed < REQUEST.length ? '|' : ''}
            </Text>
          </View>
          <View style={styles.keys}>
            {Array.from({ length: 9 }, (_, i) => (
              <View key={i} style={styles.key} />
            ))}
          </View>
        </View>

        {/* Dastarkhawan in the middle */}
        <View style={styles.hubWrap}>
          <View style={[styles.hub, (step === 1 || step === 2) && styles.hubActive]}>
            <Ionicons name="restaurant" size={20} color={step === 1 || step === 2 ? Colors.onDark : Colors.ink} />
          </View>
          <Text style={styles.hubLabel}>{SHORT_CODE}</Text>
        </View>

        {/* Donor's smartphone */}
        <View style={[styles.smart, { width: phoneW }]}>
          <View style={styles.smartScreen}>
            <Animated.View
              style={[
                styles.notif,
                {
                  opacity: notif,
                  transform: [{ translateY: notif.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
                },
              ]}>
              <Ionicons name="notifications" size={11} color={Colors.onDark} />
              <Text style={styles.notifText} numberOfLines={3}>
                {t('explainerNotif')}
              </Text>
            </Animated.View>
            {step === 3 || step === 4 ? (
              <Animated.View style={[styles.accept, { transform: [{ scale: tap }] }, step === 4 && styles.acceptOn]}>
                <Text style={[styles.acceptText, step === 4 && { color: Colors.onDark }]}>{t('accept')}</Text>
              </Animated.View>
            ) : null}
            {step >= 5 ? <Ionicons name="checkmark-circle" size={26} color={Colors.ink} /> : null}
          </View>
        </View>

        {/* The flying SMS */}
        {width > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.envelope,
              { opacity: envelopeOpacity, transform: [{ translateX: envelopeX }, { translateY: envelopeY }] },
            ]}>
            <Ionicons name="mail" size={18} color={Colors.onDark} />
          </Animated.View>
        ) : null}

        {/* Here you go! */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pop,
            { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
          ]}>
          <Ionicons name="fast-food" size={22} color={Colors.onDark} />
          <Text style={styles.popText}>Here you go!</Text>
        </Animated.View>
      </View>

      {/* Caption and progress dots */}
      <Text style={[styles.caption, text]} accessibilityLiveRegion="polite">
        {step + 1}. {t(STEPS[step], { num: SHORT_CODE })}
      </Text>
      <View style={styles.dots}>
        {STEPS.map((k, i) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}`}
            hitSlop={6}
            onPress={() => {
              setPlaying(false);
              setTyped(REQUEST.length);
              setStep(i);
            }}
            style={[styles.dot, i === step && styles.dotOn]}
          />
        ))}
      </View>
      <Text style={[styles.footnote, text]}>{t('explainerHelp', { num: SHORT_CODE })}</Text>
    </View>
  );
}

const LCD = '#D9E3D2';
const LCD_INK = '#1F3328';

const styles = themed(() =>
  StyleSheet.create({
    wrap: {
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: Radius.md,
      padding: 12,
      gap: 10,
    },
    head: { alignItems: 'center', justifyContent: 'space-between' },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    controls: { gap: 6 },
    ctrl: {
      width: 32,
      height: 32,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stage: { height: 170, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    keypad: { height: 160, backgroundColor: '#26302A', borderRadius: 16, padding: 8, gap: 8 },
    keypadScreen: { height: 90, backgroundColor: LCD, borderRadius: 6, padding: 5 },
    keypadText: { fontFamily: Fonts.bold, fontSize: 9, lineHeight: 13, color: LCD_INK },
    keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' },
    key: { width: '26%', height: 9, borderRadius: 3, backgroundColor: '#3A4640' },
    hub: {
      width: 46,
      height: 46,
      borderRadius: 23,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hubWrap: { alignItems: 'center', gap: 4 },
    hubLabel: { fontFamily: Fonts.extrabold, fontSize: 12, color: Colors.ink },
    sendTo: { gap: 12, backgroundColor: Colors.accentSoft, borderRadius: Radius.sm, padding: 10 },
    sendToText: { flex: 1, gap: 2 },
    sendToLabel: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.muted },
    sendToNumber: { fontFamily: Fonts.extrabold, fontSize: 28, color: Colors.ink, letterSpacing: 2 },
    sendToMsg: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    sendToExample: { fontFamily: Fonts.semibold, fontSize: 12, color: Colors.muted },
    footnote: { fontFamily: Fonts.semibold, fontSize: 12, lineHeight: 17, color: Colors.muted },
    hubActive: { backgroundColor: Colors.primary },
    smart: { height: 160, backgroundColor: '#1E1E1E', borderRadius: 18, padding: 5 },
    smartScreen: {
      flex: 1,
      backgroundColor: Colors.bg,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      overflow: 'hidden',
    },
    notif: {
      position: 'absolute',
      top: 6,
      left: 5,
      right: 5,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: Colors.primary,
      borderRadius: 8,
      paddingVertical: 5,
      paddingHorizontal: 6,
    },
    notifText: { flex: 1, fontFamily: Fonts.bold, fontSize: 9, lineHeight: 11, color: Colors.onDark },
    accept: {
      marginTop: 26,
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: Radius.pill,
      borderWidth: 1.5,
      borderColor: Colors.ink,
    },
    acceptOn: { backgroundColor: Colors.primary },
    acceptText: { fontFamily: Fonts.extrabold, fontSize: 11, color: Colors.ink },
    envelope: {
      position: 'absolute',
      left: 0,
      top: 50,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: '#2E9E5B',
      alignItems: 'center',
      justifyContent: 'center',
    },
    pop: {
      position: 'absolute',
      alignSelf: 'center',
      left: '25%',
      right: '25%',
      top: 55,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: Radius.pill,
      backgroundColor: Colors.primary,
    },
    popText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
    caption: { fontFamily: Fonts.bold, fontSize: Type.body, lineHeight: 18, color: Colors.ink, minHeight: 54 },
    dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.line },
    dotOn: { width: 18, backgroundColor: Colors.primary },
  }),
);
