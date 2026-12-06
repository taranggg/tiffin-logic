import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radius, shadow, space } from '../../../theme';

/** A soft surface for grouped content. One look for every card in the app. */
export function Card({ children, style, tone = 'white' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'warm' | 'teal' | 'amber' }) {
  const bg = tone === 'warm' ? colors.paperWarm : tone === 'teal' ? colors.tealMist : tone === 'amber' ? colors.amberMist : colors.surface;
  return <View style={[styles.card, { backgroundColor: bg }, tone === 'white' && styles.cardBorder, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: space.lg },
  cardBorder: { borderWidth: 1, borderColor: colors.lineSoft, ...shadow.soft },
});
