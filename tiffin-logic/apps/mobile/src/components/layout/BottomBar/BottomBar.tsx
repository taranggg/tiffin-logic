import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CONTENT_MAX, colors, space } from '../../../theme';

/** A screen's fixed footer. `bottomSpace`: room left under it for the floating tab bar. */
export function BottomBar({ children, bottomSpace = 0 }: { children: React.ReactNode; bottomSpace?: number }) {
  return (
    <View style={[styles.bottomBarOuter, bottomSpace ? { paddingBottom: bottomSpace - 8 } : null]}>
      <View style={styles.bottomBar}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBarOuter: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  bottomBar: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.md },
});
