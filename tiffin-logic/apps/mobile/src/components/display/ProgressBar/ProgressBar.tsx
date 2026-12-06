import React, { useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, View, type ViewStyle } from 'react-native';
import { colors, motion } from '../../../theme';

/** Thin rounded progress bar. Animates when the value changes. */
export function ProgressBar({ value, color = colors.teal, height = 8, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: Math.max(0, Math.min(100, value)), duration: motion.slow, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [value, w]);
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: colors.paperDeep, overflow: 'hidden' }, style]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}>
      <Animated.View style={{ height, borderRadius: height / 2, backgroundColor: color, width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}
