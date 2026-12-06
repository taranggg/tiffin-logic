import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Tap } from '../../primitives/Tap';
import { Check } from '../../../constants';
import { colors, control, font, radius, space } from '../../../theme';

/** Selection chip. Selected = teal wash with a tick; unselected = a quiet outline. */
export function Chip({
  label,
  active,
  onPress,
  icon,
  tone = 'teal',
  testID,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  tone?: 'teal' | 'outline';
  testID?: string;
}) {
  const selected = !!active;
  return (
    <Tap
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={label}
      accessibilityRole={tone === 'outline' ? 'button' : 'checkbox'}
      accessibilityState={{ selected, checked: selected }}
      scaleTo={0.92}
      testID={testID}
      style={[
        styles.chip,
        selected && tone !== 'outline' ? { backgroundColor: colors.tealSoft, borderColor: colors.tealSoft } : { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      {selected && tone !== 'outline' ? <Check size={14} color={colors.ink} weight="bold" /> : icon}
      <Text style={[styles.chipText, selected && tone !== 'outline' && { color: colors.ink, fontFamily: font.bodySemi }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: control.sm,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    marginRight: space.sm,
    marginBottom: space.sm,
  },
  chipText: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkSoft },
});
