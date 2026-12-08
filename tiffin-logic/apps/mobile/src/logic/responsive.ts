/**
 * Screen sizes. Phones are the design's home. Bigger screens are not a
 * stretched phone: they keep the same type, colour and shapes, but the
 * furniture moves to suit the room.
 *
 *  - phone   bottom glass tab bar, one column.
 *  - tablet  a slim navigation rail on the left, one comfortable column
 *            (two once the window is wide enough, e.g. a landscape iPad).
 *  - web     a sidebar with the wordmark, and pages that use two columns:
 *            the main thing on the left, a summary panel beside it.
 *
 * Type is never scaled up: a 15 pt body reads the same on a laptop as on a
 * phone held at arm's length. Width is spent on layout, not on bigger letters.
 */
export type FormFactor = 'phone' | 'tablet' | 'web';
export type NavStyle = 'bar' | 'rail' | 'sidebar';

/** Window width (dp / CSS px) at which each form factor starts. */
export const BREAKPOINTS = { tablet: 600, web: 1024 } as const;
/** Window width from which pages lay out in two columns. */
export const SPLIT_MIN = 960;

/** Width of the left navigation on bigger screens. */
export const NAV_WIDTH = { bar: 0, rail: 88, sidebar: 232 } as const;

export type Layout = {
  formFactor: FormFactor;
  nav: NavStyle;
  /** Two-column pages: main content plus a side panel. */
  split: boolean;
  /** Screen margin. */
  gutter: number;
  /** Widest a single reading column grows (forms, chat, lists). */
  readMax: number;
  /** Widest a two-column page grows. */
  wideMax: number;
};

const LAYOUTS: Record<FormFactor, Omit<Layout, 'formFactor' | 'split'>> = {
  phone: { nav: 'bar', gutter: 20, readMax: 560, wideMax: 560 },
  tablet: { nav: 'rail', gutter: 32, readMax: 640, wideMax: 1040 },
  web: { nav: 'sidebar', gutter: 40, readMax: 680, wideMax: 1120 },
};

export function formFactorFor(width: number): FormFactor {
  if (width >= BREAKPOINTS.web) return 'web';
  if (width >= BREAKPOINTS.tablet) return 'tablet';
  return 'phone';
}

export function layoutFor(width: number): Layout {
  const formFactor = formFactorFor(width);
  return { formFactor, split: width >= SPLIT_MIN, ...LAYOUTS[formFactor] };
}
