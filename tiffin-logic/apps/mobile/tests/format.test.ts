import { describe, expect, it } from 'vitest';
import { daysLabel, displayName, gramsWeight, peopleLabel, percent, rupees, titleCase } from '../src/utils';

describe('format', () => {
  it('formats rupees with Indian grouping', () => {
    expect(rupees(822.4)).toBe('₹822');
    expect(rupees(150000)).toBe('₹1,50,000');
  });
  it('formats weights for shopping', () => {
    expect(gramsWeight(250)).toBe('250 g');
    expect(gramsWeight(1000)).toBe('1 kg');
    expect(gramsWeight(1200)).toBe('1.2 kg');
  });
  it('reads days as weeks when it can', () => {
    expect(daysLabel(1)).toBe('1 day');
    expect(daysLabel(5)).toBe('5 days');
    expect(daysLabel(7)).toBe('1 week');
    expect(daysLabel(14)).toBe('2 weeks');
    expect(daysLabel(15)).toBe('15 days');
    expect(daysLabel(30)).toBe('1 month');
  });
  it('labels people', () => {
    expect(peopleLabel(1)).toBe('1 Adult');
    expect(peopleLabel(2, 1)).toBe('2 Adults, 1 Child');
    expect(peopleLabel(2, 3)).toBe('2 Adults, 3 Children');
  });
  it('turns an email into a name', () => {
    expect(displayName(null)).toBe('Guest cook');
    expect(displayName('priya.sharma99@gmail.com')).toBe('Priya Sharma');
    expect(displayName('e2e.tiffin@x.com')).toBe('Tiffin');
  });
  it('title-cases enum values and caps percents', () => {
    expect(titleCase('south_indian')).toBe('South Indian');
    expect(percent(3, 4)).toBe(75);
    expect(percent(5, 4)).toBe(100);
    expect(percent(1, 0)).toBe(0);
  });
});
