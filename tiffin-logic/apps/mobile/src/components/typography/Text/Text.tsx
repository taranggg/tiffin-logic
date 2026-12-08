import React from 'react';
import { type StyleProp, Text as RNText, type TextStyle } from 'react-native';
import { type as typography } from '../../../theme';
import { useLayout } from '../../../hooks';

type Base = { fontSize: number; lineHeight: number };

/** The token's size, scaled up on tablets and the web (unchanged on phones). */
function Text({ base, style, numberOfLines, children }: { base: TextStyle & Base; style?: StyleProp<TextStyle>; numberOfLines?: number; children: React.ReactNode }) {
  const { scale, s } = useLayout();
  const sized = scale === 1 ? base : [base, { fontSize: s(base.fontSize), lineHeight: s(base.lineHeight) }];
  return <RNText style={[sized, style]} numberOfLines={numberOfLines}>{children}</RNText>;
}

type TextProps = { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export function Display({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.display} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H1({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.h1} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H2({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.h2} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H3({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.h3} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Body({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.body} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Small({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.small} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Caption({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.caption} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Label({ children, style }: TextProps) {
  return <Text base={typography.label} style={style}>{children}</Text>;
}
/** Every rupee and gram: Mukta Bold with tabular figures, so columns line up. */
export function Money({ children, style, numberOfLines }: TextProps) {
  return <Text base={typography.moneySm} style={style} numberOfLines={numberOfLines}>{children}</Text>;
}
