/**
 * Hand-drawn accents from the design direction: dry-brush strokes behind
 * buttons and labels, the little amber "sparkle", wavy ink rules, organic
 * blobs and the torn receipt edge. All vector, so they stay crisp at any size
 * and tint with the palette instead of shipping as images.
 */
import React, { useState } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../../theme';

/* ------------------------------------------------------------------ */
/* Brush stroke                                                        */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Stretch-to-box SVG                                                  */
/* ------------------------------------------------------------------ */

/**
 * Draws `children` (paths in a `viewBox` coordinate space) stretched to fill
 * its box. The box is measured and the Svg gets pixel sizes: on iOS/Android,
 * react-native-svg's `width="100%"` inside an absolutely filled view can size
 * itself from the viewBox instead of the box, so a 200×56 brush behind a
 * button grew into a screen-tall blob. Nothing draws until the size is known.
 */
function StretchSvg({ viewBox, style, children }: { viewBox: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const w = Math.round(width);
    const h = Math.round(height);
    setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
  };
  return (
    <View pointerEvents="none" onLayout={onLayout} style={style}>
      {size && size.w > 0 && size.h > 0 ? (
        <Svg width={size.w} height={size.h} viewBox={viewBox} preserveAspectRatio="none">
          {children}
        </Svg>
      ) : null}
    </View>
  );
}

const FILL = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

/**
 * Three hand-tuned dry-brush silhouettes. Drawn in a 200×56 box and stretched
 * to fit; the ragged ends and soft wobble survive stretching because they are
 * small relative to the box.
 */
const BRUSH_PATHS = [
  // 0 — wide button stroke, tail flicks on both ends
  'M9 9 C 48 4, 120 3, 188 7 C 194 8, 197 12, 195 17 C 199 22, 196 27, 199 31 C 197 37, 199 42, 193 47 C 150 52, 80 53, 14 50 C 8 49, 5 45, 7 41 C 1 37, 4 32, 1 27 C 4 22, 0 17, 4 13 C 5 11, 6 10, 9 9 Z M 2 44 C 5 45, 8 46, 11 46 L 10 48 C 6 48, 3 47, 2 44 Z M 190 6 C 194 4, 197 4, 199 6 L 196 8 Z',
  // 1 — label highlight, slightly tilted with a frayed right edge
  'M6 14 C 50 8, 130 6, 190 10 C 196 13, 192 18, 197 22 C 193 27, 199 31, 194 36 C 197 41, 192 44, 186 46 C 130 50, 60 51, 10 48 C 4 46, 6 41, 2 37 C 5 32, 1 27, 4 22 C 2 18, 3 15, 6 14 Z',
  // 2 — chunky blob-brush, used for big footers
  'M12 6 C 70 1, 140 2, 186 5 C 196 7, 199 16, 197 26 C 199 36, 197 46, 186 50 C 130 55, 70 55, 16 51 C 5 49, 1 40, 3 29 C 1 18, 3 9, 12 6 Z',
];

export function BrushShape({
  color,
  variant = 0,
  style,
}: {
  color: string;
  variant?: 0 | 1 | 2;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <StretchSvg viewBox="0 0 200 56" style={[FILL, style]}>
      <Path d={BRUSH_PATHS[variant]} fill={color} />
    </StretchSvg>
  );
}

/** Wrap a short line of text in a dry-brush highlight. */
export function BrushLabel({
  children,
  color = colors.amberSoft,
  variant = 1,
  style,
}: {
  children: React.ReactNode;
  color?: string;
  variant?: 0 | 1 | 2;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7 }, style]}>
      <BrushShape color={color} variant={variant} />
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Sparkle — three fanned strokes beside a title                       */
/* ------------------------------------------------------------------ */

