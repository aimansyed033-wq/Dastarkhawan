import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Colors, themed } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Round button in the top corner of each side's home screen: opens the profile. */
export function ProfileButton() {
  const { t } = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profileTitle')}
      onPress={() => router.push('/profile')}
      style={styles.button}>
      <Ionicons name="person-circle-outline" size={24} color={Colors.ink} />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    button: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: Colors.surface,
      borderWidth: 1,
      borderColor: Colors.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
