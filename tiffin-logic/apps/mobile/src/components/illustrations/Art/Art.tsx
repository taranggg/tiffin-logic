/**
 * Illustrations drawn in SVG: the steel tiffin carrier, cooking pots, herb
 * sprigs, the checked kitchen cloth and a small set of ingredient portraits
 * for the pantry and grocery list. Food *dishes* stay photographic
 * (see food.ts); these are the friendly props around them.
 */
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { colors } from '../../../theme';

type Box = { size?: number; style?: StyleProp<ViewStyle> };

/* ------------------------------------------------------------------ */
/* Brand mark — a three-tier tiffin, red lids                          */
/* ------------------------------------------------------------------ */

export function TiffinMark({ size = 30, style, tone = 'brand' }: Box & { tone?: 'brand' | 'white' }) {
  const lid = tone === 'white' ? colors.white : colors.red;
  const body = tone === 'white' ? 'rgba(255,255,255,0.75)' : colors.amber;
  const ink = tone === 'white' ? colors.white : colors.ink;
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Path d="M10 7 C 10 2, 22 2, 22 7" stroke={ink} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Rect x={6} y={7} width={20} height={6.5} rx={2} fill={lid} stroke={ink} strokeWidth={1.6} />
        <Rect x={6} y={14.5} width={20} height={6.5} rx={2} fill={body} stroke={ink} strokeWidth={1.6} />
        <Rect x={6} y={22} width={20} height={6.5} rx={2} fill={lid} stroke={ink} strokeWidth={1.6} />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Hero tiffin carrier                                                 */
/* ------------------------------------------------------------------ */

export function TiffinCarrier({ width = 150, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  const height = width * 1.32;
  const tier = (y: number, h: number) => (
    <G>
      <Rect x={14} y={y} width={92} height={h} rx={8} fill="url(#steel)" />
      {/* rolled rim */}
      <Rect x={10} y={y - 3} width={100} height={8} rx={4} fill="url(#rim)" />
      {/* highlight */}
      <Rect x={30} y={y + 8} width={6} height={h - 16} rx={3} fill="#FFFFFF" opacity={0.7} />
    </G>
  );
  return (
    <View style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 120 158">
        <Defs>
          <LinearGradient id="steel" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#7F8890" />
            <Stop offset="0.18" stopColor="#E9ECEE" />
            <Stop offset="0.4" stopColor="#B4BBC1" />
            <Stop offset="0.62" stopColor="#F3F5F6" />
            <Stop offset="0.85" stopColor="#A2AAB1" />
            <Stop offset="1" stopColor="#6E777F" />
          </LinearGradient>
          <LinearGradient id="rim" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#6E777F" />
            <Stop offset="0.3" stopColor="#F5F7F8" />
            <Stop offset="0.7" stopColor="#C7CDD2" />
            <Stop offset="1" stopColor="#6E777F" />
          </LinearGradient>
        </Defs>
        {/* handle */}
        <Path d="M30 30 L 30 10 C 30 2, 90 2, 90 10 L 90 30" stroke="#8E979F" strokeWidth={5} fill="none" strokeLinecap="round" />
        <Path d="M30 30 L 30 10 C 30 2, 90 2, 90 10 L 90 30" stroke="#E9ECEE" strokeWidth={2} fill="none" strokeLinecap="round" />
        {/* side clamps */}
        <Rect x={4} y={30} width={6} height={118} rx={3} fill="url(#rim)" />
        <Rect x={110} y={30} width={6} height={118} rx={3} fill="url(#rim)" />
        {/* lid */}
        <Path d="M16 34 C 20 24, 100 24, 104 34 Z" fill="url(#steel)" />
        {tier(34, 34)}
        {tier(72, 36)}
        {tier(112, 38)}
        {/* little brand badge on the middle tier */}
        <Rect x={68} y={80} width={20} height={20} rx={5} fill={colors.paper} />
        <Rect x={72} y={84} width={12} height={3.6} rx={1.2} fill={colors.red} />
        <Rect x={72} y={88.2} width={12} height={3.6} rx={1.2} fill={colors.amber} />
        <Rect x={72} y={92.4} width={12} height={3.6} rx={1.2} fill={colors.red} />
      </Svg>
    </View>
  );
}

/** A folded red-and-white checked kitchen cloth. */
export function CheckCloth({ width = 120, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  const height = width * 0.75;
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <Svg width={width} height={height} viewBox="0 0 120 90">
        <Defs>
          <Pattern id="gingham" width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
            <Rect width={12} height={12} fill="#FFFFFF" />
            <Rect width={6} height={12} fill={colors.red} opacity={0.55} />
            <Rect width={12} height={6} fill={colors.red} opacity={0.55} />
          </Pattern>
        </Defs>
        <Path
          d="M10 30 C 30 14, 60 8, 92 4 C 104 3, 116 10, 118 22 L 120 90 L 0 90 C 4 70, 2 48, 10 30 Z"
          fill="url(#gingham)"
        />
        <Path d="M10 30 C 30 14, 60 8, 92 4" stroke="#FFFFFF" strokeWidth={2} fill="none" opacity={0.7} />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Herbs & veg                                                         */
/* ------------------------------------------------------------------ */

/** Coriander / parsley sprig — a curving stem with paired leaves. */
export function Sprig({ size = 60, style, rotate = '0deg' }: Box & { rotate?: string }) {
  const leaf = (x: number, y: number, r: number, s = 1) => (
    <G transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <Path d="M0 0 C 4 -8, 14 -9, 16 -2 C 18 4, 10 8, 0 0 Z" fill={colors.leaf} />
      <Path d="M0 0 C 6 -3, 10 -3, 15 -2" stroke="#2C6B2F" strokeWidth={0.8} fill="none" />
    </G>
  );
  return (
    <View pointerEvents="none" style={[{ width: size, height: size, transform: [{ rotate }] }, style]}>
      <Svg width={size} height={size} viewBox="0 0 60 60">
        <Path d="M8 58 C 18 44, 26 30, 44 6" stroke="#2C6B2F" strokeWidth={1.8} fill="none" strokeLinecap="round" />
        {leaf(14, 48, -40)}
        {leaf(20, 40, -150, 0.9)}
        {leaf(26, 30, -30, 0.95)}
        {leaf(32, 24, -160, 0.85)}
        {leaf(38, 14, -50, 0.8)}
        {leaf(42, 8, -120, 0.7)}
      </Svg>
    </View>
  );
}

export function Tomato({ size = 44, style }: Box) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 44 44">
        <Ellipse cx={22} cy={25} rx={18} ry={16} fill={colors.red} />
        <Ellipse cx={15} cy={20} rx={4} ry={2.5} fill="#FFFFFF" opacity={0.35} transform="rotate(-30 15 20)" />
        <Path d="M22 11 L 18 6 L 22 9 L 26 5 L 24 10 L 31 9 L 25 13 L 22 16 L 19 13 L 13 9 Z" fill={colors.leaf} />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Cookware                                                            */
/* ------------------------------------------------------------------ */

/** Amber handled pot with a lid — the planner's header illustration. */
export function Pot({ size = 64, style }: Box) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size * 0.8 }, style]}>
      <Svg width={size} height={size * 0.8} viewBox="0 0 80 64">
        <Path d="M60 30 L 78 24" stroke={colors.ink} strokeWidth={4} strokeLinecap="round" />
        <Path d="M10 26 L 62 26 L 58 54 C 57 58, 54 60, 50 60 L 22 60 C 18 60, 15 58, 14 54 Z" fill={colors.amber} stroke={colors.ink} strokeWidth={2} />
        <Path d="M18 32 L 20 52" stroke="#FFFFFF" strokeWidth={2.4} opacity={0.55} strokeLinecap="round" />
        <Path d="M8 26 C 12 14, 60 14, 64 26 Z" fill="#FFB84D" stroke={colors.ink} strokeWidth={2} />
        <Circle cx={36} cy={14} r={3.4} fill={colors.ink} />
      </Svg>
    </View>
  );
}

