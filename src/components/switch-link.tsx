import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Instagram-style "Already have an account? Log in" line. */
export function SwitchLink({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  const { isUrdu } = useLanguage();
  return (
    <View style={[styles.row, isUrdu && { flexDirection: 'row-reverse' }]}>
      <Text style={styles.prompt}>{prompt}</Text>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress}>
        <Text style={styles.action}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
    prompt: { fontFamily: Fonts.regular, fontSize: Type.body, color: Colors.muted },
    action: {
      fontFamily: Fonts.extrabold,
      fontSize: Type.body,
      color: Colors.ink,
      textDecorationLine: 'underline',
    },
  }),
);
