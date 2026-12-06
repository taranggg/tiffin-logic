/**
 * Timing for the one loader the app uses: the food line-drawing in a
 * full-screen overlay. Pure, unit-tested in tests/loader.test.ts.
 */

export const DISHES = 6;
export const DRAW_MS = 750;
export const HOLD_MS = 500;
export const ERASE_MS = 750;
/** One sixth of the original 14 s animation loop. */
export const SLOT_MS = 14033 / DISHES;

const ease = (x: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;

/**
 * Which dish is on screen and which part of its stroke is drawn (`from`..`to`,
 * as fractions of the path) at `ms` into the loop.
 */
export function loaderFrame(ms: number): { dish: number; from: number; to: number } {
  const t0 = Math.max(0, ms);
  const dish = Math.floor(t0 / SLOT_MS) % DISHES;
  const t = t0 % SLOT_MS;
  if (t < DRAW_MS) return { dish, from: 0, to: ease(t / DRAW_MS) };
  if (t < DRAW_MS + HOLD_MS) return { dish, from: 0, to: 1 };
  if (t < DRAW_MS + HOLD_MS + ERASE_MS) return { dish, from: ease((t - DRAW_MS - HOLD_MS) / ERASE_MS), to: 1 };
  return { dish, from: 1, to: 1 };
}

/** Work quicker than this never shows the overlay, so fast taps don't flash. */
export const BUSY_SHOW_DELAY_MS = 180;
/** Once shown, the overlay stays at least this long, so it never blinks. */
export const BUSY_MIN_VISIBLE_MS = 700;

/** How long to keep the overlay up after the last job finished. */
export function hideDelay(shownAt: number | null, now: number): number {
  if (shownAt === null) return 0;
  return Math.max(0, BUSY_MIN_VISIBLE_MS - (now - shownAt));
}

/** The sentence to show: the most recent job's label wins. */
export function busyLabel(jobs: { id: number; label: string }[], fallback = 'One moment…'): string {
  return jobs.length ? jobs[jobs.length - 1].label || fallback : fallback;
}
