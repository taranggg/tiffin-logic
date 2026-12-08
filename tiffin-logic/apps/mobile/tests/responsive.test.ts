import { describe, expect, it } from 'vitest';
import { formFactorFor, layoutFor } from '../src/logic/responsive';

describe('responsive layout', () => {
  it('splits widths into phone, tablet and web', () => {
    expect(formFactorFor(375)).toBe('phone');
    expect(formFactorFor(599)).toBe('phone');
    expect(formFactorFor(600)).toBe('tablet');
    expect(formFactorFor(820)).toBe('tablet');
    expect(formFactorFor(1023)).toBe('tablet');
    expect(formFactorFor(1024)).toBe('web');
    expect(formFactorFor(1470)).toBe('web');
  });

  it('leaves phones exactly as designed', () => {
    const phone = layoutFor(390);
    expect(phone.nav).toBe('bar');
    expect(phone.split).toBe(false);
    expect(phone.gutter).toBe(20);
    expect(phone.readMax).toBe(560);
  });

  it('moves navigation to the side on bigger screens', () => {
    expect(layoutFor(820).nav).toBe('rail');
    expect(layoutFor(1440).nav).toBe('sidebar');
  });

  it('uses two columns only when there is room for them', () => {
    expect(layoutFor(820).split).toBe(false); // iPad portrait: one column
    expect(layoutFor(1180).split).toBe(true); // iPad landscape
    expect(layoutFor(1440).split).toBe(true);
    expect(layoutFor(1440).wideMax).toBeGreaterThan(layoutFor(1440).readMax);
  });
});
