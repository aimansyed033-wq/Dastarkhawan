import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ROLE_HOME, normalizePkPhone, useAuth } from '@/auth/auth';
import { GoogleButton } from '@/components/google-button';
import { MatSplash } from '@/components/mat-intro';
import { OrLine, PhoneButton } from '@/components/phone-auth';
import { PrimaryButton } from '@/components/primary-button';
import { SwitchLink } from '@/components/switch-link';
import { TextField } from '@/components/text-field';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { useOnboarded } from '@/lib/onboarding';

// First screen = sign up (the user's layout, 2026-11-25, like inDrive): name → headline →
// "Create your account" → Continue with Google / or / Continue with phone number → SMS link →
// "Already have an account? Log in" at the bottom.
// After Google: "Confirm your information" (name and email filled in, mobile asked) → pick a side.
// Demo mode (no backend) types name + mobile here instead, with a dummy code.
// Logged in: go straight to that account's own side of the app.
/** The mat opening plays once each time the app starts. */
let splashShown = false;

export default function WelcomeScreen() {
  const { lang, setLang, t, isUrdu } = useLanguage();
  const { user, ready, startSignUp, mode, signInWithGoogle } = useAuth();
  const [googleFailed, setGoogleFailed] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [busy, setBusy] = useState(false);
  const onboarded = useOnboarded();
  // App start: the dastarkhwan opens on dark green first, then the app carries on as usual.
  const [splash, setSplash] = useState(() => !splashShown);
  const endSplash = useCallback(() => {
    splashShown = true;
    setSplash(false);
  }, []);

  if (splash) return <MatSplash onDone={endSplash} />;
  if (!ready || onboarded === undefined) return null;
  // First launch on this phone: the swipe-through "how it works" comes first.
  if (!user && !onboarded) return <Redirect href="/onboarding" />;
  if (user) {
    if (!user.phone || !user.name) return <Redirect href="/confirm-profile" />;
    return <Redirect href={user.role ? ROLE_HOME[user.role] : '/role'} />;
  }

  // Checks the name and mobile; returns them cleaned, or null (errors shown under the fields).
  const checkForm = () => {
    const cleanName = name.trim();
    const normalized = normalizePkPhone(phone);
    setNameError(cleanName.length < 2 ? t('errName') : '');
    setPhoneError(normalized ? '' : t('errPhone'));
    return cleanName.length >= 2 && normalized ? { name: cleanName, phone: normalized } : null;
  };

  const google = async () => {
    setGoogleFailed(false);
    setBusy(true);
    const result = await signInWithGoogle();
    setBusy(false);
    // On success the user changes and this screen redirects by itself.
    if (result === 'error') setGoogleFailed(true);
  };

  const signUp = async () => {
    const profile = checkForm();
    if (!profile) return;
    setBusy(true);
    const err = await startSignUp(profile.name, profile.phone);
    setBusy(false);
    if (err === 'phoneTaken') {
      setPhoneError(t('errPhoneTaken'));
      return;
    }
    router.push('/verify');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.langToggle}>
            {(['en', 'ur'] as const).map((l) => (
              <Pressable
                key={l}
                accessibilityRole="button"
                accessibilityState={{ selected: lang === l }}
                onPress={() => setLang(l)}
                style={[styles.langBtn, lang === l && styles.langBtnActive]}>
                <Text style={[styles.langText, lang === l && styles.langTextActive]}>{l === 'en' ? 'EN' : 'اردو'}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.hero}>
          {/* A dastarkhwan unrolls and the name appears on it. */}
          {/* The name itself is the logo, written in a script font. Urdu has no script
              version of this font, so Urdu shows the name in bold Urdu text. */}
          <Text style={[styles.brandName, isUrdu && styles.brandNameUrdu]} numberOfLines={1} adjustsFontSizeToFit>
            {t('appName')}
          </Text>
          <Text style={[styles.headline, isUrdu && styles.headlineUrdu]}>{t('headline')}</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>{t('signupTitle')}</Text>
          {mode === 'google' ? (
            // Real accounts: one tap. Name and email come from Google; the mobile is asked next.
            <>
              <GoogleButton onPress={google} busy={busy} />
              {googleFailed ? <Text style={styles.error}>{t('errGoogle')}</Text> : null}
              <OrLine />
              <PhoneButton onPress={() => router.push('/phone')} />
            </>
          ) : (
            <>
              <TextField
                label={t('fullName')}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  if (nameError) setNameError('');
                }}
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                error={nameError}
              />
              <TextField
                label={t('phone')}
                prefix="+92"
                ltr
                placeholder="300 1234567"
                value={phone}
                onChangeText={(v) => {
                  setPhone(v);
                  if (phoneError) setPhoneError('');
                }}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                maxLength={14}
                returnKeyType="done"
                onSubmitEditing={signUp}
                error={phoneError}
              />
            </>
          )}
        </View>

        <View>
          {/* For people with a keypad phone: shows how KHANA-by-SMS works. */}
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            onPress={() => router.push('/sms')}
            style={[styles.smsLink, { flexDirection: isUrdu ? 'row-reverse' : 'row' }]}>
            <Ionicons name="chatbox-ellipses-outline" size={15} color={Colors.muted} />
            <Text style={styles.smsLinkText}>{t('smsHomeLink')}</Text>
          </Pressable>
        </View>

        <View style={styles.footer}>
          {mode === 'demo' ? <PrimaryButton label={t('signup')} onPress={signUp} loading={busy} /> : null}
          {/* Instagram-style: "Already have an account? Log in" at the very bottom */}
          <SwitchLink prompt={t('haveAccount')} action={t('login')} onPress={() => router.push('/login')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.bg },
    content: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
      gap: 18,
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
    },
    topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    langToggle: {
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: Colors.line,
      borderRadius: Radius.pill,
      padding: 3,
      backgroundColor: Colors.surface,
    },
    langBtn: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: Radius.pill,
    },
    langBtnActive: { backgroundColor: Colors.primary },
    langText: {
      fontFamily: Fonts.bold,
      fontSize: Type.body,
      color: Colors.muted,
    },
    langTextActive: { color: Colors.onDark },
    // Name pushed down a little from the top; headline sits right under it.
    // Name pushed down a little from the top; headline sits right under it.
    hero: { alignItems: 'center', gap: 0, marginTop: 28 },
    brandName: {
      fontFamily: Fonts.script,
      fontSize: 42,
      lineHeight: 52,
      color: Colors.ink,
      textAlign: 'center',
      alignSelf: 'stretch',
    },
    brandNameUrdu: { fontFamily: Fonts.extrabold, fontSize: 32, lineHeight: 52 },
    headline: {
      fontFamily: Fonts.bold,
      fontSize: Type.title,
      lineHeight: 21,
      color: Colors.ink,
      textAlign: 'center',
    },
    headlineUrdu: { lineHeight: 30, writingDirection: 'rtl' },
    form: { gap: 12, marginTop: 20 },
    formTitle: {
      fontFamily: Fonts.extrabold,
      fontSize: Type.title,
      color: Colors.ink,
      textAlign: 'center',
    },
    error: {
      fontFamily: Fonts.semibold,
      fontSize: Type.body,
      color: Colors.danger,
      textAlign: 'center',
    },
    smsLink: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingTop: 2,
    },
    smsLinkText: {
      fontFamily: Fonts.bold,
      fontSize: Type.body,
      color: Colors.muted,
      textDecorationLine: 'underline',
    },
    footer: { marginTop: 'auto', gap: 12 },
  }),
);
