import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { IconButton } from '../../buttons/IconButton';
import { H1 } from '../../typography/Text';
import { X } from '../../../constants';
import { colors, control, radius, space } from '../../../theme';
import { useLayout } from '../../../hooks';

/** A bottom sheet on a dimmed backdrop. Tapping outside closes it. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const { contentMax } = useLayout();
  // On the web, Escape closes the sheet, as keyboard users expect.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, onClose]);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.modalSheet, { maxWidth: contentMax }]}>
          <View style={styles.modalGrabber} />
          <View style={styles.sheetHead}>
            {title ? <H1 style={{ flex: 1 }}>{title}</H1> : <View style={{ flex: 1 }} />}
            <IconButton onPress={onClose} label="Close" tone="outline" size={control.sm}>
              <X size={16} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxHeight: '88%',
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    paddingBottom: space.xxl,
  },
  modalGrabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: space.md },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md, gap: space.md },
});
