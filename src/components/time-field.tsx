import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Stepper } from '@/components/ui';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Minutes after midnight, e.g. 12:30 PM = 750. */
export type DayTime = number;

/** 750 → "12:30 PM" */
export function formatTime(t: DayTime): string {
  const h24 = Math.floor(t / 60) % 24;
  const m = t % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** "12:30 PM" → 750 (undefined if it isn't a time). */
export function parseTime(text: string): DayTime | undefined {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)\s*$/i.exec(text);
  if (!m) return undefined;
  const h = Number(m[1]) % 12;
  return (h + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]);
}

const toDate = (t: DayTime) => {
  const d = new Date();
  d.setHours(Math.floor(t / 60), t % 60, 0, 0);
  return d;
};

/**
 * A box that opens the phone's own time wheel (hour, minute, AM/PM) when tapped.
 * Android: the spinner dialog. iPhone: the wheel in a small sheet. Web preview: +/- buttons.
 */
export function TimeField({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value?: DayTime;
  onChange: (t: DayTime) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DayTime>(value ?? 12 * 60);

  const press = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: toDate(value ?? 12 * 60),
        mode: 'time',
        display: 'spinner',
        is24Hour: false,
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(date.getHours() * 60 + date.getMinutes());
        },
      });
      return;
    }
    setDraft(value ?? 12 * 60);
    setOpen(true);
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={placeholder} onPress={press} style={styles.box}>
        <Ionicons name="time-outline" size={18} color={value != null ? Colors.ink : Colors.placeholder} />
        <Text style={[styles.text, value == null && styles.placeholder]}>
          {value != null ? formatTime(value) : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>{placeholder}</Text>
            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={toDate(draft)}
                mode="time"
                display="spinner"
                onChange={(_e, date) => date && setDraft(date.getHours() * 60 + date.getMinutes())}
              />
            ) : (
              // Web preview only: the browser has no wheel, so hours and minutes step.
              <View style={styles.webRow}>
                <Stepper
                  value={Number(formatTime(draft).split(':')[0])}
                  minusLabel="-1h"
                  plusLabel="+1h"
                  onMinus={() => setDraft((d) => (d + 23 * 60) % (24 * 60))}
                  onPlus={() => setDraft((d) => (d + 60) % (24 * 60))}
                />
                <Stepper
                  value={draft % 60}
                  minusLabel="-15m"
                  plusLabel="+15m"
                  onMinus={() => setDraft((d) => d - (d % 60) + (((d % 60) + 45) % 60))}
                  onPlus={() => setDraft((d) => d - (d % 60) + (((d % 60) + 15) % 60))}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDraft((d) => (d + 12 * 60) % (24 * 60))}
                  style={styles.ampm}>
                  <Text style={styles.ampmText}>{draft < 12 * 60 ? 'AM' : 'PM'}</Text>
                </Pressable>
              </View>
            )}
            <Text style={styles.preview}>{formatTime(draft)}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onChange(draft);
                setOpen(false);
              }}
              style={styles.done}>
              <Text style={styles.doneText}>{t('okLabel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    box: {
      flex: 1,
      height: 46,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    text: { fontFamily: Fonts.semibold, fontSize: Type.title, color: Colors.ink },
    placeholder: { color: Colors.placeholder },
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    sheet: {
      width: '100%',
      maxWidth: 340,
      backgroundColor: Colors.surface,
      borderRadius: Radius.md,
      padding: 16,
      gap: 12,
      alignItems: 'center',
    },
    title: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
    webRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
    ampm: {
      paddingHorizontal: 14,
      height: 40,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ampmText: { fontFamily: Fonts.extrabold, fontSize: Type.body, color: Colors.onDark },
    preview: { fontFamily: Fonts.extrabold, fontSize: 22, color: Colors.ink },
    done: {
      alignSelf: 'stretch',
      height: 46,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
  }),
);
