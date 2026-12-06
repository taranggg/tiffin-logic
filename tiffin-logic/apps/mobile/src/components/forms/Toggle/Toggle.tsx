import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { haptic } from '../../../services';
import { colors, shadow } from '../../../theme';

/** On/off switch drawn to match the palette (teal track when on). */
export function Toggle({ value, onChange, label, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: value ? 1 : 0, useNativeDriver: false, speed: 24, bounciness: 6 }).start();
  }, [value, x]);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onChange(!value);
      }}
      accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} hitSlop={8} testID={testID}>
      <Animated.View style={[styles.toggle, { backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.teal] }) }]}>
        <Animated.View style={[styles.toggleKnob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, ...shadow.soft },
});
