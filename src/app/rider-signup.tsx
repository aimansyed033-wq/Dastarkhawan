import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useAuth, type Vehicle } from '@/auth/auth';
import { CarSpinner } from '@/components/car-loader';
import { CenterPopup } from '@/components/center-popup';
import { StepBar } from '@/components/motion';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { Chip } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';
import { tapFeel } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { uploadPrivateDoc } from '@/lib/upload-photo';

// Rider sign up, in four steps like inDrive's (but our own look): you → driving licence →
// CNIC → vehicle. Every photo and field is required; Next stays locked until a step is complete.
// Licence and CNIC photos go to private storage (supabase/fix-015-rider-docs.sql).

const STEPS: StringKey[] = ['rsYou', 'rsLicence', 'rsCnic', 'rsVehicle'];
const VEHICLES: { key: Vehicle; label: StringKey }[] = [
  { key: 'bike', label: 'vehicleBike' },
  { key: 'cycle', label: 'vehicleCycle' },
  { key: 'foot', label: 'vehicleFoot' },
];
type Slot = 'avatar' | 'licenceFront' | 'licenceBack' | 'cnicFront' | 'cnicBack';

/** "3520212345671" → "35202-1234567-1" */
const formatCnic = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
};
/** "31122027" → "31/12/2027" */
const formatDate = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
};
/** A real date that hasn't passed yet. */
const validExpiry = (v: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return false;
  const date = new Date(+m[3], +m[2] - 1, +m[1]);
  return date.getDate() === +m[1] && date.getMonth() === +m[2] - 1 && date.getTime() > Date.now();
};

