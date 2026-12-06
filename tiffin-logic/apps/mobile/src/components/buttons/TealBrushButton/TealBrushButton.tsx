import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Tap } from '../../primitives/Tap';
import { colors, control, radius, space, type as typography } from '../../../theme';

/**
 * Teal pill action — the pantry's "+ Add item". Same shape as PrimaryButton,
 * in teal, so "add to what you have" reads apart from "go to the next step".
 */
export function TealBrushButton({ title, onPress, icon, style, testID }: { title: string; onPress: () => void; icon?: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Tap onPress={onPress} feedback="tap" accessibilityLabel={title} testID={testID} style={[styles.btn, style]}>
      {icon ? <View style={styles.chip}>{icon}</View> : null}
      <Text style={styles.text}>{title}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: control.lg,
    paddingHorizontal: space.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    alignSelf: 'center',
    backgroundColor: colors.teal,
    borderRadius: radius.pill,
    borderBottomWidth: 3,
    borderBottomColor: colors.tealDark,
    shadowColor: colors.tealDark,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  chip: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  text: { ...typography.button },
});
