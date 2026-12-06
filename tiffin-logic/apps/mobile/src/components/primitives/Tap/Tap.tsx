import React, { useRef } from 'react';
import { Animated, Platform, Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { haptic } from '../../../services';

const NATIVE = Platform.OS !== 'web';

/**
 * A Pressable that gives a soft squash on touch — every tappable thing in the
 * app uses it so taps feel acknowledged even before the network answers.
 */
const CHOICE_ROLES = ['checkbox', 'radio', 'switch', 'tab'];

export function Tap({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  scaleTo = 0.96,
  hitSlop,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  testID,
  feedback,
}: {
  /** Haptic on press. Defaults to a selection tick for checkboxes, radios, switches and tabs. */
  feedback?: 'select' | 'tap' | 'none';
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  hitSlop?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'checkbox' | 'switch' | 'link' | 'tab' | 'radio';
  accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean; busy?: boolean; expanded?: boolean };
  testID?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: NATIVE, speed: 40, bounciness: 8 }).start();
  const [outer, inner] = splitLayout(style);
  return (
    <Pressable
      style={outer}
      onPress={
        onPress
          ? () => {
              if (feedback === 'select' || (feedback === undefined && CHOICE_ROLES.includes(accessibilityRole))) haptic.select();
              else if (feedback === 'tap') haptic.tap();
              onPress();
            }
          : undefined
      }
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      testID={testID}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * How a tappable sits in its parent (flex, width, margins, position) has to
 * live on the Pressable itself; how it looks stays on the animated inner view.
 * Without this, `style={{ flex: 1 }}` on a button never reaches the row.
 */
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
]);
export function splitLayout(style: StyleProp<ViewStyle>): [ViewStyle, ViewStyle] {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  // The inner view fills whatever width the outer was given.
  if (outer.flex !== undefined || outer.width !== undefined || outer.minWidth !== undefined || outer.alignSelf === 'stretch') inner.flexGrow = 1;
  return [outer as ViewStyle, inner as ViewStyle];
}
