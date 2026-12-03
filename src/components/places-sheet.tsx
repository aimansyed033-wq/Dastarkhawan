import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/auth';
import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { Chip } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { currentAddress } from '@/data/location';
import { useLanguage } from '@/i18n/language';
import type { StringKey } from '@/i18n/strings';
import { tapFeel } from '@/lib/haptics';
import { chooseSavedPlace, useChosenPlaceId, type PlaceKind, type SavedPlace } from '@/lib/places';

// "Your location ▾" → this sheet (like Foodpanda): use where the phone is now, pick one of the
// saved addresses (Home in Multan, the hostel in Lahore, a friend's hostel…), or add a new one.

const KINDS: { kind: PlaceKind; label: StringKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'home', label: 'placesKindHome', icon: 'home' },
  { kind: 'hostel', label: 'placesKindHostel', icon: 'bed' },
  { kind: 'work', label: 'placesKindWork', icon: 'briefcase' },
  { kind: 'other', label: 'placesKindOther', icon: 'location' },
];
const iconOf = (kind: PlaceKind) => KINDS.find((k) => k.kind === kind)?.icon ?? 'location';

export function PlacesSheet({
  visible,
  gpsLine,
  onUseGps,
  onClose,
}: {
  visible: boolean;
  /** What the phone's position says right now ("Gulberg, Lahore"). */
  gpsLine: string;
  onUseGps: () => void;
  onClose: () => void;
}) {
  const { t, text, row } = useLanguage();
  const { user, saveExtras } = useAuth();
  const chosenId = useChosenPlaceId();
  const places = user?.extras?.places ?? [];
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<PlaceKind>('home');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number }>();
  const [errors, setErrors] = useState<{ name?: boolean; address?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [failed, setFailed] = useState(false);

  const reset = () => {
    setAdding(false);
    setKind('home');
    setName('');
    setAddress('');
    setPin(undefined);
    setErrors({});
    setFailed(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const pick = (id: string | null) => {
    tapFeel();
    chooseSavedPlace(id);
    if (!id) onUseGps();
    close();
  };

  const fillFromHere = async () => {
    setLocating(true);
    const found = await currentAddress();
    setLocating(false);
    if (!found) return;
    setAddress(found.address);
    setPin({ lat: found.coords.latitude, lng: found.coords.longitude });
    setErrors((e) => ({ ...e, address: false }));
  };

  const save = async () => {
    const label = kind === 'other' ? name.trim() : t(KINDS.find((k) => k.kind === kind)!.label);
    const next = { name: kind === 'other' && !label, address: address.trim().length < 3 };
    setErrors(next);
    if (next.name || next.address) return;
    setBusy(true);
    setFailed(false);
    // Find it on the map (phones only) unless "Use where I am now" already gave a pin.
    let where = pin;
    if (!where && Platform.OS !== 'web') {
      try {
        const [hit] = await Location.geocodeAsync(address.trim());
        if (hit) where = { lat: hit.latitude, lng: hit.longitude };
      } catch {
        // Not found: saved without a pin; distances then use the phone's position.
      }
    }
    const place: SavedPlace = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      kind,
      label,
      address: address.trim(),
      ...(where ? { lat: where.lat, lng: where.lng } : {}),
    };
    try {
      await saveExtras({ places: [...places, place] });
      chooseSavedPlace(place.id);
      setBusy(false);
      close();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    tapFeel();
    try {
      await saveExtras({ places: places.filter((p) => p.id !== id) });
      if (chosenId === id) chooseSavedPlace(null);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}>
      <Pressable style={styles.shade} onPress={close} accessibilityLabel={t('cancelLabel')} />
      <View style={styles.sheet}>
        <SafeAreaView edges={['bottom']}>
          <View style={styles.handle} />
          <View style={[styles.head, row]}>
            <Text style={[styles.title, text]}>{adding ? t('placesAdd') : t('placesTitle')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('cancelLabel')} hitSlop={10} onPress={close}>
              <Ionicons name="close" size={22} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {adding ? (
              <>
                <View style={[styles.chips, row]}>
                  {KINDS.map((k) => (
                    <Chip key={k.kind} label={t(k.label)} selected={kind === k.kind} onPress={() => setKind(k.kind)} />
                  ))}
                </View>
                {kind === 'other' ? (
                  <TextField
                    label={t('placesName')}
                    placeholder={t('placesNamePh')}
                    value={name}
                    onChangeText={setName}
                    error={errors.name ? t('placesErrName') : undefined}
                  />
                ) : null}
                <TextField
                  label={t('placesAddress')}
                  placeholder={t('placesAddressPh')}
                  value={address}
                  onChangeText={(v) => {
                    setAddress(v);
                    setPin(undefined);
                  }}
                  error={errors.address ? t('placesErrAddress') : undefined}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={fillFromHere}
                  disabled={locating}
                  style={[styles.here, row]}>
                  <Ionicons name="navigate" size={16} color={Colors.primary} />
                  <Text style={styles.hereText}>{locating ? t('locating') : t('placesHere')}</Text>
                </Pressable>
                {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}
                <PrimaryButton label={t('placesSave')} loading={busy} onPress={save} />
                <PrimaryButton label={t('cancelLabel')} variant="outline" onPress={reset} />
              </>
            ) : (
              <>
                {/* Where the phone is now */}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => pick(null)}
                  style={({ pressed }) => [styles.item, row, pressed && styles.pressed]}>
                  <View style={[styles.icon, styles.iconGps]}>
                    <Ionicons name="navigate" size={18} color={Colors.onDark} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.itemTitle, text]}>{t('placesCurrent')}</Text>
                    <Text style={[styles.itemSub, text]} numberOfLines={1}>
                      {gpsLine}
                    </Text>
                  </View>
                  {chosenId === null ? <Ionicons name="checkmark-circle" size={22} color={Colors.primary} /> : null}
                </Pressable>

                <Text style={[styles.section, text]}>{t('placesSaved')}</Text>
                {places.length === 0 ? <Text style={[styles.itemSub, text]}>{t('placesEmpty')}</Text> : null}
                {places.map((p) => (
                  <View key={p.id} style={[styles.item, row]}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => pick(p.id)}
                      style={({ pressed }) => [styles.itemMain, row, pressed && styles.pressed]}>
                      <View style={styles.icon}>
                        <Ionicons name={iconOf(p.kind)} size={18} color={Colors.ink} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={[styles.itemTitle, text]}>{p.label}</Text>
                        <Text style={[styles.itemSub, text]} numberOfLines={2}>
                          {p.address}
                        </Text>
                      </View>
                      {chosenId === p.id ? <Ionicons name="checkmark-circle" size={22} color={Colors.primary} /> : null}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t('histDelete')} ${p.label}`}
                      hitSlop={8}
                      onPress={() => remove(p.id)}>
                      <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                    </Pressable>
                  </View>
                ))}
                {failed ? <Text style={[styles.error, text]}>{t('errSave')}</Text> : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    tapFeel();
                    setAdding(true);
                  }}
                  style={({ pressed }) => [styles.add, row, pressed && styles.pressed]}>
                  <Ionicons name="add-circle-outline" size={20} color={Colors.primary} />
                  <Text style={styles.addText}>{t('placesAdd')}</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
      maxHeight: '85%',
      backgroundColor: Colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 8,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.line, alignSelf: 'center' },
    head: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12 },
    title: { fontFamily: Fonts.extrabold, fontSize: 18, color: Colors.ink },
    body: { paddingHorizontal: 18, paddingBottom: 18, gap: 12 },
    section: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted, marginTop: 6 },
    item: { alignItems: 'center', gap: 12 },
    itemMain: { flex: 1, alignItems: 'center', gap: 12, paddingVertical: 4 },
    pressed: { opacity: 0.7 },
    icon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: Colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconGps: { backgroundColor: Colors.primary },
    flex: { flex: 1, gap: 2 },
    itemTitle: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    itemSub: { fontFamily: Fonts.regular, fontSize: Type.body, lineHeight: 17, color: Colors.muted },
    add: {
      alignItems: 'center',
      gap: 8,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: Colors.primary,
      marginTop: 4,
    },
    addText: { fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.primary },
    chips: { gap: 8, flexWrap: 'wrap' },
    here: { alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
    hereText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.primary },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