export function Sparkle({
  color = colors.amber,
  size = 18,
  flip = false,
  style,
}: {
  color?: string;
  size?: number;
  /** Mirror so the strokes fan to the left (for marks on the left side). */
  flip?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size, transform: flip ? [{ scaleX: -1 }] : undefined }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M5 9 L 9 2" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
        <Path d="M9 13 L 17 8" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
        <Path d="M9 19 L 18 19" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** Red "motion" ticks used around the hero illustration. */
export function Flick({ color = colors.red, size = 30, style }: { color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 30 30">
        <Path d="M6 26 C 4 18, 6 10, 11 4 C 12 3, 14 4, 13 6 C 9 12, 8 19, 9 25 C 9 27, 7 28, 6 26 Z" fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
        <Path d="M16 26 C 16 20, 18 14, 23 9 C 24 8, 26 9, 25 11 C 21 15, 19 21, 19 26 C 19 28, 16 28, 16 26 Z" fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Lines                                                               */
/* ------------------------------------------------------------------ */

/** A hand-inked wavy divider that spans its container. */
export function WavyRule({
  color = colors.line,
  style,
  strokeWidth = 1.6,
}: {
  color?: string;
  style?: StyleProp<ViewStyle>;
  strokeWidth?: number;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  let d = '';
  if (w > 0) {
    // A gentle sine with a slowly drifting amplitude reads as hand-inked.
    const pts: string[] = [];
    for (let x = 0; x <= w; x += 3) {
      const amp = 1.6 + 0.6 * Math.sin(x / 47);
      pts.push(`${x.toFixed(0)} ${(4 + amp * Math.sin(x / 7)).toFixed(2)}`);
    }
    d = `M${pts.join(' L')}`;
  }
  return (
    <View onLayout={onLayout} style={[{ height: 8, width: '100%' }, style]}>
      {w > 0 ? (
        <Svg width={w} height={8}>
          <Path d={d} stroke={color} strokeWidth={strokeWidth} fill="none" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
}

/** Loose squiggle used to underline a word ("Within budget", "Your budget"). */
export function Squiggle({
  width = 90,
  color = colors.amber,
  double = false,
  style,
}: {
  width?: number;
  color?: string;
  double?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const h = double ? 12 : 7;
  return (
    <View pointerEvents="none" style={[{ width, height: h }, style]}>
      <Svg width={width} height={h} viewBox={`0 0 100 ${h}`} preserveAspectRatio="none">
        <Path d="M2 4 C 20 1, 35 6, 52 3 S 85 2, 98 4" stroke={color} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        {double ? <Path d="M8 10 C 28 7, 45 11, 62 9 S 84 8, 94 10" stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round" /> : null}
      </Svg>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Shapes                                                              */
/* ------------------------------------------------------------------ */

const BLOB_PATHS = [
  'M48 6 C 70 -2, 98 6, 104 26 C 110 44, 96 58, 74 60 C 52 62, 20 62, 8 46 C -4 30, 26 14, 48 6 Z',
  'M30 4 C 56 -3, 96 3, 106 22 C 114 40, 92 60, 62 61 C 34 62, 2 54, 1 34 C 0 18, 10 9, 30 4 Z',
];

/** Organic blob, stretched to its box. Day badges, hero backdrop, tiles. */
export function Blob({
  color = colors.tealSoft,
  variant = 0,
  style,
}: {
  color?: string;
  variant?: 0 | 1;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <StretchSvg viewBox="0 0 110 62" style={[FILL, style]}>
      <Path d={BLOB_PATHS[variant]} fill={color} />
    </StretchSvg>
  );
}

/** The big teal swoosh behind the welcome illustration. */
export function HeroSwoosh({ color = colors.teal, style }: { color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <StretchSvg viewBox="0 0 300 200" style={[{ position: 'absolute' }, style]}>
      <Path
        d="M300 10 C 250 -6, 190 12, 150 40 C 110 66, 70 64, 40 90 C 6 120, 10 170, 60 186 C 120 204, 220 196, 300 188 Z"
        fill={color}
        opacity={0.88}
      />
    </StretchSvg>
  );
}

/** Scalloped top edge of the grocery receipt. */
export function ReceiptEdge({ color = colors.surface, style }: { color?: string; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  let d = '';
  if (w > 0) {
    const r = 6;
    d = `M0 ${r * 2}`;
    for (let x = 0; x < w; x += r * 2) d += ` A ${r} ${r} 0 0 1 ${x + r * 2} ${r * 2}`;
    d += ` L ${w} ${r * 2 + 2} L 0 ${r * 2 + 2} Z`;
  }
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={[{ height: 14, width: '100%' }, style]}>
      {w > 0 ? (
        <Svg width={w} height={14}>
          <Path d={d} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}

/** Wavy bottom edge laid over a hero photo so it melts into the page. */
export function WaveEdge({ color = colors.paper, height = 28, style }: { color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <StretchSvg viewBox="0 0 400 30" style={[{ position: 'absolute', left: 0, right: 0, bottom: -1, height }, style]}>
      <Path d="M0 18 C 60 4, 110 26, 180 16 C 250 6, 300 2, 340 12 C 365 18, 385 14, 400 6 L 400 30 L 0 30 Z" fill={color} />
    </StretchSvg>
  );
}
