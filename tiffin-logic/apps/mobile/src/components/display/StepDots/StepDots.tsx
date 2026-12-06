import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../../../theme';

/** "1 of 5" with five little bars, the current one red. */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <View style={styles.stepDots} accessibilityLabel={`Step ${step + 1} of ${total}`}>
      <Text style={styles.stepText}>
        {step + 1} of {total}
      </Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.stepBar, i < step && { backgroundColor: colors.teal }, i === step && { backgroundColor: colors.red, width: 18 }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stepDots: { alignItems: 'flex-end', gap: 5 },
  stepText: { fontFamily: font.bodyBold, fontSize: 14, color: colors.ink },
  stepBar: { width: 10, height: 4, borderRadius: 2, backgroundColor: colors.line },
});
