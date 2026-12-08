import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Tap } from '../../primitives/Tap';
import { ArrowRight } from '../../../constants';
import { useBusy } from '../../../providers/BusyProvider';
import { useLayout } from '../../../hooks';
import { colors, control, radius, space, type as typography } from '../../../theme';

/**
 * The red pill call to action: solid Punch Red with a darker base edge and a
 * warm shadow, the label centred and the arrow tucked into a soft chip. While `loading`, it is locked and the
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
  // A phone-wide pill is right on a phone; across a laptop column it is a red
  // banner. Bigger screens cap it, and a compact one sizes to its label.
  const { isPhone } = useLayout();
  useBusy(!!loading, loadingTitle ?? 'One moment…');
  return (
    <Tap
      onPress={onPress}
      feedback="tap"
      disabled={off}
      accessibilityLabel={loading ? loadingTitle ?? `${title}, working` : title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      testID={testID}
      style={[styles.primaryBtn, compact && styles.primaryBtnCompact, !isPhone && (compact ? styles.compactBig : styles.capBig), disabled && !loading && { opacity: 0.45 }, style]}
    >
      <Text style={[styles.primaryBtnText, compact && styles.btnTextCompact]} numberOfLines={1}>
        {title}
      </Text>
      {icon || arrow ? (
        <View style={[styles.chip, compact && styles.chipCompact]}>
          {icon ?? <ArrowRight size={compact ? 15 : 17} color={colors.white} weight="bold" />}
        </View>
      ) : null}
    </Tap>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    minHeight: control.lg,
    paddingHorizontal: space.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.red,
    borderRadius: radius.pill,
    borderBottomWidth: 3,
    borderBottomColor: colors.redDark,
    shadowColor: colors.red,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  primaryBtnCompact: { paddingHorizontal: space.xl },
  capBig: { maxWidth: 420 },
  compactBig: { alignSelf: 'flex-start', minWidth: 220, maxWidth: 420 },
  chip: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  chipCompact: { width: 24, height: 24, borderRadius: 12 },
  primaryBtnText: { ...typography.button },
  btnTextCompact: { fontSize: 16 },
});
