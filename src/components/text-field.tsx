import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

type Props = TextInputProps & {
  label: string;
  /** Fixed text before the input, e.g. "+92". */
  prefix?: string;
  error?: string;
  /** Numbers (phone, code) always read left-to-right, even in Urdu. */
  ltr?: boolean;
};

export function TextField({ label, prefix, error, ltr, style, ...input }: Props) {
  const { text, isUrdu } = useLanguage();
  const rtlInput = isUrdu && !ltr;
  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, text]}>{label}</Text> : null}
      <View
        style={[
          styles.box,
          input.multiline && styles.boxMulti,
          { flexDirection: rtlInput ? 'row-reverse' : 'row' },
          !!error && styles.boxError,
        ]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={Colors.placeholder}
          style={[
            styles.input,
            input.multiline && styles.inputMulti,
            { textAlign: rtlInput ? 'right' : 'left' },
            style,
          ]}
          {...input}
        />
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, text]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { gap: 6 },
    label: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.muted },
    box: {
      height: 46,
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: Colors.line,
      backgroundColor: Colors.surface,
    },
    boxMulti: { height: undefined, minHeight: 46, alignItems: 'stretch' },
    boxError: { borderColor: Colors.danger },
    prefix: { fontFamily: Fonts.bold, fontSize: Type.title, color: Colors.ink },
    input: {
      flex: 1,
      height: '100%',
      fontFamily: Fonts.semibold,
      fontSize: Type.title,
      color: Colors.ink,
    },
    inputMulti: { height: undefined, textAlignVertical: 'top' },
    error: { fontFamily: Fonts.semibold, fontSize: Type.body, color: Colors.danger },
  }),
);
