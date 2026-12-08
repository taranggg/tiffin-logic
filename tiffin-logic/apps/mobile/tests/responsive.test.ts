import { describe, expect, it } from 'vitest';
import { formFactorFor, layoutFor, scaled } from '../src/logic/responsive';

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
    expect(phone.scale).toBe(1);
    expect(phone.contentMax).toBe(560);
    expect(scaled(15, phone.scale)).toBe(15);
  });

  it('grows the column and sizes on bigger screens', () => {
    expect(layoutFor(820).contentMax).toBeGreaterThan(560);
    expect(layoutFor(1440).contentMax).toBeGreaterThan(layoutFor(820).contentMax);
    expect(scaled(40, 1.15)).toBe(46);
    expect(scaled(15, 1.1)).toBe(16.5);
  });
});
