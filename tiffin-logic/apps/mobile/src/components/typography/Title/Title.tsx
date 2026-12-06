import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Sparkle } from '../../illustrations/Doodles';
import { space, type as typography } from '../../../theme';

/** Screen title: Fraunces headline, amber sparkle, optional line and illustration. */
export function Title({
  children,
  sub,
  art,
  sparkle = true,
  size = 'display',
  style,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
  art?: React.ReactNode;
  sparkle?: boolean;
  size?: 'display' | 'h1';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.titleWrap, style]}>
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[size === 'display' ? typography.display : typography.h1, { flexShrink: 1 }]}>
            {children}
          </Text>
          {sparkle ? <Sparkle size={20} style={{ marginLeft: 6, marginTop: -4 }} /> : null}
        </View>
        {sub ? typeof sub === 'string' ? <Text style={styles.titleSub}>{sub}</Text> : sub : null}
      </View>
      {art ? <View style={styles.titleArt}>{art}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleWrap: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: space.lg },
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  titleSub: { ...typography.body, marginTop: space.xs, maxWidth: 320 },
  titleArt: { marginLeft: space.sm, marginTop: -space.sm },
});
