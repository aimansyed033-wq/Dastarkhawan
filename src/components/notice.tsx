import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Fonts, Radius, themed, Type } from '@/constants/brand';
import { useLanguage } from '@/i18n/language';

/** Small message in the middle of the screen with an OK button (like a phone's alert). */
export function Notice({
  visible,
  title,
  message,
  onClose,
  okLabel,
  cancelLabel,
  onCancel,
  tone = 'done',
}: {
  visible: boolean;
  title: string;
  message: string;
  onClose: () => void;
  okLabel?: string;
  /** Optional second button under OK (e.g. "Cancel request"). */
  cancelLabel?: string;
  onCancel?: () => void;
  tone?: 'done' | 'warning';
}) {
  const { t } = useLanguage();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert">
          <View style={[styles.icon, tone === 'warning' && styles.iconWarning]}>
            <Ionicons name={tone === 'warning' ? 'alert' : 'checkmark'} size={26} color={Colors.onDark} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.ok}>
            <Text style={styles.okText}>{okLabel ?? t('okLabel')}</Text>
          </Pressable>
          {cancelLabel && onCancel ? (
            <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32,
    },
    card: {
      width: '100%',
      maxWidth: 300,
      backgroundColor: Colors.surface,
      borderRadius: Radius.md,
      paddingTop: 20,
      paddingHorizontal: 18,
      paddingBottom: 14,
      alignItems: 'center',
      gap: 8,
    },
    icon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontFamily: Fonts.extrabold, fontSize: 18, color: Colors.ink, textAlign: 'center' },
    message: {
      fontFamily: Fonts.regular,
      fontSize: Type.body,
      lineHeight: 19,
      color: Colors.muted,
      textAlign: 'center',
    },
    ok: {
      alignSelf: 'stretch',
      marginTop: 8,
      height: 44,
      borderRadius: Radius.sm,
      backgroundColor: Colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    okText: { fontFamily: Fonts.extrabold, fontSize: Type.title, color: Colors.onDark },
    iconWarning: { backgroundColor: Colors.danger },
    cancel: { alignSelf: 'stretch', height: 40, alignItems: 'center', justifyContent: 'center' },
    cancelText: { fontFamily: Fonts.bold, fontSize: Type.body, color: Colors.danger },
  }),
);