/** Red frying pan with a puff of steam — Plan Chat's header illustration. */
export function Pan({ size = 72, style }: Box) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size * 0.72 }, style]}>
      <Svg width={size} height={size * 0.72} viewBox="0 0 90 64">
        <Path d="M30 22 C 26 16, 34 12, 30 6" stroke={colors.inkFaint} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M40 22 C 36 16, 44 12, 40 4" stroke={colors.inkFaint} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M50 22 C 46 16, 54 12, 50 6" stroke={colors.inkFaint} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Path d="M64 38 L 88 30" stroke={colors.ink} strokeWidth={5} strokeLinecap="round" />
        <Path d="M8 32 L 70 32 C 70 46, 60 56, 40 56 C 20 56, 8 46, 8 32 Z" fill={colors.red} stroke={colors.ink} strokeWidth={2} />
        <Ellipse cx={39} cy={32} rx={31} ry={5} fill={colors.amber} stroke={colors.ink} strokeWidth={2} />
        <Circle cx={30} cy={31} r={2.2} fill="#FFFFFF" />
        <Circle cx={44} cy={33} r={1.8} fill={colors.leaf} />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Ingredient portraits                                                */
/* ------------------------------------------------------------------ */

export type IngredientKind =
  | 'flour'
  | 'rice'
  | 'dal'
  | 'grain'
  | 'onion'
  | 'tomato'
  | 'potato'
  | 'greens'
  | 'veg'
  | 'milk'
  | 'paneer'
  | 'egg'
  | 'meat'
  | 'oil'
  | 'spice'
  | 'fruit'
  | 'packet';

