import React from 'react';
import { type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';
import { BrushShape } from '../../illustrations/Doodles';
import { Above } from '../../primitives/Above';
import { Tap } from '../../primitives/Tap';
import { ArrowRight } from '../../../constants';
import { useBusy } from '../../../providers/BusyProvider';
import { colors, control, space, type as typography } from '../../../theme';

/**
 * The red dry-brush call to action. While `loading`, it is locked and the
 * full-screen food loader says what is happening (`loadingTitle`), so a tap
 * never looks ignored. Buttons never carry their own spinner.
 */
export function PrimaryButton({
  title,
  onPress,
  loading,
  loadingTitle,
  disabled,
  arrow = true,
  icon,
  style,
  compact = false,
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  loadingTitle?: string;
  disabled?: boolean;
  arrow?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  testID?: string;
}) {
  const off = disabled || loading;
  useBusy(!!loading, loadingTitle ?? 'One moment…');
  return (
    <Tap
      onPress={onPress}
      feedback="tap"
      disabled={off}
      accessibilityLabel={loading ? loadingTitle ?? `${title}, working` : title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      testID={testID}
      style={[styles.primaryBtn, compact && styles.primaryBtnCompact, disabled && !loading && { opacity: 0.45 }, style]}
    >
      <BrushShape color={colors.red} variant={0} />
      <Text style={[styles.primaryBtnText, compact && styles.btnTextCompact]}>{title}</Text>
      {icon || arrow ? <Above>{icon ?? <ArrowRight size={compact ? 18 : 20} color={colors.white} weight="bold" />}</Above> : null}
    </Tap>
  );
}

const styles = StyleSheet.create({
  primaryBtn: { minHeight: control.lg, paddingHorizontal: space.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primaryBtnCompact: { minHeight: control.lg, paddingHorizontal: space.xl },
  primaryBtnText: { ...typography.button },
  btnTextCompact: { fontSize: 16 },
});
