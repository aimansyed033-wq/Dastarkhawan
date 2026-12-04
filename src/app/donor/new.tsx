import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { formatTime, TimeField, type DayTime } from '@/components/time-field';
import { TextField } from '@/components/text-field';
import { Chip, Stepper, shared } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useDonations } from '@/data/donations';
import type { LatLng } from '@/data/food';
import { areaFromAddress, currentAddress, useMyLocation } from '@/data/location';
import { useLanguage } from '@/i18n/language';
import { checkFoodPhoto, type FoodCheck } from '@/lib/food-check';
import { backendOn } from '@/lib/supabase';

const HOURS = [2, 4, 6, 12, 24] as const;
const DAY = 24 * 60;

/** Minutes from `now` until the food expires: a number of hours, or a time picked on the wheel. */
function minutesFor(choice: number | 'custom', custom: DayTime | undefined, now: Date) {
  if (choice !== 'custom') return choice * 60;
  if (custom == null) return undefined;
  const diff = custom - (now.getHours() * 60 + now.getMinutes());
  return diff > 0 ? diff : diff + DAY; // a time already gone today means tomorrow
}

// "Share food": photo, what it is, how many people, how long it can be picked up, where.
// One location field: typed by hand, or filled from GPS ("Use my current location").
// Everyone sees only the area (the last part of the address); the full address goes to
// the people the donor accepts.
export default function NewPostScreen() {
  const { t, lang, text, row } = useLanguage();
  const { user } = useAuth();
  const { addPost } = useDonations();
  const { coords, status } = useMyLocation();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const [photoUri, setPhotoUri] = useState<string>();
  const [photoError, setPhotoError] = useState(false);
  const [dish, setDish] = useState('');
  const [servings, setServings] = useState(10);
  const [hours, setHours] = useState<number | 'custom'>(4);
  const [customTime, setCustomTime] = useState<DayTime>();
  // When the form was opened, to show "Removed at 9:00 PM today" (refreshed on every change).
  const [now, setNow] = useState(() => new Date());
  // Starts with the address saved in the profile, if any.
  const [address, setAddress] = useState(user?.extras?.address ?? '');
  // Filled by "Use my current location"; cleared once the address is edited by hand.
  const [gps, setGps] = useState<{ area: string; coords: LatLng } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const [safe, setSafe] = useState(false);
  const [tried, setTried] = useState(false);
  // The AI look at the photo (Gemini vision): fills the dish and servings, warns if it isn't food
  // or looks spoiled. Only with the database; in demo mode there's nothing to call.
  const [ai, setAi] = useState<{ status: 'checking' } | { status: 'done'; result: FoodCheck } | { status: 'failed' }>();
  const photoRun = useRef(0);

  const errors = {
    dish: !dish.trim() ? t('errDish') : undefined,
    address: !address.trim() ? t('errAddress') : undefined,
    safe: !safe ? t('errSafety') : undefined,
    expiry: hours === 'custom' && customTime == null ? t('errExpiryTime') : undefined,
    photo: ai?.status === 'done' && !ai.result.isFood ? t('aiNotFoodErr') : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);
  const minutes = minutesFor(hours, customTime, now);
  const expiresAt = minutes != null ? new Date(now.getTime() + minutes * 60000) : undefined;

  // Ask the AI about the new photo; an older answer arriving late is ignored.
  const checkPhoto = async (base64: string, mediaType: string) => {
    const run = ++photoRun.current;
    setAi({ status: 'checking' });
    const result = await checkFoodPhoto(base64, mediaType);
    if (run !== photoRun.current) return;
    if (!result) {
      setAi({ status: 'failed' });
      return;
    }
    setAi({ status: 'done', result });
    if (result.isFood) {
      const name = lang === 'ur' && result.dishUr ? result.dishUr : result.dishEn;
      if (name && !dish.trim()) setDish(name);
      setServings(result.servings);
    }
    // Looks spoiled: the donor has to look again and tick the safety box themselves.
    if (result.looksSpoiled) setSafe(false);
  };

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    setPhotoError(false);
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setPhotoError(true);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.6,
      base64: backendOn, // for the AI photo check
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const asset = result.assets[0];
    setPhotoUri(asset.uri);
    if (backendOn && asset.base64) checkPhoto(asset.base64, asset.mimeType ?? 'image/jpeg');
  };

  const useMyCurrentLocation = async () => {
    setLocating(true);
    setLocateFailed(false);
    const found = await currentAddress();
    setLocating(false);
    if (!found) {
      setLocateFailed(true);
      return;
    }
    setAddress(found.address);
    setGps({ area: found.area, coords: found.coords });
  };

  // Steps of 1 for small amounts, 5 for big ones (weddings).
  const step = (n: number) => (n >= 20 ? 5 : 1);

  const submit = async () => {
    setTried(true);
    if (!valid || saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      const id = await addPost(
        {
          dish: dish.trim(),
          servings,
          minutesLeft: minutesFor(hours, customTime, new Date()) ?? 60,
          veg: false,
          tags: [],
          area: gps?.area || areaFromAddress(address) || address.trim(),
          address: address.trim(),
          photoUri,
        },
        // Not logged in yet: show a neutral donor name instead of a person's name.
        user?.name ?? (lang === 'ur' ? 'گھر کا کچن' : 'Home kitchen'),
        // Only a real GPS fix is saved; the Lahore fallback would put the food in the wrong place.
        gps?.coords ?? (status === 'live' ? coords : undefined),
      );
      router.replace({ pathname: '/donor/[id]', params: { id } });
    } catch {
      setSaveError(true);
      setSaving(false);
    }
  };

  return (
    <Screen
      title={t('donorTitle')}
      footer={
        <>
          {saveError ? <Text style={[styles.error, text]}>{t('errNetwork')}</Text> : null}
          {tried && errors.photo ? <Text style={[styles.error, text]}>{errors.photo}</Text> : null}
          <PrimaryButton label={t('postNow')} loading={saving} onPress={submit} />
        </>
      }>
      {/* Photo */}
      {photoUri ? (
        <View>
          <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" />
          <View style={[styles.photoActions, row]}>
            <Chip label={t('changePhoto')} onPress={() => pickPhoto('gallery')} />
          </View>
        </View>
      ) : (
        <View style={[styles.photo, styles.photoEmpty]}>
          <Ionicons name="camera-outline" size={30} color={Colors.ink} />
          <Text style={styles.photoText}>{t('addPhoto')}</Text>
          <View style={[styles.photoButtons, row]}>
            <PhotoButton icon="camera" label={t('takePhoto')} onPress={() => pickPhoto('camera')} />
            <PhotoButton icon="images-outline" label={t('fromGallery')} onPress={() => pickPhoto('gallery')} />
          </View>
        </View>
      )}
      {photoError ? <Text style={[styles.error, text]}>{t('photoDenied')}</Text> : null}
      {photoUri && ai ? <AiCard ai={ai} tried={tried} /> : null}

      <TextField
        label={t('dishName')}
        placeholder={t('dishPlaceholder')}
        value={dish}
        onChangeText={setDish}
        error={tried ? errors.dish : undefined}
      />

      <View style={[shared.card, styles.qty, row]}>
        <Text style={[styles.label, styles.qtyLabel, text]}>{t('howManyPeople')}</Text>
        <Stepper
          value={servings}
          minusLabel={t('fewer')}
          plusLabel={t('more')}
          onMinus={() => setServings((s) => Math.max(1, s - step(s - 1)))}
          onPlus={() => setServings((s) => Math.min(500, s + step(s)))}
        />
      </View>

      <View style={styles.group}>
        {/* The label says the exact time the post goes: "…removed after 7:26 AM today". */}
        <Text style={[styles.label, text]}>
          {expiresAt
            ? t(expiresAt.getDate() === now.getDate() ? 'removedToday' : 'removedTomorrow', {
                time: formatTime(expiresAt.getHours() * 60 + expiresAt.getMinutes()),
              })
            : t('availableFor')}
        </Text>
        <View style={[styles.chips, row]}>
          {HOURS.map((h) => (
            <Chip
              key={h}
              label={t('hoursN', { n: h })}
              selected={hours === h}
              onPress={() => {
                setHours(h);
                setNow(new Date());
              }}
            />
          ))}
          <Chip
            label={t('customTime')}
            selected={hours === 'custom'}
            onPress={() => {
              setHours('custom');
              setNow(new Date());
            }}
          />
        </View>
        {hours === 'custom' ? (
          <View style={row}>
            <TimeField
              placeholder={t('pickTime')}
              value={customTime}
              onChange={(v) => {
                setCustomTime(v);
                setNow(new Date());
              }}
            />
          </View>
        ) : null}
        {tried && errors.expiry ? <Text style={[styles.error, text]}>{errors.expiry}</Text> : null}
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('locationLabel')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={useMyCurrentLocation}
          disabled={locating}
          style={({ pressed }) => [styles.gpsBtn, row, pressed && { opacity: 0.85 }]}>
          {locating ? (
            <ActivityIndicator size="small" color={Colors.ink} />
          ) : (
            <Ionicons name="locate" size={18} color={Colors.ink} />
          )}
          <Text style={styles.gpsText}>{locating ? t('locating') : t('useMyLocation')}</Text>
        </Pressable>
        {locateFailed ? <Text style={[styles.error, text]}>{t('locationFailed')}</Text> : null}
        <TextField
          label=""
          placeholder={t('locationPlaceholder')}
          value={address}
          onChangeText={(v) => {
            setAddress(v);
            setGps(null);
          }}
          multiline
          style={address.length > 60 ? styles.addressSmall : styles.address}
          error={tried ? errors.address : undefined}
        />
        <Text style={[styles.hint, text]}>{t('locationHint')}</Text>
      </View>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: safe }}
        onPress={() => setSafe((v) => !v)}
        style={[shared.card, styles.check, row, tried && errors.safe ? { borderColor: Colors.danger } : null]}>
        <Ionicons name={safe ? 'checkbox' : 'square-outline'} size={22} color={Colors.ink} />
        <Text style={[styles.checkText, text]}>{t('safetyConfirm')}</Text>
      </Pressable>
      {tried && errors.safe ? <Text style={[styles.error, text]}>{errors.safe}</Text> : null}
    </Screen>
  );
}

