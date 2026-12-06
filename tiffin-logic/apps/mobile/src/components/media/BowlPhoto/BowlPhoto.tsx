import React from 'react';
import { Image, type ImageSourcePropType, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, shadow } from '../../../theme';

/** A dish photo served in a steel thali-bowl rim — the round food portraits. */
export function BowlPhoto({ source, size = 64, style }: { source: ImageSourcePropType; size?: number; style?: StyleProp<ViewStyle> }) {
  const rim = Math.max(3, Math.round(size * 0.07));
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, padding: rim, backgroundColor: '#C9CED3', borderWidth: 1, borderColor: '#A3AAB0' },
        shadow.soft,
        style,
      ]}
    >
      <View style={{ flex: 1, borderRadius: size, overflow: 'hidden', backgroundColor: colors.paperDeep }}>
        <Image source={source} style={styles.photoFill} resizeMode="cover" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photoFill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});
