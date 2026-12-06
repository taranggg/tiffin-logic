import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-location', () => ({}));

const { detectArea, locationAllowed, outsideRanchi } = await import('../src/services/location');

describe('location', () => {
  it('Ranchi prices note only shows outside Ranchi', () => {
    expect(outsideRanchi(undefined)).toBe(false);
    expect(outsideRanchi({ city: 'Ranchi', at: '' })).toBe(false);
    expect(outsideRanchi({ city: 'ranchi', region: 'Jharkhand', at: '' })).toBe(false);
    expect(outsideRanchi({ city: 'Pune', at: '' })).toBe(true);
  });

  it('on the web it says unsupported instead of asking or guessing', async () => {
    expect(await locationAllowed()).toBe(false);
    expect(await detectArea(true)).toEqual({ ok: false, reason: 'unsupported' });
  });
});
