/**
 * Tiffin Buddy, the app's companion, drawn from the character sheet: a
 * brushed-steel tiffin with a wooden-grip handle, white cartoon gloves, a red
 * gingham scarf knotted at the side and red sneakers.
 *
 * Buddy has one pose per job in the app:
 *   planning  notepad and pencil      (planner, review)
 *   cooking   chef hat and spatula    (recipe, cook mode)
 *   saving    rupee bag and a heart   (budget wins, week wrap-up)
 *   eating    bowl and spoon          (today's meals)
 *   grocery   paper bag of veg        (shopping list)
 *   healthy   headband and dumbbell   (protein, goals)
 *   think · cheer (success) · wave · happy · oops · sleepy
 *
 *   <Mascot mood="cooking" size={96} />
 *   <MascotSays mood="think" text="Which meals should I plan?" />
 *
 * Motion is light: a slow idle bob, a blink every few seconds, and a small
 * pop when the mood changes. All of it stops when the OS asks for reduced motion.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors, font, radius, shadow, space } from '../theme';

export type Mood =
  | 'happy'
  | 'wave'
  | 'think'
  | 'cheer'
  | 'oops'
  | 'sleepy'
  | 'planning'
  | 'cooking'
  | 'saving'
  | 'eating'
  | 'grocery'
  | 'healthy';

/** Height of the drawing relative to its width. */
export const MASCOT_RATIO = 1.25;

