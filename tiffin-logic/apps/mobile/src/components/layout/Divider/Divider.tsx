import React from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { colors } from '../../../theme';

export function Divider({ style, color = colors.line }: { style?: StyleProp<ViewStyle>; color?: string }) {
  return <View style={[{ height: 1, backgroundColor: color }, style]} />;
}
