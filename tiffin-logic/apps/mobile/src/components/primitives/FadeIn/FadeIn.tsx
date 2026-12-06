import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, type StyleProp, View, type ViewStyle } from 'react-native';
import { motion } from '../../../theme';

const NATIVE = Platform.OS !== 'web';

/** Fades and lifts its children in once, on mount. */
export function FadeIn({ children, delay = 0, style, from = 10 }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle>; from?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Delays are capped: staggered entrances longer than ~0.4 s read as lag.
    Animated.timing(v, { toValue: 1, duration: motion.slow, delay: Math.min(delay, 120), easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
