import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Warning } from '../../../constants';
import { colors, font } from '../../../theme';

/** Small red line under a field: what is wrong and how to fix it. */
export function InlineError({ message, style }: { message: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.inlineError, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Warning size={14} color={colors.redDark} weight="fill" />
      <Text style={styles.inlineErrorText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineError: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 6 },
  inlineErrorText: { flex: 1, fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.redDark },
});
