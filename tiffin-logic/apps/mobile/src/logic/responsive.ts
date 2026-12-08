/**
 * Screen sizes. The app is designed for phones; tablets and the web reuse the
 * same layouts with a wider column and everything a little larger, so nothing
 * looks lost on a big screen. Phone values are the design's own (scale 1).
 */
export type FormFactor = 'phone' | 'tablet' | 'web';

/** Window width (dp / CSS px) at which each form factor starts. */
export const BREAKPOINTS = { tablet: 600, web: 1024 } as const;

export type Layout = {
  formFactor: FormFactor;
  /** Widest the content column grows. */
  contentMax: number;
  /** Multiplier for type, icons, art and spacing. Exactly 1 on phones. */
  scale: number;
};

const LAYOUTS: Record<FormFactor, Omit<Layout, 'formFactor'>> = {
  phone: { contentMax: 560, scale: 1 },
  tablet: { contentMax: 680, scale: 1.15 },
  web: { contentMax: 760, scale: 1.1 },
};

export function formFactorFor(width: number): FormFactor {
  if (width >= BREAKPOINTS.web) return 'web';
  if (width >= BREAKPOINTS.tablet) return 'tablet';
  return 'phone';
}

export function layoutFor(width: number): Layout {
  const formFactor = formFactorFor(width);
  return { formFactor, ...LAYOUTS[formFactor] };
}

/** Scales a size, rounded to a half point so text and lines stay crisp. */
export function scaled(n: number, scale: number): number {
  return scale === 1 ? n : Math.round(n * scale * 2) / 2;
}
