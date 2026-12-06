import React from 'react';
import { type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';
import { Tap } from '../../primitives/Tap';
import { useBusy } from '../../../providers/BusyProvider';
import { colors, control, font, radius, space } from '../../../theme';

/** Outlined teal pill — "Mark cooked", "Share list". Same height as the primary. */
export function SecondaryButton({
  title,
  onPress,
  tone = 'teal',
  icon,
  style,
  disabled,
  loading,
  loadingTitle,
  compact,
  testID,
}: {
  title: string;
  onPress: () => void;
  tone?: 'teal' | 'ink' | 'red';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  loading?: boolean;
  /** What the loading overlay says while `loading`. */
  loadingTitle?: string;
  compact?: boolean;
  testID?: string;
}) {
  const c = tone === 'ink' ? colors.ink : tone === 'red' ? colors.red : colors.teal;
  useBusy(!!loading, loadingTitle ?? 'One moment…');
  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading }}
      testID={testID}
      style={[styles.secondaryBtn, compact && { minHeight: control.md }, { borderColor: c }, disabled && { opacity: 0.45 }, style]}
    >
      {icon}
      <Text style={[styles.secondaryText, tone === 'red' && { color: colors.redDark }]}>{title}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  secondaryBtn: {
    minHeight: control.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.8,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    backgroundColor: colors.paper,
  },
  secondaryText: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink },
});