export default function RiderSignUpScreen() {
  const { t, text, row } = useLanguage();
  const { user, updateProfile, saveExtras } = useAuth();
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [photos, setPhotos] = useState<Partial<Record<Slot, string>>>({});
  const [picking, setPicking] = useState<Slot>();
  const [denied, setDenied] = useState(false);
  const [first, setFirst] = useState(() => user?.name.split(' ')[0] ?? '');
  const [last, setLast] = useState(() => user?.name.split(' ').slice(1).join(' ') ?? '');
  const [licenceNo, setLicenceNo] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cnic, setCnic] = useState('');
  const [vehicle, setVehicle] = useState<Vehicle | undefined>(user?.extras?.vehicle);
  const [plate, setPlate] = useState('');
  const [area, setArea] = useState(user?.extras?.riderArea ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'save' | 'storage'>();
  // Each step slides in from the side it comes from.
  const slide = useSharedValue(0);
  const fade = useSharedValue(1);
  const moving = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateX: slide.value }] }));

  if (!user) return <Redirect href="/" />;

  const avatar = photos.avatar ?? user.photo;
  // What is still missing on each step (empty = complete).
  const problems: Record<number, string[]> = {
    0: [
      ...(avatar ? [] : ['photo']),
      ...(first.trim().length >= 2 ? [] : ['first']),
      ...(last.trim().length >= 2 ? [] : ['last']),
    ],
    1: [
      ...(photos.licenceFront && photos.licenceBack ? [] : ['photo']),
      ...(licenceNo.trim().length >= 5 ? [] : ['licenceNo']),
      ...(validExpiry(expiry) ? [] : ['expiry']),
    ],
    2: [
      ...(photos.cnicFront && photos.cnicBack ? [] : ['photo']),
      ...(cnic.replace(/\D/g, '').length === 13 ? [] : ['cnic']),
    ],
    3: [
      ...(vehicle ? [] : ['vehicle']),
      ...(vehicle !== 'bike' || plate.trim().length >= 3 ? [] : ['plate']),
      ...(area.trim().length >= 2 ? [] : ['area']),
    ],
  };
  const missing = problems[step];
  const shows = (key: string) => tried && missing.includes(key);

  const goTo = (next: number) => {
    tapFeel();
    const dir = next > step ? 1 : -1;
    slide.set(36 * dir);
    fade.set(0);
    slide.set(withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }));
    fade.set(withTiming(1, { duration: 220 }));
    setTried(false);
    setStep(next);
  };

  const pick = async (source: 'camera' | 'gallery') => {
    const slot = picking;
    setPicking(undefined);
    if (!slot) return;
    setDenied(false);
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setDenied(true);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.6,
      ...(slot === 'avatar' ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {}),
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPhotos((p) => ({ ...p, [slot]: result.assets[0].uri }));
  };

  const finish = async () => {
    setBusy(true);
    setFailed(undefined);
    try {
      await updateProfile({
        name: `${first.trim()} ${last.trim()}`,
        phone: user.phone,
        photoUri: photos.avatar,
      });
      const uid = supabase ? (await supabase.auth.getSession()).data.session?.user.id : 'demo';
      if (!uid) throw new Error('not logged in');
      const [licenceFront, licenceBack, cnicFront, cnicBack] = await Promise.all(
        (['licenceFront', 'licenceBack', 'cnicFront', 'cnicBack'] as const).map((s) =>
          uploadPrivateDoc(uid, photos[s]!, s),
        ),
      );
      await saveExtras({
        vehicle,
        riderArea: area.trim(),
        riderDocs: {
          licenceNo: licenceNo.trim().toUpperCase(),
          licenceExpiry: expiry,
          licenceFront,
          licenceBack,
          cnicNo: cnic,
          cnicFront,
          cnicBack,
          plate: vehicle === 'bike' ? plate.trim().toUpperCase() : undefined,
          at: new Date().toISOString(),
        },
      });
      router.replace('/rider');
    } catch (e) {
      if (__DEV__) console.log('[rider signup] failed:', e instanceof Error ? e.message : e);
      setFailed(e instanceof Error && /bucket not found/i.test(e.message) ? 'storage' : 'save');
      setBusy(false);
    }
  };

  const next = () => {
    if (missing.length) {
      setTried(true);
      return;
    }
    if (step < STEPS.length - 1) goTo(step + 1);
    else finish();
  };

  const last4 = step === STEPS.length - 1;

  if (busy) {
    return (
      <Screen back={false} centered>
        <View style={styles.saving}>
          <CarSpinner size={130} />
          <Text style={[styles.savingText, text]}>{t('rsSaving')}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      back={false}
      title={t('rsTitle')}
      footer={
        <>
          {failed ? (
            <Text style={[styles.error, text]}>{failed === 'storage' ? t('rsNoStorage') : t('errSave')}</Text>
          ) : null}
          {tried && missing.length ? <Text style={[styles.error, text]}>{t('rsErrMissing')}</Text> : null}
          <View style={[styles.nav, row]}>
            {step > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('rsBackBtn')}
                onPress={() => goTo(step - 1)}
                style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}>
                <Ionicons name="chevron-back" size={22} color={Colors.ink} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={next}
              style={({ pressed }) => [
                styles.nextBtn,
                row,
                missing.length > 0 && styles.nextLocked,
                pressed && { opacity: 0.9 },
              ]}>
              <Text style={styles.nextText}>{last4 ? t('rsSubmit') : t('rsNext')}</Text>
              <Ionicons name={last4 ? 'checkmark' : 'chevron-forward'} size={18} color={Colors.onDark} />
            </Pressable>
          </View>
        </>
      }>
      <StepBar
        step={step}
        labels={STEPS.map((s) => t(s))}
        caption={t('rsStep', { n: step + 1, total: STEPS.length })}
      />

      <Animated.View style={[styles.body, moving]}>
        {step === 0 ? (
          <>
            <Head title={t('rsYouHead')} sub={t('rsYouSub')} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profilePhoto')}
              onPress={() => setPicking('avatar')}
              style={[styles.avatar, !avatar && styles.dashed, shows('photo') && styles.slotError]}>
              {avatar ? (
                <Image source={{ uri: avatar }} style={styles.avatarImg} contentFit="cover" />
              ) : (
                <Ionicons name="person-add-outline" size={34} color={Colors.primary} />
              )}
              <View style={styles.avatarBadge}>
                <Ionicons name="camera" size={14} color={Colors.onDark} />
              </View>
            </Pressable>
            <View style={[styles.twoCol, row]}>
              <View style={styles.flex}>
                <TextField
                  label={t('rsFirst')}
                  value={first}
                  onChangeText={setFirst}
                  autoComplete="given-name"
                  error={shows('first') ? t('errName') : undefined}
                />
              </View>
              <View style={styles.flex}>
                <TextField
                  label={t('rsLast')}
                  value={last}
                  onChangeText={setLast}
                  autoComplete="family-name"
                  error={shows('last') ? t('errName') : undefined}
                />
              </View>
            </View>
          </>
        ) : step === 1 ? (
          <>
            <Head title={t('rsLicenceHead')} sub={t('rsLicenceSub')} />
            <View style={[styles.slots, row]}>
              <DocSlot
                label={t('rsFront')}
                uri={photos.licenceFront}
                error={shows('photo') && !photos.licenceFront}
                onPress={() => setPicking('licenceFront')}
              />
              <DocSlot
                label={t('rsBack')}
                uri={photos.licenceBack}
                error={shows('photo') && !photos.licenceBack}
                onPress={() => setPicking('licenceBack')}
              />
            </View>
            <TextField
              label={t('rsLicenceNo')}
              value={licenceNo}
              onChangeText={setLicenceNo}
              autoCapitalize="characters"
              ltr
              error={shows('licenceNo') ? t('rsErrField') : undefined}
            />
            <TextField
              label={t('rsExpiry')}
              placeholder="DD/MM/YYYY"
              value={expiry}
              onChangeText={(v) => setExpiry(formatDate(v))}
              keyboardType="number-pad"
              maxLength={10}
              ltr
              error={shows('expiry') ? t('rsErrExpiry') : undefined}
            />
          </>
        ) : step === 2 ? (
          <>
            <Head title={t('rsCnicHead')} sub={t('rsCnicSub')} />
            <View style={[styles.slots, row]}>
              <DocSlot
                label={t('rsFront')}
                uri={photos.cnicFront}
                error={shows('photo') && !photos.cnicFront}
                onPress={() => setPicking('cnicFront')}
              />
              <DocSlot
                label={t('rsBack')}
                uri={photos.cnicBack}
                error={shows('photo') && !photos.cnicBack}
                onPress={() => setPicking('cnicBack')}
              />
            </View>
            <TextField
              label={t('rsCnicNo')}
              placeholder="35202-1234567-1"
              value={cnic}
              onChangeText={(v) => setCnic(formatCnic(v))}
              keyboardType="number-pad"
              maxLength={15}
              ltr
              error={shows('cnic') ? t('rsErrCnic') : undefined}
            />
            <View style={[styles.lock, row]}>
              <Ionicons name="lock-closed" size={14} color={Colors.primary} />
              <Text style={[styles.lockText, text]}>{t('rsPrivate')}</Text>
            </View>
          </>
        ) : (
          <>
            <Head title={t('rsVehicleHead')} />
            <View style={[styles.chips, row]}>
              {VEHICLES.map((v) => (
                <Chip key={v.key} label={t(v.label)} selected={vehicle === v.key} onPress={() => setVehicle(v.key)} />
              ))}
            </View>
            {shows('vehicle') ? <Text style={[styles.error, text]}>{t('rsErrField')}</Text> : null}
            {vehicle === 'bike' ? (
              <TextField
                label={t('rsPlate')}
                placeholder="LEA-1234"
                value={plate}
                onChangeText={setPlate}
                autoCapitalize="characters"
                ltr
                error={shows('plate') ? t('rsErrField') : undefined}
              />
            ) : null}
            <TextField
              label={t('riderAreaLabel')}
              placeholder={t('areaPlaceholder')}
              value={area}
              onChangeText={setArea}
              error={shows('area') ? t('rsErrField') : undefined}
            />
          </>
        )}
        {denied ? <Text style={[styles.error, text]}>{t('photoDenied')}</Text> : null}
      </Animated.View>

      <CenterPopup
        visible={!!picking}
        icon="camera-outline"
        title={t('rsPhotoHow')}
        onClose={() => setPicking(undefined)}>
        <PrimaryButton label={t('takePhoto')} onPress={() => pick('camera')} />
        <PrimaryButton label={t('fromGallery')} variant="outline" onPress={() => pick('gallery')} />
      </CenterPopup>
    </Screen>
  );
}

