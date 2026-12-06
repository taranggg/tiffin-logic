import React from 'react';
import { type StyleProp, Text, type TextStyle } from 'react-native';
import { type as typography } from '../../../theme';

type TextProps = { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export function Display({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.display, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H1({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h1, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H2({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h2, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H3({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h3, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Body({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.body, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Small({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.small, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Caption({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.caption, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Label({ children, style }: TextProps) {
  return <Text style={[typography.label, style]}>{children}</Text>;
}
/** Every rupee and gram: Mukta Bold with tabular figures, so columns line up. */
export function Money({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.moneySm, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
