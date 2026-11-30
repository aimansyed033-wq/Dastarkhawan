import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { normalizePkPhone, useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { TimeField, formatTime, parseTime, type DayTime } from '@/components/time-field';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import type { LatLng } from '@/data/food';
import { currentAddress } from '@/data/location';
import { mySpot, saveSpot } from '@/data/spots';
import { useLanguage } from '@/i18n/language';

// "Add your place" for a Food hub (NGO, langar, food bank), like a restaurant joining Foodpanda:
// photo, name, address, open hours (two time wheels) and phone. Also edits it later.
export default function RegisterSpotScreen() {
  const { t, text, row } = useLanguage();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [coord, setCoord] = useState<LatLng>();
  const [opens, setOpens] = useState<DayTime>();
  const [closes, setCloses] = useState<DayTime>();
  const [phone, setPhone] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [photoUri, setPhotoUri] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);

  // Editing: start from what is saved.
  useEffect(() => {
    mySpot()
      .then((s) => {
        if (!s) return;
        setEditing(true);
        setName(s.name);
        setAddress(s.address);
        setCoord(s.coord);
        setPhoto(s.photo);
        setPhone(s.phone?.replace(/^\+92/, '') ?? '');
        const [from, to] = (s.hours ?? '').split('–');
        setOpens(from ? parseTime(from) : undefined);
        setCloses(to ? parseTime(to) : undefined);
      })
      .catch(() => {});
  }, []);

  if (!user) return <Redirect href="/" />;

  const errors = {
    name: name.trim().length < 2 ? t('errSpotName') : undefined,
    address: !address.trim() ? t('errAddress') : undefined,
    phone: phone.trim() && !normalizePkPhone(phone) ? t('errPhone') : undefined,
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  };

  const locate = async () => {
    setLocating(true);
    setLocateFailed(false);
    const found = await currentAddress();
    setLocating(false);
    if (!found) {
      setLocateFailed(true);
      return;
    }
    setAddress(found.address);
    setCoord(found.coords);
  };

  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    setFailed(false);
    try {
      await saveSpot(
        {
          name: name.trim(),
          address: address.trim(),
          coord,
          hours: opens != null && closes != null ? `${formatTime(opens)} – ${formatTime(closes)}` : undefined,
          phone: phone.trim() ? (normalizePkPhone(phone) ?? undefined) : undefined,
        },
        photoUri,
      );
      if (editing) router.back();
      else router.replace('/spot-home');
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const shown = photoUri ?? photo;
  const initial = (name.trim()[0] ?? '?').toUpperCase();

  return (
    <Screen
      back={editing}
      centered
      footer={
        <>
          {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
          <PrimaryButton label={editing ? t('saveLabel') : t('registerSpotBtn')} loading={busy} onPress={save} />
        </>
      }>
      <Text style={styles.heading}>{editing ? t('spotDetails') : t('registerSpot')}</Text>

      {/* Photo of the place, like a profile picture: tap to change. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('spotPhoto')}
        onPress={pickPhoto}
        style={styles.avatar}>
        {shown ? (
          <Image source={{ uri: shown }} style={styles.avatarImg} contentFit="cover" />
        ) : name.trim() ? (
          <Text style={styles.initial}>{initial}</Text>
        ) : (
          <Ionicons name="business" size={36} color={Colors.ink} />
        )}
        <View style={styles.badge}>
          <Ionicons name="pencil" size={13} color={Colors.onDark} />
        </View>
      </Pressable>

      <TextField
        label={t('spotName')}
        placeholder={t('spotNamePlaceholder')}
        value={name}
        onChangeText={setName}
        error={tried ? errors.name : undefined}
      />
      <TextField
        label={t('spotAddress')}
        placeholder={t('locationPlaceholder')}
        value={address}
        onChangeText={(v) => {
          setAddress(v);
          setCoord(undefined);
        }}
        multiline
        style={address.length > 60 ? styles.addressSmall : styles.address}
        error={tried ? errors.address : undefined}
      />
      <Pressable
        accessibilityRole="button"
        onPress={locate}
        disabled={locating}
        style={({ pressed }) => [styles.gpsBtn, row, pressed && { opacity: 0.85 }]}>
        {locating ? (
          <ActivityIndicator size="small" color={Colors.ink} />
        ) : (
          <Ionicons name="locate" size={18} color={Colors.ink} />
        )}
        <Text style={styles.gpsText}>{locating ? t('locating') : t('spotUseLocation')}</Text>
      </Pressable>
      {locateFailed ? <Text style={[styles.error, text]}>{t('locationFailed')}</Text> : null}

      <View style={styles.group}>
        <Text style={[styles.label, text]}>{t('spotHours')}</Text>
        <View style={[styles.timeRow, row]}>
          <TimeField placeholder={t('spotOpens')} value={opens} onChange={setOpens} />
          <Text style={styles.dash}>–</Text>
          <TimeField placeholder={t('spotCloses')} value={closes} onChange={setCloses} />
        </View>
      </View>

      <TextField
        label={t('spotPhone')}
        prefix="+92"
        ltr
        placeholder="300 1234567"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        maxLength={14}
        error={tried ? errors.phone : undefined}
      />
    </Screen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    heading: { fontFamily: Fonts.extrabold, fontSize: 22, color: Colors.ink, textAlign: 'center' },
    avatar: {
      alignSelf: 'center',
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImg: { width: 96, height: 96, borderRadius: 48 },
    initial: { fontFamily: Fonts.extrabold, fontSize: 36, color: Colors.ink },
    badge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: Colors.primary,
      borderWidth: 2,
      borderColor: Colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    address: { fontSize: Type.body, lineHeight: 18, paddingVertical: 8 },
    addressSmall: { fontSize: 12, lineHeight: 16, paddingVertical: 6 },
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
    group: { gap: 6 },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    timeRow: { alignItems: 'center', gap: 8 },
    dash: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.muted },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
