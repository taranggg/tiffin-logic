import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Sparkle } from '../../illustrations/Doodles';
import { space, type as typography } from '../../../theme';

export function SectionHead({
  children,
  right,
  sparkle = true,
  style,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
  sparkle?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHead, style]}>
      <View style={styles.sectionHeadLeft}>
        <Text accessibilityRole="header" style={typography.h2}>
          {children}
        </Text>
        {sparkle ? <Sparkle size={15} style={{ marginLeft: 4, marginTop: -3 }} /> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  sectionHeadLeft: { flexDirection: 'row', alignItems: 'flex-start' },
});