const NATIVE = Platform.OS !== 'web';
const INK = colors.ink;
const STEEL_LINE = '#C9CED3';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setReduced(!!v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduced(!!v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

/* ------------------------------------------------------------------ */
/* Pose table                                                          */
/* ------------------------------------------------------------------ */

type Eye = 'round' | 'arc' | 'wide' | 'sleep';
type MouthShape = 'open' | 'smile' | 'small' | 'wavy' | 'o';
type Arm = { d: string; hand: [number, number] };

const DOWN_L: Arm = { d: 'M31 84 C 24 90, 22 100, 24 106', hand: [24, 108] };
const DOWN_R: Arm = { d: 'M89 84 C 96 90, 98 100, 96 106', hand: [96, 108] };
const UP_L: Arm = { d: 'M31 82 C 22 74, 16 62, 18 50', hand: [18, 47] };
const UP_R: Arm = { d: 'M89 82 C 98 74, 104 62, 102 50', hand: [102, 47] };

const POSES: Record<Mood, { eyes: [Eye, Eye]; mouth: MouthShape; arms: [Arm, Arm] }> = {
  happy: { eyes: ['round', 'round'], mouth: 'open', arms: [DOWN_L, DOWN_R] },
  wave: { eyes: ['round', 'round'], mouth: 'open', arms: [DOWN_L, UP_R] },
  cheer: { eyes: ['arc', 'arc'], mouth: 'open', arms: [UP_L, UP_R] },
  think: { eyes: ['round', 'round'], mouth: 'small', arms: [DOWN_L, { d: 'M89 88 C 100 90, 98 74, 88 70', hand: [86, 68] }] },
  oops: {
    eyes: ['wide', 'wide'],
    mouth: 'wavy',
    arms: [
      { d: 'M31 84 C 24 80, 16 74, 12 66', hand: [11, 63] },
      { d: 'M89 84 C 96 80, 104 74, 108 66', hand: [109, 63] },
    ],
  },
  sleepy: {
    eyes: ['sleep', 'sleep'],
    mouth: 'o',
    arms: [
      { d: 'M31 86 C 28 96, 36 104, 50 104', hand: [52, 104] },
      { d: 'M89 86 C 92 96, 84 104, 70 104', hand: [68, 104] },
    ],
  },
  planning: {
    eyes: ['round', 'arc'],
    mouth: 'smile',
    arms: [
      { d: 'M31 84 C 24 84, 20 76, 22 68', hand: [22, 66] },
      { d: 'M89 86 C 96 92, 100 96, 102 98', hand: [102, 99] },
    ],
  },
  cooking: { eyes: ['round', 'arc'], mouth: 'open', arms: [UP_L, { d: 'M89 84 C 96 82, 100 74, 98 66', hand: [98, 64] }] },
  saving: {
    eyes: ['arc', 'arc'],
    mouth: 'smile',
    arms: [
      { d: 'M31 86 C 34 96, 40 100, 46 102', hand: [46, 102] },
      { d: 'M89 86 C 86 96, 80 100, 74 102', hand: [74, 102] },
    ],
  },
  eating: {
    eyes: ['arc', 'arc'],
    mouth: 'smile',
    arms: [
      { d: 'M31 86 C 26 82, 30 70, 42 68', hand: [44, 68] },
      { d: 'M89 86 C 96 92, 100 96, 100 100', hand: [100, 101] },
    ],
  },
  grocery: { eyes: ['round', 'arc'], mouth: 'open', arms: [DOWN_L, { d: 'M89 86 C 96 92, 98 98, 98 102', hand: [98, 103] }] },
  healthy: { eyes: ['arc', 'arc'], mouth: 'open', arms: [DOWN_L, UP_R] },
};

/* ------------------------------------------------------------------ */
/* Parts                                                               */
/* ------------------------------------------------------------------ */

function Glove({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={6.2} fill={colors.white} stroke={INK} strokeWidth={1.8} />
      <Path d={`M${x - 2.2} ${y - 5} L ${x - 2.2} ${y - 1.4} M${x + 1.6} ${y - 5.4} L ${x + 1.6} ${y - 1.6}`} stroke={INK} strokeWidth={1.1} strokeLinecap="round" />
      <Ellipse cx={x - 5.4} cy={y + 1} rx={2.4} ry={1.8} fill={colors.white} stroke={INK} strokeWidth={1.4} />
    </G>
  );
}

function EyeShape({ kind, cx, cy, blink }: { kind: Eye; cx: number; cy: number; blink: boolean }) {
  if ((blink && (kind === 'round' || kind === 'wide')) || kind === 'sleep') {
    return <Path d={`M${cx - 4} ${cy} Q ${cx} ${cy + 3.2}, ${cx + 4} ${cy}`} stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />;
  }
  if (kind === 'arc') {
    return <Path d={`M${cx - 4.2} ${cy + 1.4} Q ${cx} ${cy - 4.2}, ${cx + 4.2} ${cy + 1.4}`} stroke={INK} strokeWidth={2.4} fill="none" strokeLinecap="round" />;
  }
  const big = kind === 'wide';
  return (
    <G>
      <Ellipse cx={cx} cy={cy} rx={big ? 4 : 3.4} ry={big ? 5 : 4.2} fill={INK} />
      <Circle cx={cx + 1.2} cy={cy - 1.6} r={1.3} fill={colors.white} />
    </G>
  );
}

function MouthPath({ kind }: { kind: MouthShape }) {
  switch (kind) {
    case 'open':
      return (
        <G>
          <Path d="M53 62 Q 60 72, 67 62 Z" fill={INK} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M56.4 66.6 Q 60 70, 63.6 66.6 Q 60 64.8, 56.4 66.6 Z" fill={colors.red} />
        </G>
      );
    case 'smile':
      return <Path d="M54 62 Q 60 67.5, 66 62" stroke={INK} strokeWidth={2.3} fill="none" strokeLinecap="round" />;
    case 'small':
      return <Path d="M56 64 Q 60.5 66.5, 64.5 63" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />;
    case 'wavy':
      return <Path d="M53 65 Q 56.5 61.5, 60 65 Q 63.5 68.5, 67 65" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />;
    default:
      return <Ellipse cx={60} cy={64.5} rx={2.4} ry={2} fill={INK} />;
  }
}

/** Props drawn behind the gloves (things being held). */
function HeldProps({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'planning':
      return (
        <G>
          {/* notepad */}
          <Rect x={96} y={74} width={21} height={28} rx={2.5} fill={colors.white} stroke={INK} strokeWidth={1.8} />
          <Path d="M100 74 L 100 71 M106 74 L 106 71 M112 74 L 112 71" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
          {[81, 88, 95].map((y) => (
            <G key={y}>
              <Path d={`M99.5 ${y} L 101 ${y + 1.6} L 103.6 ${y - 1.6}`} stroke={colors.amber} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <Path d={`M106 ${y} L 114 ${y}`} stroke={colors.line} strokeWidth={1.6} strokeLinecap="round" />
            </G>
          ))}
          {/* pencil */}
          <G transform="rotate(-25 22 60)">
            <Rect x={19.5} y={44} width={5} height={20} rx={1} fill={colors.amber} stroke={INK} strokeWidth={1.4} />
            <Path d="M19.5 44 L 22 38.5 L 24.5 44 Z" fill={colors.paperDeep} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
          </G>
        </G>
      );
    case 'cooking':
      return (
        <G>
          <Path d="M18 47 L 15 27" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
          <Rect x={8} y={12} width={13} height={16} rx={3} fill={colors.steelDark} stroke={INK} strokeWidth={1.8} transform="rotate(-8 14 20)" />
          <Path d="M12 16 L 12 24 M15.5 15.5 L 15.5 23.5" stroke={colors.white} strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />
        </G>
      );
    case 'eating':
      return (
        <G>
          {/* bowl of poha */}
          <Path d="M86 92 Q 101 84, 116 92 Z" fill={colors.amber} stroke={INK} strokeWidth={1.4} />
          <Circle cx={96} cy={89} r={1.2} fill={colors.leaf} />
          <Circle cx={104} cy={87.5} r={1.2} fill={colors.leaf} />
          <Circle cx={109} cy={90} r={1.1} fill={colors.leaf} />
          <Path d="M85 92 L 117 92 Q 115 102, 101 102 Q 87 102, 85 92 Z" fill={colors.red} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          {/* spoon */}
          <Path d="M44 68 L 52 60" stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <Ellipse cx={53.5} cy={58.5} rx={3} ry={2} fill={STEEL_LINE} stroke={INK} strokeWidth={1.2} transform="rotate(-45 53.5 58.5)" />
        </G>
      );
    case 'grocery':
      return (
        <G>
          <Path d="M100 82 C 98 72, 104 68, 106 74 C 108 66, 114 70, 110 80 Z" fill={colors.leaf} stroke={INK} strokeWidth={1.4} />
          <Circle cx={95} cy={81} r={5} fill={colors.red} stroke={INK} strokeWidth={1.4} />
          <Path d="M88 84 L 115 84 L 113 114 L 90 114 Z" fill={colors.amberSoft} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <Path d="M88 84 L 92 88 L 111 88 L 115 84" stroke={INK} strokeWidth={1.2} fill="none" opacity={0.5} />
        </G>
      );
    case 'healthy':
      return (
        <G>
          <Path d="M91 47 L 113 47" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
          <Rect x={88} y={40} width={5} height={14} rx={1.5} fill={colors.inkSoft} stroke={INK} strokeWidth={1.4} />
          <Rect x={111} y={40} width={5} height={14} rx={1.5} fill={colors.inkSoft} stroke={INK} strokeWidth={1.4} />
        </G>
      );
    default:
      return null;
  }
}

/** Props drawn in front of everything (hats, bags held against the body, marks in the air). */
function FrontProps({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'cooking':
      return (
        <G>
          <Circle cx={47} cy={22} r={8} fill={colors.white} stroke={INK} strokeWidth={1.8} />
          <Circle cx={73} cy={22} r={8} fill={colors.white} stroke={INK} strokeWidth={1.8} />
          <Circle cx={60} cy={15} r={10.5} fill={colors.white} stroke={INK} strokeWidth={1.8} />
          <Rect x={42} y={24} width={36} height={11} rx={3} fill={colors.white} stroke={INK} strokeWidth={1.8} />
          <Path d="M44 25 L 76 25" stroke={colors.white} strokeWidth={3} />
        </G>
      );
    case 'saving':
      return (
        <G>
          <Path d="M52 92 Q 60 96, 68 92 L 66 88 Q 60 90, 54 88 Z" fill={colors.amberDark} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
          <Path d="M54 93 C 38 98, 40 120, 60 120 C 80 120, 82 98, 66 93 Z" fill={colors.amber} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <SvgText x={60} y={113} fontSize={15} fontWeight="bold" fill={INK} textAnchor="middle">
            ₹
          </SvgText>
          <Path d="M102 22 C 102 18, 107 17, 108 21 C 109 17, 114 18, 114 22 C 114 27, 108 30, 108 31 C 108 30, 102 27, 102 22 Z" fill={colors.red} />
        </G>
      );
    case 'healthy':
      return (
        <G>
          <Rect x={28} y={45} width={64} height={7} rx={3} fill={colors.red} stroke={INK} strokeWidth={1.8} />
          <Path d="M29 48 L 19 42 L 21 52 Z" fill={colors.red} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M8 70 L 14 72 M7 78 L 14 78" stroke={colors.tealDark} strokeWidth={1.8} strokeLinecap="round" />
        </G>
      );
    case 'think':
      return (
        <SvgText x={102} y={34} fontSize={20} fontWeight="bold" fill={colors.red} textAnchor="middle">
          ?
        </SvgText>
      );
    case 'cheer':
      return (
        <G stroke={colors.amber} strokeWidth={2.4} strokeLinecap="round">
          <Path d="M12 34 L 7 28" />
          <Path d="M20 30 L 19 22" />
          <Path d="M108 34 L 113 28" />
          <Path d="M100 30 L 101 22" />
        </G>
      );
    case 'oops':
      return <Path d="M86 42 C 83 47, 83 50, 86 50 C 89 50, 89 47, 86 42 Z" fill={colors.teal} stroke={colors.tealDark} strokeWidth={1} />;
    case 'sleepy':
      return (
        <G stroke={colors.tealDark} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Path d="M92 22 L 100 22 L 92 30 L 100 30" strokeWidth={2} />
          <Path d="M103 10 L 109 10 L 103 16 L 109 16" strokeWidth={1.6} />
        </G>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* The drawing                                                         */
/* ------------------------------------------------------------------ */

/** Tiffin Buddy, drawn. Pure SVG, no animation: use <Mascot> for the live one. */
export function MascotArt({ mood = 'happy', size = 96, blink = false }: { mood?: Mood; size?: number; blink?: boolean }) {
  const pose = POSES[mood] ?? POSES.happy;
  const rim = (y: number) => <Rect x={25} y={y - 3.5} width={70} height={7} rx={3.5} fill="url(#tb-rim)" stroke={INK} strokeWidth={2} />;
  return (
    <Svg width={size} height={size * MASCOT_RATIO} viewBox="0 0 120 150">
      <Defs>
        <LinearGradient id="tb-steel" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#8E979F" />
          <Stop offset="0.16" stopColor="#E9ECEE" />
          <Stop offset="0.38" stopColor="#C2C8CD" />
          <Stop offset="0.58" stopColor="#F5F7F8" />
          <Stop offset="0.82" stopColor="#B4BBC1" />
          <Stop offset="1" stopColor="#7F8890" />
        </LinearGradient>
        <LinearGradient id="tb-rim" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#7F8890" />
          <Stop offset="0.3" stopColor="#F5F7F8" />
          <Stop offset="0.7" stopColor="#C7CDD2" />
          <Stop offset="1" stopColor="#7F8890" />
        </LinearGradient>
        <Pattern id="tb-gingham" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <Rect width={6} height={6} fill={colors.white} />
          <Rect width={3} height={6} fill={colors.red} opacity={0.6} />
          <Rect width={6} height={3} fill={colors.red} opacity={0.6} />
        </Pattern>
      </Defs>

      {/* ground shadow */}
      <Ellipse cx={60} cy={145} rx={28} ry={3} fill={INK} opacity={0.08} />

      {/* legs and red sneakers */}
      <Path d="M49 125 L 46 136 M71 125 L 74 136" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <Path d="M37 140 Q 37 133, 45 133 L 49 133 Q 54 133, 54 138 L 54 141 L 37 141 Z" fill={colors.red} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M37 140 Q 37 136, 41.5 135 L 41.5 141 Z" fill={colors.white} />
      <Rect x={36} y={140} width={19} height={3.6} rx={1.8} fill={colors.white} stroke={INK} strokeWidth={1.4} />
      <Path d="M66 138 Q 66 133, 71 133 L 75 133 Q 83 133, 83 140 L 83 141 L 66 141 Z" fill={colors.red} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M83 140 Q 83 136, 78.5 135 L 78.5 141 Z" fill={colors.white} />
      <Rect x={65} y={140} width={19} height={3.6} rx={1.8} fill={colors.white} stroke={INK} strokeWidth={1.4} />

      {/* handle with a wooden grip */}
      <Path d="M42 40 L 42 16 Q 42 10, 48 10 L 72 10 Q 78 10, 78 16 L 78 40" stroke={INK} strokeWidth={7} fill="none" strokeLinejoin="round" />
      <Path d="M42 40 L 42 16 Q 42 10, 48 10 L 72 10 Q 78 10, 78 16 L 78 40" stroke={STEEL_LINE} strokeWidth={3.6} fill="none" strokeLinejoin="round" />
      <Rect x={50} y={7} width={20} height={6} rx={3} fill={colors.amberDark} stroke={INK} strokeWidth={1.6} />

      {/* body: lid, three tiers */}
      <Path d="M31 40 C 31 29, 89 29, 89 40 Z" fill="url(#tb-steel)" stroke={INK} strokeWidth={2} />
      <Rect x={28.5} y={38} width={63} height={88} rx={12} fill="url(#tb-steel)" stroke={INK} strokeWidth={2.4} />
      <Rect x={35} y={46} width={4.5} height={74} rx={2} fill={colors.white} opacity={0.55} />
      {rim(40)}
      {rim(75)}
      {rim(103)}

      {/* face */}
      <EyeShape kind={pose.eyes[0]} cx={51} cy={mood === 'think' ? 54 : 55} blink={blink} />
      <EyeShape kind={pose.eyes[1]} cx={69} cy={mood === 'think' ? 54 : 55} blink={blink} />
      <Ellipse cx={42.5} cy={62.5} rx={4.2} ry={2.6} fill={colors.red} opacity={0.38} />
      <Ellipse cx={77.5} cy={62.5} rx={4.2} ry={2.6} fill={colors.red} opacity={0.38} />
      <MouthPath kind={pose.mouth} />

      {/* gingham scarf, knotted on the left */}
      <Path d="M27.5 106 Q 60 115, 92.5 106 L 92.5 116 Q 60 125, 27.5 116 Z" fill="url(#tb-gingham)" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M26 109 L 12 101 L 16 115 Z" fill="url(#tb-gingham)" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d="M26 113 L 14 123 L 24 124 Z" fill="url(#tb-gingham)" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <Circle cx={27} cy={111} r={4.8} fill={colors.red} stroke={INK} strokeWidth={1.6} />

      <HeldProps mood={mood} />

      {/* arms and gloves */}
      {pose.arms.map((a, i) => (
        <G key={i}>
          <Path d={a.d} stroke={INK} strokeWidth={3.6} fill="none" strokeLinecap="round" />
          <Glove x={a.hand[0]} y={a.hand[1]} />
        </G>
      ))}

      <FrontProps mood={mood} />
    </Svg>
  );
}

/** Just the face, for small round avatars (chat). */
export function MascotFace({ size = 34 }: { size?: number }) {
  // Frame x 26..94, y 20..88 of the 120x150 drawing.
  const w = (size * 120) / 68;
  return (
    <View style={{ width: size, height: size, overflow: 'hidden' }} pointerEvents="none">
      <View style={{ position: 'absolute', left: (-26 / 120) * w, top: (-20 / 150) * w * MASCOT_RATIO }}>
        <MascotArt size={w} />
      </View>
    </View>
  );
}

/** The live Tiffin Buddy: bobs, blinks and pops when the mood changes. */
export function Mascot({
  mood = 'happy',
  size = 96,
  style,
  still = false,
  testID,
}: {
  mood?: Mood;
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** Skip the idle animation (lists, small sizes). */
  still?: boolean;
  testID?: string;
}) {
  const reduced = useReducedMotion();
  const animate = !still && !reduced;
  const bob = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (!animate) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
        Animated.timing(bob, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, bob]);

  useEffect(() => {
    if (!animate) return;
    let t: ReturnType<typeof setTimeout>;
    const schedule = () => {
      t = setTimeout(() => {
        setBlink(true);
        t = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 140);
      }, 2600 + Math.random() * 2400);
    };
    schedule();
    return () => clearTimeout(t);
  }, [animate]);

  const first = useRef(true);
  useEffect(() => {
    if (!animate) return;
    if (first.current) {
      first.current = false;
      pop.setValue(0.85);
    } else pop.setValue(0.92);
    Animated.spring(pop, { toValue: 1, speed: 18, bounciness: 12, useNativeDriver: NATIVE }).start();
    if (mood === 'wave' || mood === 'cheer' || mood === 'healthy') {
      tilt.setValue(0);
      Animated.sequence(
        [1, -1, 0.6, -0.6, 0].map((toValue) => Animated.timing(tilt, { toValue, duration: 110, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })),
      ).start();
    }
  }, [mood, animate, pop, tilt]);

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
      style={[
        { width: size, height: size * MASCOT_RATIO },
        style,
        {
          transform: [
            { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.03] }) },
            { scale: pop },
            { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) },
          ],
        },
      ]}
    >
      <MascotArt mood={mood} size={size} blink={blink} />
    </Animated.View>
  );
}

