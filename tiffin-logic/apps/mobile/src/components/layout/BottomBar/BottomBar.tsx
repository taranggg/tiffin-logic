import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, space } from '../../../theme';
import { useLayout } from '../../../hooks';

/** A screen's fixed footer. `bottomSpace`: room left under it for the floating tab bar. */
export function BottomBar({ children, bottomSpace = 0, maxWidth }: { children: React.ReactNode; bottomSpace?: number; maxWidth?: number }) {
  const { readMax, gutter } = useLayout();
  return (
    <View style={[styles.bottomBarOuter, bottomSpace ? { paddingBottom: bottomSpace - 8 } : null]}>
      <View style={[styles.bottomBar, { maxWidth: maxWidth ?? readMax, paddingHorizontal: gutter }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBarOuter: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  bottomBar: { width: '100%', alignSelf: 'center', paddingTop: space.md, paddingBottom: space.md },
});
