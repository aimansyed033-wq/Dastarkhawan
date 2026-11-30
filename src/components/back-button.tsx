import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors, themed } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Back arrow in the top corner. Points the other way in Urdu. */
export function BackButton() {
  const { t, row, isUrdu } = useLanguage();
  return (
    <View style={row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={styles.back}>
        <Ionicons name={isUrdu ? 'chevron-forward' : 'chevron-back'} size={22} color={Colors.ink} />
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    back: {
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
