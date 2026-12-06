import { useRef } from 'react';
import { Animated, Platform } from 'react-native';
import { haptic } from '../services';

const NATIVE = Platform.OS !== 'web';

/** A gentle shake, used when a form is submitted with a problem. */
export function useShake(): [Animated.Value, () => void] {
  const x = useRef(new Animated.Value(0)).current;
  const shake = () => {
    haptic.error();
    x.setValue(0);
    Animated.sequence(
      [8, -8, 6, -6, 3, 0].map((toValue) => Animated.timing(x, { toValue, duration: 45, useNativeDriver: NATIVE })),
    ).start();
  };
  return [x, shake];
}
