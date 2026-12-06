import React from 'react';
import { Image, type ImageSourcePropType, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radius } from '../../../theme';

/** A photo with the app's rounded frame. */
export function Photo({
  source,
  width,
  height,
  radius: r = radius.md,
  style,
  overlay,
}: {
  source: ImageSourcePropType;
  width?: number | string;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  overlay?: React.ReactNode;
}) {
  return (
    <View style={[{ width: (width ?? '100%') as number, height, borderRadius: r, overflow: 'hidden', backgroundColor: colors.paperDeep }, style]}>
      <Image source={source} style={styles.photoFill} resizeMode="cover" />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  photoFill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
