import React from 'react';
import { type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';
import { BrushShape } from '../../illustrations/Doodles';
import { Above } from '../../primitives/Above';
import { Tap } from '../../primitives/Tap';
import { colors, control, space, type as typography } from '../../../theme';

/** Teal dry-brush button — the pantry's "+ Add item". */
export function TealBrushButton({ title, onPress, icon, style, testID }: { title: string; onPress: () => void; icon?: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Tap onPress={onPress} accessibilityLabel={title} testID={testID} style={[styles.tealBrush, style]}>
      <BrushShape color={colors.teal} variant={0} />
      {icon ? <Above>{icon}</Above> : null}
      <Text style={styles.primaryBtnText}>{title}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  tealBrush: { minHeight: control.lg, paddingHorizontal: space.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'center' },
  primaryBtnText: { ...typography.button },
});
