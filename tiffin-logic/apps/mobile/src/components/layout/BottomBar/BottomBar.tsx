import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, space } from '../../../theme';
import { useLayout } from '../../../hooks';

/** A screen's fixed footer. `bottomSpace`: room left under it for the floating tab bar. */
export function BottomBar({ children, bottomSpace = 0 }: { children: React.ReactNode; bottomSpace?: number }) {
  const { contentMax, s } = useLayout();
  return (
    <View style={[styles.bottomBarOuter, bottomSpace ? { paddingBottom: bottomSpace - 8 } : null]}>
      <View style={[styles.bottomBar, { maxWidth: contentMax, paddingHorizontal: s(space.gutter) }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBarOuter: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  bottomBar: { width: '100%', alignSelf: 'center', paddingTop: space.md, paddingBottom: space.md },
});
