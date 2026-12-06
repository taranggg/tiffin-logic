import React from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

/** Lifts content above an absolutely positioned brush or blob (web paints those on top otherwise). */
export function Above({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ position: 'relative', zIndex: 1 }, style]}>{children}</View>;
}