function Head({ title, sub }: { title: string; sub?: string }) {
  const { text } = useLanguage();
  return (
    <View style={styles.head}>
      <Text style={[styles.headTitle, text]}>{title}</Text>
      {sub ? <Text style={[styles.headSub, text]}>{sub}</Text> : null}
    </View>
  );
}

/** A photo box: dashed and empty with a "Required" tag, or the picked photo with a green tick. */
function DocSlot({ label, uri, error, onPress }: { label: string; uri?: string; error: boolean; onPress: () => void }) {
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.slot,
        !uri && styles.dashed,
        error && styles.slotError,
        pressed && { opacity: 0.8 },
      ]}>
      {uri ? (
        <>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.tick}>
            <Ionicons name="checkmark" size={14} color={Colors.onDark} />
          </View>
          <View style={styles.change}>
            <Text style={styles.changeText}>{t('rsRetake')}</Text>
          </View>
        </>
      ) : (
        <>
          <View style={styles.required}>
            <Text style={styles.requiredText}>{t('rsRequired')}</Text>
          </View>
          <Text style={styles.slotLabel}>{label}</Text>
          <Ionicons name="add-circle" size={18} color={Colors.primary} />
        </>
      )}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    body: { gap: 14 },
    head: { gap: 4 },
    headTitle: { fontFamily: Fonts.extrabold, fontSize: 20, color: Colors.ink },
    headSub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 18, color: Colors.muted },
    avatar: {
      width: 116,
      height: 116,
      borderRadius: 58,
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: Colors.primarySoft,
      marginVertical: 6,
    },
    avatarImg: { width: 116, height: 116, borderRadius: 58 },
    avatarBadge: {
      position: 'absolute',
      right: 2,
      bottom: 2,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: Colors.primary,
      borderWidth: 3,
      borderColor: Colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dashed: { borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.primary },
    twoCol: { gap: 10 },
    slots: { gap: 12 },
    slot: {
      flex: 1,
      height: 132,
      borderRadius: Radius.lg,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      overflow: 'hidden',
    },
    slotError: { borderColor: Colors.danger, borderWidth: 2 },
    slotLabel: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    required: {
      position: 'absolute',
      top: 8,
      left: 8,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: Radius.pill,
      backgroundColor: Colors.accentSoft,
    },
    requiredText: { fontFamily: Fonts.bold, fontSize: 10, color: Colors.ink },
    tick: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    change: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingVertical: 5,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
    },
    changeText: { fontFamily: Fonts.bold, fontSize: 11, color: '#fff' },
    lock: { alignItems: 'center', gap: 6 },
    lockText: { flex: 1, fontFamily: Fonts.semibold, fontSize: 11, lineHeight: 16, color: Colors.muted },
    chips: { gap: 8, flexWrap: 'wrap' },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    nav: { gap: 10, alignItems: 'center' },
    backBtn: {
      width: 54,
      height: 54,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nextBtn: {
      flex: 1,
      height: 54,
      borderRadius: 16,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    nextLocked: { opacity: 0.45 },
    nextText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
    saving: { alignItems: 'center', gap: 14 },
    savingText: { fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.ink, textAlign: 'center' },
  }),
);
