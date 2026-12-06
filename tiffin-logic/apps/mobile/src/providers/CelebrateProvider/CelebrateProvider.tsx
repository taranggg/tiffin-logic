import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from '../../hooks';
import { haptic } from '../../services';
import { colors } from '../../theme';

/**
 * A short burst of confetti in the brand colours for real wins: the plan is
 * ready, the basket is full, a dish is cooked, the week is done.
 *
 *   const celebrate = useCelebrate();
 *   celebrate();
 *
 * It never blocks a tap (pointerEvents none), lasts about 1.6 s, and with
 * reduced motion on it is only the success haptic.
 */
const Ctx = createContext<() => void>(() => undefined);
export const useCelebrate = () => useContext(Ctx);

const PIECES = 28;
const COLORS = [colors.red, colors.amber, colors.teal, colors.amberSoft, colors.tealDark];
const NATIVE = Platform.OS !== 'web';

interface Piece {
  x: number;
  drift: number;
  size: number;
  color: string;
  delay: number;
  spin: number;
  round: boolean;
}

export function CelebrateProvider({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [burst, setBurst] = useState<{ id: number; pieces: Piece[] } | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const seq = useRef(0);

  const celebrate = useCallback(() => {
    haptic.success();
    if (reduced) return;
    seq.current += 1;
    const pieces: Piece[] = Array.from({ length: PIECES }, (_, i) => ({
      x: Math.random(),
      drift: (Math.random() - 0.5) * 120,
      size: 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      delay: Math.random() * 0.25,
      spin: (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360),
      round: i % 3 === 0,
    }));
    setBurst({ id: seq.current, pieces });
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => {
      if (finished) setBurst((b) => (b && b.id === seq.current ? null : b));
    });
  }, [reduced, progress]);

  const value = useMemo(() => celebrate, [celebrate]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {burst ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="confetti">
          {burst.pieces.map((p, i) => {
            const local = progress.interpolate({ inputRange: [0, p.delay, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
            return (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute',
                  left: p.x * width,
                  top: -20,
                  width: p.size,
                  height: p.round ? p.size : p.size * 1.6,
                  borderRadius: p.round ? p.size / 2 : 2,
                  backgroundColor: p.color,
                  opacity: progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
                  transform: [
                    { translateY: local.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.75] }) },
                    { translateX: local.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
                    { rotate: local.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
                  ],
                }}
              />
            );
          })}
        </View>
      ) : null}
    </Ctx.Provider>
  );
}