/** Pick a portrait for an ingredient from its id, name and shop section. */
export function ingredientKind(id: string, name = '', section = ''): { kind: IngredientKind; tint?: string } {
  const hay = `${id} ${name}`.toLowerCase();
  const has = (...words: string[]) => words.some((w) => hay.includes(w));
  if (has('onion', 'shallot')) return { kind: 'onion' };
  if (has('tomato')) return { kind: 'tomato' };
  if (has('potato', 'aloo', 'sweet potato')) return { kind: 'potato' };
  if (has('atta', 'flour', 'maida', 'besan', 'sooji', 'semolina', 'rava')) return { kind: 'flour', tint: has('besan') ? '#F2CF73' : has('sooji', 'rava', 'semolina') ? '#F3E2B0' : undefined };
  if (has('rice', 'poha', 'chawal')) return { kind: 'rice' };
  if (has('masoor')) return { kind: 'dal', tint: '#E2733A' };
  if (has('moong')) return { kind: 'dal', tint: '#E9C64A' };
  if (has('toor', 'arhar')) return { kind: 'dal', tint: '#EDB341' };
  if (has('rajma', 'kidney')) return { kind: 'dal', tint: '#8A2E2A' };
  if (has('chana', 'chickpea', 'chole')) return { kind: 'dal', tint: '#D7A55A' };
  if (has('urad')) return { kind: 'dal', tint: '#3B3B3B' };
  if (has('soya')) return { kind: 'dal', tint: '#D9A866' };
  if (has('dal', 'lentil')) return { kind: 'dal' };
  if (has('oats', 'dalia', 'millet', 'ragi', 'jowar', 'bajra', 'peanut', 'nut')) return { kind: 'grain' };
  if (has('milk', 'curd', 'dahi', 'yogurt', 'buttermilk')) return { kind: 'milk' };
  if (has('paneer', 'tofu', 'cheese', 'butter', 'ghee')) return { kind: 'paneer' };
  if (has('egg')) return { kind: 'egg' };
  if (has('chicken', 'mutton', 'fish', 'prawn', 'meat')) return { kind: 'meat' };
  if (has('oil')) return { kind: 'oil' };
  if (has('spinach', 'palak', 'methi', 'coriander', 'leaf', 'greens', 'mint', 'curry leaves')) return { kind: 'greens' };
  if (has('lemon', 'banana', 'apple', 'mango', 'fruit')) return { kind: 'fruit' };
  if (has('turmeric', 'haldi')) return { kind: 'spice', tint: '#F2B518' };
  if (has('chilli', 'chili', 'mirch')) return { kind: 'spice', tint: colors.red };
  if (has('salt', 'sugar')) return { kind: 'flour', tint: '#FFFFFF' };
  const s = section.toLowerCase();
  if (s.includes('spice') || s.includes('masala')) return { kind: 'spice' };
  if (s.includes('vegetable')) return { kind: 'veg' };
  if (s.includes('fruit')) return { kind: 'fruit' };
  if (s.includes('dairy')) return { kind: 'milk' };
  if (s.includes('meat')) return { kind: 'meat' };
  if (s.includes('pulse') || s.includes('lentil')) return { kind: 'dal' };
  if (s.includes('oil')) return { kind: 'oil' };
  if (s.includes('staple') || s.includes('grain')) return { kind: 'grain' };
  return { kind: 'packet' };
}

