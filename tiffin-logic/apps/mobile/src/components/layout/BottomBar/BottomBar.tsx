import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CONTENT_MAX, colors, space } from '../../../theme';

export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bottomBarOuter}>
      <View style={styles.bottomBar}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottomBarOuter: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  bottomBar: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.md },
});
