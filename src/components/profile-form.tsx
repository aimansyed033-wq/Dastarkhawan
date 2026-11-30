import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { normalizePkPhone, useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { Chip } from '@/components/ui';
import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/**
 * Photo + name + email + mobile. Used right after Google sign up ("Confirm your information",
 * name and email filled in from Google) and later from the profile ("Edit profile").
 */
export function ProfileForm({ submitLabel, onSaved }: { submitLabel: string; onSaved: () => void }) {
  const { t, text, row } = useLanguage();
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone.replace(/^\+92/, '') ?? '');
  const [photoUri, setPhotoUri] = useState<string | undefined>();
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [photoDenied, setPhotoDenied] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [busy, setBusy] = useState(false);

  const shownPhoto = photoUri ?? user?.photo;
  const initial = (name.trim()[0] ?? user?.email?.[0] ?? '?').toUpperCase();

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    setPhotoDenied(false);
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setPhotoDenied(true);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  };

  const save = async () => {
    const cleanName = name.trim();
    const normalized = normalizePkPhone(phone);
    setNameError(cleanName.length < 2 ? t('errName') : '');
    setPhoneError(normalized ? '' : t('errPhone'));
    if (cleanName.length < 2 || !normalized) return;
    setSaveError(false);
    setBusy(true);
    try {
      await updateProfile({ name: cleanName, phone: normalized, photoUri });
      onSaved();
    } catch (e) {
      if (e instanceof Error && e.message === 'phoneTaken') setPhoneError(t('errPhoneTaken'));
      else setSaveError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.photoBlock}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profilePhoto')}
          onPress={() => pickPhoto('gallery')}
          style={styles.avatar}>
          {shownPhoto ? (
            <Image source={{ uri: shownPhoto }} style={styles.avatarImg} contentFit="cover" />
          ) : (
            <Text style={styles.initial}>{initial}</Text>
          )}
          <View style={styles.badge}>
            <Ionicons name="camera" size={14} color={Colors.onDark} />
          </View>
        </Pressable>
        <View style={[styles.chips, row]}>
          <Chip label={t('takePhoto')} onPress={() => pickPhoto('camera')} />
          <Chip label={t('fromGallery')} onPress={() => pickPhoto('gallery')} />
        </View>
        {photoDenied ? <Text style={[styles.error, text]}>{t('photoDenied')}</Text> : null}
      </View>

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
      {user?.email ? (
        // From Google; it is the login itself, so it cannot be changed here.
        <TextField label={t('emailLabel')} value={user.email} editable={false} ltr style={styles.readOnly} />
      ) : null}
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
        onSubmitEditing={save}
        error={phoneError}
        editable={user?.login !== 'phone'}
        style={user?.login === 'phone' ? styles.readOnly : undefined}
      />
      {user?.login === 'phone' ? <Text style={[styles.note, text]}>{t('phoneLocked')}</Text> : null}

      {saveError ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
      <PrimaryButton label={submitLabel} onPress={save} loading={busy} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { gap: 14 },
    photoBlock: { alignItems: 'center', gap: 10, marginBottom: 4 },
    avatar: {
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
    chips: { gap: 8 },
    readOnly: { color: Colors.muted },
    note: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted, marginTop: -8 },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger, textAlign: 'center' },
  }),
);