/** A wooden bowl heaped with something, seen from a 3/4 angle. */
function HeapBowl({ heap, speck }: { heap: string; speck?: string }) {
  return (
    <G>
      <Ellipse cx={30} cy={33} rx={24} ry={8} fill={heap} />
      <Path d="M10 32 C 14 18, 46 18, 50 32 Z" fill={heap} />
      {speck ? (
        <G fill={speck}>
          <Circle cx={22} cy={27} r={1.1} />
          <Circle cx={30} cy={24} r={1.1} />
          <Circle cx={37} cy={28} r={1.1} />
          <Circle cx={27} cy={31} r={1.1} />
          <Circle cx={41} cy={31} r={1.1} />
          <Circle cx={18} cy={31} r={1.1} />
        </G>
      ) : null}
      <Path d="M5 33 C 6 47, 18 54, 30 54 C 42 54, 54 47, 55 33 Z" fill="#B9773E" />
      <Path d="M5 33 C 6 47, 18 54, 30 54" stroke="#8E5527" strokeWidth={1.5} fill="none" />
      <Ellipse cx={30} cy={33} rx={25} ry={4} fill="none" stroke="#D59A5E" strokeWidth={2} />
    </G>
  );
}

export function IngredientArt({ id, name, section, size = 48, style }: Box & { id: string; name?: string; section?: string }) {
  const { kind, tint } = ingredientKind(id, name, section);
  let art: React.ReactNode;
  switch (kind) {
    case 'flour':
      art = <HeapBowl heap={tint ?? '#F7F2E6'} />;
      break;
    case 'rice':
      art = <HeapBowl heap="#FBFAF4" speck="#E3DDCB" />;
      break;
    case 'dal':
      art = <HeapBowl heap={tint ?? '#EDB341'} speck="rgba(0,0,0,0.15)" />;
      break;
    case 'grain':
      art = <HeapBowl heap={tint ?? '#D9B77A'} speck="#B08A4C" />;
      break;
    case 'onion':
      art = (
        <G>
          <Path d="M30 8 C 31 12, 30 14, 30 16" stroke="#6E8B3D" strokeWidth={2} fill="none" />
          <Path d="M30 16 C 48 18, 54 36, 46 46 C 40 54, 20 54, 14 46 C 6 36, 12 18, 30 16 Z" fill="#8E2C5A" />
          <Path d="M30 18 C 24 28, 24 42, 28 52" stroke="#C25B8B" strokeWidth={1.4} fill="none" />
          <Path d="M30 18 C 38 28, 38 42, 34 52" stroke="#C25B8B" strokeWidth={1.4} fill="none" />
          <Ellipse cx={20} cy={32} rx={3} ry={6} fill="#FFFFFF" opacity={0.25} />
        </G>
      );
      break;
    case 'tomato':
      art = (
        <G>
          <Ellipse cx={30} cy={34} rx={22} ry={18} fill={colors.red} />
          <Ellipse cx={21} cy={28} rx={5} ry={3} fill="#FFFFFF" opacity={0.35} transform="rotate(-30 21 28)" />
          <Path d="M30 18 L 25 12 L 30 15 L 35 10 L 33 16 L 41 15 L 34 20 L 30 23 L 26 20 L 19 15 Z" fill={colors.leaf} />
        </G>
      );
      break;
    case 'potato':
      art = (
        <G>
          <Path d="M10 34 C 8 22, 26 14, 40 18 C 54 22, 56 40, 44 48 C 32 56, 12 48, 10 34 Z" fill="#C8955A" />
          <Circle cx={24} cy={30} r={1.4} fill="#8E5E2E" />
          <Circle cx={38} cy={36} r={1.4} fill="#8E5E2E" />
          <Circle cx={30} cy={44} r={1.2} fill="#8E5E2E" />
        </G>
      );
      break;
    case 'greens':
    case 'veg':
      art = (
        <G>
          <Path d="M30 52 C 10 44, 8 22, 22 10 C 26 26, 28 38, 30 52 Z" fill={colors.leaf} />
          <Path d="M30 52 C 50 44, 52 22, 38 10 C 34 26, 32 38, 30 52 Z" fill="#5FA85F" />
          <Path d="M30 52 C 28 34, 30 20, 30 8" stroke="#2C6B2F" strokeWidth={1.6} fill="none" />
        </G>
      );
      break;
    case 'milk':
      art = (
        <G>
          <Rect x={20} y={6} width={20} height={8} rx={2} fill={colors.teal} />
          <Path d="M20 14 L 40 14 L 44 24 L 44 52 C 44 54, 42 56, 40 56 L 20 56 C 18 56, 16 54, 16 52 L 16 24 Z" fill="#FFFFFF" stroke={colors.inkFaint} strokeWidth={1.6} />
          <Rect x={16} y={32} width={28} height={12} fill={colors.tealSoft} />
        </G>
      );
      break;
    case 'paneer':
      art = (
        <G>
          <Path d="M12 26 L 34 18 L 50 26 L 28 34 Z" fill="#FFFDF4" stroke="#E5DCC2" strokeWidth={1.4} />
          <Path d="M12 26 L 28 34 L 28 50 L 12 42 Z" fill="#F4EBD3" stroke="#E5DCC2" strokeWidth={1.4} />
          <Path d="M28 34 L 50 26 L 50 42 L 28 50 Z" fill="#EBDFC0" stroke="#E5DCC2" strokeWidth={1.4} />
        </G>
      );
      break;
    case 'egg':
      art = (
        <G>
          <Ellipse cx={24} cy={34} rx={12} ry={16} fill="#F6EBDD" stroke="#E2D2BA" strokeWidth={1.4} />
          <Ellipse cx={38} cy={38} rx={11} ry={14} fill="#FFFDF8" stroke="#E2D2BA" strokeWidth={1.4} />
        </G>
      );
      break;
    case 'meat':
      art = (
        <G>
          <Path d="M14 36 C 10 22, 30 12, 42 20 C 52 26, 48 44, 36 48 C 26 52, 16 46, 14 36 Z" fill="#D4685B" />
          <Path d="M20 34 C 26 28, 34 28, 40 32" stroke="#F3C1B6" strokeWidth={2} fill="none" />
        </G>
      );
      break;
    case 'oil':
      art = (
        <G>
          <Rect x={25} y={6} width={10} height={7} rx={2} fill={colors.red} />
          <Path d="M25 13 L 35 13 L 36 20 C 42 22, 44 26, 44 32 L 44 52 C 44 54, 42 56, 40 56 L 20 56 C 18 56, 16 54, 16 52 L 16 32 C 16 26, 18 22, 24 20 Z" fill="#F7C948" opacity={0.95} stroke="#C99A1E" strokeWidth={1.4} />
          <Rect x={18} y={34} width={24} height={10} fill="#FFFFFF" opacity={0.7} />
        </G>
      );
      break;
    case 'spice':
      art = (
        <G>
          <Path d="M6 50 C 14 30, 22 20, 30 18 C 38 20, 46 30, 54 50 Z" fill={tint ?? colors.amber} />
          <Ellipse cx={30} cy={50} rx={26} ry={4} fill={tint ?? colors.amber} />
          <Path d="M22 30 C 26 26, 30 24, 34 26" stroke="#FFFFFF" strokeWidth={1.6} opacity={0.4} fill="none" />
        </G>
      );
      break;
    case 'fruit':
      art = (
        <G>
          <Ellipse cx={30} cy={34} rx={18} ry={14} fill="#F4D03F" />
          <Ellipse cx={24} cy={30} rx={4} ry={2.4} fill="#FFFFFF" opacity={0.4} />
          <Path d="M30 20 C 34 14, 40 14, 42 16 C 38 20, 34 20, 30 20 Z" fill={colors.leaf} />
        </G>
      );
      break;
    default:
      art = (
        <G>
          <Path d="M16 16 L 44 16 L 46 52 L 14 52 Z" fill={colors.amberSoft} stroke={colors.amber} strokeWidth={1.6} />
          <Path d="M16 16 L 22 10 L 38 10 L 44 16" fill={colors.amber} />
          <Rect x={20} y={28} width={20} height={10} rx={2} fill="#FFFFFF" />
        </G>
      );
  }
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 60 60">
        {art}
      </Svg>
    </View>
  );
}
