/**
 * Design tokens — "a modern Indian food journal with a friendly meal-planning
 * companion".
 *
 * One rule set for every screen, so things line up:
 *  - Colour: five brand colours (below) and tints of them. No other hues.
 *  - Space: a 4-pt scale. Screen gutters are always `space.gutter` (20).
 *  - Type: Fraunces for titles and dish names, Mukta for everything else.
 *    Money uses Mukta Bold with tabular figures, never a monospace face.
 *  - Shape: inputs and cards share `radius.md`; chips and buttons are pills.
 *  - Controls: every button is `control.lg` (54) or `control.md` (44) tall,
 *    every row icon is `icon.md` (22) in the same weight.
 *
 *  Ink Black       #011627  primary text, navigation, strong contrast
 *  Porcelain       #FDFFFC  main background and breathing space
 *  Light Sea Green #2EC4B6  positive states, progress, selected controls
 *  Punch Red       #E71D36  primary actions, energetic food accents
 *  Amber Glow      #FF9F1C  highlights, labels, playful emphasis
 */
export const colors = {
  // surfaces
  paper: '#FDFFFC',
  paperWarm: '#FBF7EE',
  paperDeep: '#F4EFE3',
  surface: '#FFFFFF',
  white: '#FFFFFF',

  // ink
  ink: '#011627',
  inkSoft: '#3A4A5A',
  inkFaint: '#6F7B87',
  line: '#E4E0D6',
  lineSoft: '#EFECE4',

  // Punch Red
  red: '#E71D36',
  redDark: '#B8132A',
  redSoft: '#FCE3E5',
  redMist: '#FEF2F3',

  // Light Sea Green
  teal: '#2EC4B6',
  tealDark: '#0F7A70',
  tealSoft: '#D5F3EF',
  tealMist: '#EAF8F6',

  // Amber Glow
  amber: '#FF9F1C',
  amberDark: '#B86A06',
  amberSoft: '#FFEACB',
  amberMist: '#FFF5E6',

  // illustration-only neutrals
  steel: '#C9CED3',
  steelDark: '#8E979F',
  leaf: '#3E8E41',

  overlay: 'rgba(1, 22, 39, 0.42)',
};

export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  gutter: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
};

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};

export const control = {
  lg: 54,
  md: 44,
  sm: 34,
};

export const icon = {
  sm: 16,
  md: 22,
  lg: 28,
};

/** Font family names — must match the keys registered in `useFonts()` (App.tsx). */
export const font = {
  display: 'Fraunces-SemiBold',
  displayBold: 'Fraunces-Bold',
  body: 'Mukta-Regular',
  bodyMedium: 'Mukta-Medium',
  bodySemi: 'Mukta-SemiBold',
  bodyBold: 'Mukta-Bold',
  /** Kept for the odd receipt detail; the UI itself does not use mono. */
  mono: 'IBMPlexMono-Medium',
  monoSemi: 'IBMPlexMono-SemiBold',
};

const tabular = { fontVariant: ['tabular-nums' as const] };

export const type = {
  hero: { fontFamily: font.displayBold, fontSize: 40, lineHeight: 46, color: colors.ink, letterSpacing: -0.8 },
  display: { fontFamily: font.displayBold, fontSize: 30, lineHeight: 36, color: colors.ink, letterSpacing: -0.5 },
  h1: { fontFamily: font.displayBold, fontSize: 24, lineHeight: 30, color: colors.ink, letterSpacing: -0.3 },
  h2: { fontFamily: font.displayBold, fontSize: 19, lineHeight: 25, color: colors.ink },
  h3: { fontFamily: font.bodyBold, fontSize: 16, lineHeight: 22, color: colors.ink },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: colors.inkSoft },
  bodyStrong: { fontFamily: font.bodySemi, fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontFamily: font.bodyMedium, fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },
  caption: { fontFamily: font.body, fontSize: 12.5, lineHeight: 17, color: colors.inkFaint },
  label: { fontFamily: font.bodyBold, fontSize: 12, lineHeight: 16, color: colors.inkFaint, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  button: { fontFamily: font.bodyBold, fontSize: 17, lineHeight: 22, color: colors.white },
  money: { fontFamily: font.bodyBold, fontSize: 24, lineHeight: 30, color: colors.ink, ...tabular },
  moneySm: { fontFamily: font.bodyBold, fontSize: 15, lineHeight: 20, color: colors.ink, ...tabular },
  mono: { fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18, color: colors.inkSoft, ...tabular },
};

export const shadow = {
  soft: {
    shadowColor: '#011627',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  lift: {
    shadowColor: '#011627',
    shadowOpacity: 0.14,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  bar: {
    shadowColor: '#011627',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
};

/** Motion durations, so every fade and slide feels like the same app. */
export const motion = {
  fast: 160,
  /** Screen-to-screen slide. Short: navigation should feel instant. */
  nav: 180,
  base: 220,
  slow: 300,
};