/** What the AI saw in the photo, under it. */
function AiCard({
  ai,
  tried,
}: {
  ai: { status: 'checking' } | { status: 'done'; result: FoodCheck } | { status: 'failed' };
  tried: boolean;
}) {
  const { t, lang, text, row } = useLanguage();
  if (ai.status === 'checking') {
    return (
      <View style={[styles.ai, row]}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={[styles.aiText, text]}>{t('aiChecking')}</Text>
      </View>
    );
  }
  if (ai.status === 'failed') {
    return (
      <View style={[styles.ai, row]}>
        <Ionicons name="cloud-offline-outline" size={18} color={Colors.muted} />
        <Text style={[styles.aiSub, text]}>{t('aiFailed')}</Text>
      </View>
    );
  }
  const r = ai.result;
  const dishName = lang === 'ur' && r.dishUr ? r.dishUr : r.dishEn;
  const tone = !r.isFood ? 'bad' : r.looksSpoiled ? 'warn' : 'good';
  return (
    <View
      style={[
        styles.ai,
        row,
        tone === 'bad' && styles.aiBad,
        tone === 'warn' && styles.aiWarn,
        tone === 'good' && styles.aiGood,
        tone === 'bad' && tried && { borderWidth: 2 },
      ]}>
      <Ionicons
        name={tone === 'good' ? 'sparkles' : 'alert-circle'}
        size={20}
        color={tone === 'bad' ? Colors.danger : tone === 'warn' ? '#B7791F' : Colors.primary}
      />
      <View style={styles.flex}>
        <Text style={[styles.aiText, text]}>
          {tone === 'bad'
            ? t('aiNotFood')
            : tone === 'warn'
              ? t('aiSpoiled')
              : t('aiLooksLike', { dish: dishName, n: r.servings })}
        </Text>
        {tone !== 'good' && r.concern ? <Text style={[styles.aiSub, text]}>{r.concern}</Text> : null}
        <Text style={[styles.aiSub, text]}>
          {tone === 'bad' ? t('aiNotFoodHint') : tone === 'warn' ? t('aiSpoiledHint') : t('aiFilledHint')}
        </Text>
      </View>
    </View>
  );
}

function PhotoButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={16} color={Colors.onDark} />
      <Text style={styles.photoBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    photo: { height: 180, borderRadius: Radius.md, width: '100%' },
    photoEmpty: {
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    photoText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    photoButtons: { gap: 10, marginTop: 4 },
    photoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 38,
      paddingHorizontal: 14,
      borderRadius: Radius.pill,
      backgroundColor: Colors.primary,
    },
    photoBtnText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.onDark },
    photoActions: { position: 'absolute', bottom: 10, left: 10, right: 10 },
    group: { gap: 8 },
    gpsBtn: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 44,
      borderRadius: Radius.sm,
      borderWidth: 1.5,
      borderColor: Colors.ink,
      backgroundColor: Colors.surface,
    },
    gpsText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.ink },
    address: { fontSize: Type.body, lineHeight: 18, paddingVertical: 8 },
    addressSmall: { fontSize: 12, lineHeight: 16, paddingVertical: 6 },
    hint: { fontFamily: Fonts.regular, fontSize: 12, lineHeight: 16, color: Colors.muted },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    chips: { gap: 8, flexWrap: 'wrap' },
    qty: { alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    qtyLabel: { flex: 1, color: Colors.ink },
    check: { alignItems: 'center', gap: 10 },
    checkText: { flex: 1, fontFamily: Fonts.semibold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
    flex: { flex: 1, gap: 3 },
    ai: {
      alignItems: 'flex-start',
      gap: 10,
      padding: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    aiGood: { borderColor: Colors.primary },
    aiWarn: { borderColor: '#D69E2E', backgroundColor: 'rgba(214,158,46,0.08)' },
    aiBad: { borderColor: Colors.danger, backgroundColor: 'rgba(197,48,48,0.06)' },
    aiText: { fontFamily: Fonts.bold, fontSize: Type.body, lineHeight: 18, color: Colors.ink },
    aiSub: { fontFamily: Fonts.regular, fontSize: 12, lineHeight: 17, color: Colors.muted },
  }),
);