/**
 * Tiffin Buddy with a speech bubble. The bubble pops in again whenever
 * `text` changes, so each new question or reaction reads as Buddy speaking.
 */
export function MascotSays({
  text,
  sub,
  mood = 'happy',
  size = 68,
  style,
  tone = 'white',
  titleFont,
  testID,
  children,
}: {
  text: string;
  sub?: string;
  mood?: Mood;
  size?: number;
  style?: StyleProp<ViewStyle>;
  tone?: 'white' | 'amber' | 'teal';
  /** Override the title face (Devanagari needs Mukta, not Fraunces). */
  titleFont?: string;
  testID?: string;
  /** Extra content inside the bubble, under the text. */
  children?: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    v.setValue(0);
    Animated.spring(v, { toValue: 1, speed: 22, bounciness: 6, useNativeDriver: NATIVE }).start();
  }, [text, v, reduced]);
  const bg = tone === 'amber' ? colors.amberMist : tone === 'teal' ? colors.tealMist : colors.surface;
  const border = tone === 'amber' ? colors.amberSoft : tone === 'teal' ? colors.tealSoft : colors.lineSoft;
  return (
    <View style={[styles.says, style]} testID={testID}>
      <Mascot mood={mood} size={size} />
      <Animated.View
        style={[
          styles.bubble,
          { backgroundColor: bg, borderColor: border },
          { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }, { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] },
        ]}
        accessibilityLiveRegion="polite"
      >
        <View style={[styles.tail, { backgroundColor: bg, borderColor: border }]} />
        <Text style={[styles.bubbleText, titleFont ? { fontFamily: titleFont } : null]} accessibilityRole="header">
          {text}
        </Text>
        {sub ? <Text style={styles.bubbleSub}>{sub}</Text> : null}
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  says: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  bubble: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    borderBottomLeftRadius: radius.xs,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginBottom: space.xl,
    ...shadow.soft,
  },
  tail: {
    position: 'absolute',
    left: -7,
    bottom: 10,
    width: 12,
    height: 12,
    borderLeftWidth: 1.5,
    borderBottomWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
  bubbleText: { fontFamily: font.display, fontSize: 21, lineHeight: 27, color: colors.ink },
  bubbleSub: { fontFamily: font.body, fontSize: 14.5, lineHeight: 20, color: colors.inkSoft, marginTop: 4 },
});
