import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/**
 * Appliances Phosphor has no glyph for, drawn on Phosphor's 256 grid with its
 * duotone recipe (16px round stroke, 20% fill) so they sit in the same grid
 * as the stock icons without looking borrowed.
 */
type IconProps = { size?: number; color?: string; weight?: 'duotone' | 'regular' | 'bold' };

const stroke = (color: string, weight: IconProps['weight']) => ({
  stroke: color,
  strokeWidth: weight === 'bold' ? 24 : 16,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

/** Idli plate seen from above: a round tray with four cups around the stand's rod. */
export function IdliStand({ size = 24, color = '#000', weight = 'duotone' }: IconProps) {
  const s = stroke(color, weight);
  const cups: [number, number][] = [
    [128, 74],
    [182, 128],
    [128, 182],
    [74, 128],
  ];
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Circle cx={128} cy={128} r={96} fill="none" {...s} />
      {cups.map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={26} fill={weight === 'duotone' ? color : 'none'} fillOpacity={0.2} {...s} />
      ))}
      <Circle cx={128} cy={128} r={6} fill={color} />
    </Svg>
  );
}

/** Wet grinder: tapered drum with its stone roller, on a motor base. */
export function WetGrinder({ size = 24, color = '#000', weight = 'duotone' }: IconProps) {
  const s = stroke(color, weight);
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      {weight === 'duotone' ? <Rect x={40} y={180} width={176} height={44} rx={10} fill={color} opacity={0.2} /> : null}
      <Rect x={40} y={180} width={176} height={44} rx={10} fill="none" {...s} />
      <Path d="M58 84 L 72 180 M198 84 L 184 180" fill="none" {...s} />
      <Line x1={50} y1={84} x2={206} y2={84} {...s} />
      <Circle cx={128} cy={140} r={24} fill={weight === 'duotone' ? color : 'none'} fillOpacity={0.2} {...s} />
      <Path d="M128 116 L 128 44 M96 44 L 160 44" fill="none" {...s} />
    </Svg>
  );
}
