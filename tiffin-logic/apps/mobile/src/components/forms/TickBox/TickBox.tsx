import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Check } from '../../../constants';
import { haptic } from '../../../services';
import { colors } from '../../../theme';

const NATIVE = Platform.OS !== 'web';

/** Square check box with a little pop when ticked. */
export function TickBox({ checked, onPress, label, size = 20 }: { checked: boolean; onPress: () => void; label?: string; size?: number }) {
  const pop = useRef(new Animated.Value(checked ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: checked ? 1 : 0, useNativeDriver: NATIVE, speed: 22, bounciness: 14 }).start();
  }, [checked, pop]);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
    >
      <View style={[styles.tick, { width: size, height: size }, checked && styles.tickOn]}>
        <Animated.View style={{ transform: [{ scale: pop }], opacity: pop }}>
          <Check size={size - 6} color={colors.white} weight="bold" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tick: { borderRadius: 5, borderWidth: 1.8, borderColor: colors.inkSoft, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: colors.teal, borderColor: colors.teal },
});
