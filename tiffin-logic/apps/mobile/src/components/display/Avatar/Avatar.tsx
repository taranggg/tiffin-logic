import React from 'react';
import { Text, View } from 'react-native';
import { colors, font } from '../../../theme';

export function Avatar({ name, size = 40, tone = 'amber' }: { name: string; size?: number; tone?: 'amber' | 'teal' | 'red' }) {
  const initials = (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const bg = tone === 'teal' ? colors.tealSoft : tone === 'red' ? colors.red : colors.amber;
  const fg = tone === 'teal' ? colors.tealDark : colors.white;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={name}>
      <Text style={{ fontFamily: font.displayBold, fontSize: size * 0.38, color: fg }}>{initials}</Text>
    </View>
  );
}
