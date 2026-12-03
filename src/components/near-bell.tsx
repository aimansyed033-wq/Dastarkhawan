import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { CenterPopup } from '@/components/center-popup';
import { PrimaryButton } from '@/components/primary-button';
import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';
import { tapFeel } from '@/lib/haptics';
import { NEAR_KM, onNearBellRing, setNearAlerts, useNearAlerts } from '@/lib/near-alerts';
import { askNotifyPermission } from '@/lib/notify';

/**
 * Just a bell (no words on screen). Tapping it opens a small card that explains what it does,
 * with an on/off switch. When food is shared nearby, the bell jingles like Instagram's.
 */
export function NearBell() {
  const { t, text, row } = useLanguage();
  const on = useNearAlerts();
  const [open, setOpen] = useState(false);
  const shake = useSharedValue(0);
  const grow = useSharedValue(1);

  const jingle = () => {
    shake.value = withSequence(
      withTiming(-22, { duration: 70 }),
      withTiming(20, { duration: 90 }),
      withTiming(-16, { duration: 90 }),
      withTiming(12, { duration: 90 }),
      withTiming(-6, { duration: 90 }),
      withSpring(0, { damping: 6 }),
    );
    grow.value = withSequence(withTiming(1.25, { duration: 120 }), withSpring(1, { damping: 5 }));
  };
  useEffect(() => onNearBellRing(jingle));

  const bell = useAnimatedStyle(() => ({
    transform: [{ rotate: `${shake.value}deg` }, { scale: grow.value }],
  }));

  const toggle = async (next: boolean) => {
    tapFeel();
    if (next) await askNotifyPermission().catch(() => false);
    setNearAlerts(next);
    if (next) jingle();
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('nearBellTitle')}
        onPress={() => {
          tapFeel();
          setOpen(true);
        }}
        hitSlop={8}
        style={[styles.button, on && styles.buttonOn]}>
        <Animated.View style={bell}>
          <Ionicons
            name={on ? 'notifications' : 'notifications-outline'}
            size={20}
            color={on ? Colors.onDark : Colors.ink}
          />
        </Animated.View>
        {on ? <View style={styles.dot} /> : null}
      </Pressable>

      <CenterPopup
        visible={open}
        icon="notifications"
        title={t('nearBellTitle')}
        message={t('nearBellBody', { km: NEAR_KM })}
        onClose={() => setOpen(false)}>
        <View style={[styles.switchRow, row]}>
          <Text style={[styles.switchText, text]}>{on ? t('nearBellOn') : t('nearBellOff')}</Text>
          <Switch
            value={on}
            onValueChange={toggle}
            accessibilityLabel={t('nearBellTitle')}
            trackColor={{ true: Colors.primary, false: Colors.line }}
            thumbColor={Colors.surface}
          />
        </View>
        <PrimaryButton label={t('okLabel')} variant="outline" onPress={() => setOpen(false)} />
      </CenterPopup>
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    button: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
    dot: {
      position: 'absolute',
      top: 7,
      right: 8,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: '#E8B931',
      borderWidth: 1.5,
      borderColor: Colors.primary,
    },
    switchRow: {
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: Radius.sm,
      backgroundColor: Colors.accentSoft,
    },
    switchText: { flex: 1, fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.ink },
  }),
);
