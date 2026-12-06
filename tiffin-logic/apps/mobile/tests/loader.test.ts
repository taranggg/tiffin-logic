import { describe, expect, it } from 'vitest';
import {
  BUSY_MIN_VISIBLE_MS,
  DISHES,
  DRAW_MS,
  ERASE_MS,
  HOLD_MS,
  SLOT_MS,
  busyLabel,
  hideDelay,
  loaderFrame,
} from '../src/logic/loader';

describe('food loader animation', () => {
  it('starts with nothing drawn on the first dish', () => {
    expect(loaderFrame(0)).toEqual({ dish: 0, from: 0, to: 0 });
  });

  it('draws the stroke in, holds it, then wipes it away from the start', () => {
    const mid = loaderFrame(DRAW_MS / 2);
    expect(mid.from).toBe(0);
    expect(mid.to).toBeCloseTo(0.5, 5);
    expect(loaderFrame(DRAW_MS + HOLD_MS / 2)).toEqual({ dish: 0, from: 0, to: 1 });
    const wiping = loaderFrame(DRAW_MS + HOLD_MS + ERASE_MS / 2);
    expect(wiping.from).toBeCloseTo(0.5, 5);
    expect(wiping.to).toBe(1);
    expect(loaderFrame(DRAW_MS + HOLD_MS + ERASE_MS + 10)).toEqual({ dish: 0, from: 1, to: 1 });
  });

  it('only ever grows while drawing', () => {
    let last = -1;
    for (let t = 0; t <= DRAW_MS; t += 25) {
      const { to } = loaderFrame(t);
      expect(to).toBeGreaterThanOrEqual(last);
      last = to;
    }
  });

  it('moves through all six dishes and loops', () => {
    const dishes = Array.from({ length: DISHES }, (_, i) => loaderFrame(i * SLOT_MS + 1).dish);
    expect(dishes).toEqual([0, 1, 2, 3, 4, 5]);
    expect(loaderFrame(DISHES * SLOT_MS + 1).dish).toBe(0);
    expect(loaderFrame(-100).dish).toBe(0);
  });
});

describe('loading overlay timing', () => {
  it('stays up for a minimum time once shown, so it never blinks', () => {
    expect(hideDelay(1000, 1100)).toBe(BUSY_MIN_VISIBLE_MS - 100);
    expect(hideDelay(1000, 1000 + BUSY_MIN_VISIBLE_MS + 50)).toBe(0);
    expect(hideDelay(null, 5000)).toBe(0);
  });

  it('says what the newest job is doing', () => {
    expect(busyLabel([])).toBe('One moment…');
    expect(busyLabel([{ id: 1, label: 'Opening the recipe…' }, { id: 2, label: 'Swapping the dish…' }])).toBe('Swapping the dish…');
    expect(busyLabel([{ id: 1, label: '' }])).toBe('One moment…');
  });
});
