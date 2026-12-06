import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tap } from '../../primitives/Tap';
import { Minus, Plus } from '../../../constants';
import { colors, control, font, space } from '../../../theme';

export function Stepper({ value, onChange, min = 1, max = 20, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label?: string }) {
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value }}>
      <Tap
        onPress={() => onChange(Math.max(min, value - 1))}
        feedback="select"
        disabled={value <= min}
        style={[styles.stepperBtn, value <= min && { opacity: 0.35 }]}
        accessibilityLabel={`Fewer ${label ?? ''}`.trim()}
        scaleTo={0.85}
      >
        <Minus size={16} color={colors.tealDark} weight="bold" />
      </Tap>
      <Text style={styles.stepperValue}>{value}</Text>
      <Tap
        onPress={() => onChange(Math.min(max, value + 1))}
        feedback="select"
        disabled={value >= max}
        style={[styles.stepperBtn, value >= max && { opacity: 0.35 }]}
        accessibilityLabel={`More ${label ?? ''}`.trim()}
        scaleTo={0.85}
      >
        <Plus size={16} color={colors.tealDark} weight="bold" />
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepperBtn: { width: control.sm, height: control.sm, borderRadius: control.sm / 2, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  stepperValue: { fontFamily: font.bodyBold, fontSize: 18, color: colors.ink, minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
