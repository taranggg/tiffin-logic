import { describe, expect, it } from 'vitest';
import { missingHindi, translate } from '../src/logic/copy';

describe('copy', () => {
  it('has a Hindi line for every English one', () => {
    expect(missingHindi()).toEqual([]);
  });
  it('fills placeholders in both languages', () => {
    expect(translate('en', 'planner.people.many', { n: 3 })).toBe('Cooking for 3. I will scale every recipe.');
    expect(translate('hi', 'intro.step', { n: 2, total: 3 })).toBe('3 में से 2');
  });
  it('keeps unknown placeholders visible rather than printing "undefined"', () => {
    expect(translate('en', 'today.streak', {})).toBe('{n}-day cooking streak');
  });
});
