import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { space } from '../../../theme';

/**
 * A page's two columns on big screens: the main content, and a narrower
 * panel beside it (totals, settings, what to do next). Only used when
 * `useLayout().split` is true; phones stack the same pieces in their own order.
 */
export function Columns({
  children,
  aside,
  asideWidth = 340,
  asideSide = 'right',
  style,
}: {
  children: React.ReactNode;
  aside: React.ReactNode;
  asideWidth?: number;
  asideSide?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
}) {
  const panel = <View style={{ width: asideWidth }}>{aside}</View>;
  return (
    <View style={[styles.row, style]}>
      {asideSide === 'left' ? panel : null}
      <View style={styles.main}>{children}</View>
      {asideSide === 'right' ? panel : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xxl + space.sm },
  main: { flex: 1, minWidth: 0 },
});
