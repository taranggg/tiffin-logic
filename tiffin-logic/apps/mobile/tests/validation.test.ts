import { describe, expect, it } from 'vitest';
import { LIMITS, budgetTightness, clampPantry, firstInvalidStep, hasErrors, parseRupees, passwordStrength, perMealPreview, stepErrors, QUESTIONS, questionIndex, FIELD_STEP, validateBudget, validateChat, validateEmail, validatePassword, validatePlanner, type PlannerDraft } from '../src/logic/validation';

const good: PlannerDraft = {
  budget: '1000',
  days: 7,
  slots: ['breakfast', 'lunch', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diets: ['veg'],
  goal: 'balanced',
};

describe('parseRupees', () => {
  it.each([
    ['1000', 1000],
    ['₹1,000', 1000],
    [' 1 500 ', 1500],
    ['', 0],
    ['abc', 0],
  ])('%j → %d', (input, out) => expect(parseRupees(input)).toBe(out));

  it('caps a pasted long number at 7 digits', () => {
    expect(parseRupees('98765432101')).toBe(9876543);
  });
});

describe('validateBudget', () => {
  it('asks for an amount when empty', () => {
    expect(validateBudget('')).toMatch(/Enter how much/);
    expect(validateBudget('   ')).toMatch(/Enter how much/);
    expect(validateBudget('0')).toMatch(/Enter how much/);
  });
  it('rejects below the minimum with the minimum in the message', () => {
    expect(validateBudget('50')).toBe('The smallest plan we can make is ₹100.');
  });
  it('rejects above the maximum', () => {
    expect(validateBudget('60000')).toMatch(/under ₹50,000/);
  });
  it('accepts the edges', () => {
    expect(validateBudget(String(LIMITS.budgetMin))).toBeUndefined();
    expect(validateBudget(String(LIMITS.budgetMax))).toBeUndefined();
  });
});

describe('validatePlanner', () => {
  it('passes a complete draft', () => {
    expect(validatePlanner(good)).toEqual({});
    expect(hasErrors(validatePlanner(good))).toBe(false);
  });
  it('flags every missing piece', () => {
    const errors = validatePlanner({ ...good, budget: '', days: 0, slots: [], adults: 0, appliances: [] });
    expect(Object.keys(errors).sort()).toEqual(['appliances', 'budget', 'days', 'people', 'slots']);
  });
  it('rejects fractional or too many days', () => {
    expect(validatePlanner({ ...good, days: 2.5 }).days).toBeDefined();
    expect(validatePlanner({ ...good, diets: [] }).diets).toBeDefined();
    expect(validatePlanner({ ...good, diets: ['veg', 'egg'] }).diets).toBeUndefined();
    expect(firstInvalidStep(validatePlanner({ ...good, diets: [] }))).toBe(QUESTIONS.indexOf('diet'));
    expect(validatePlanner({ ...good, days: 32 }).days).toBeDefined();
    expect(validatePlanner({ ...good, days: 31 }).days).toBeUndefined();
  });
  it('limits household size', () => {
    expect(validatePlanner({ ...good, adults: 13 }).people).toMatch(/up to 12 adults/);
    expect(validatePlanner({ ...good, children: 9 }).people).toBeDefined();
    expect(validatePlanner({ ...good, children: -1 }).people).toBeDefined();
  });
});

describe('wizard steps', () => {
  const errors = validatePlanner({ ...good, slots: [], appliances: [] });
  it('splits errors by the step that owns them', () => {
    expect(stepErrors(errors, 0)).toEqual({});
    expect(stepErrors(errors, 1)).toEqual({});
    expect(Object.keys(stepErrors(errors, 2))).toEqual(['slots']);
    expect(Object.keys(stepErrors(errors, 4))).toEqual(['appliances']);
  });
  it('asks one question per screen, ending on the review', () => {
    expect(QUESTIONS[0]).toBe('budget');
    expect(QUESTIONS[QUESTIONS.length - 1]).toBe('review');
    expect(questionIndex('kitchen')).toBe(4);
    expect(questionIndex(undefined)).toBe(0);
    expect(questionIndex(99)).toBe(QUESTIONS.length - 1);
    // Every field's question exists and comes before the review.
    for (const step of Object.values(FIELD_STEP)) expect(step).toBeLessThan(QUESTIONS.length - 1);
  });
  it('jumps back to the earliest broken step', () => {
    expect(firstInvalidStep(errors)).toBe(2);
    expect(firstInvalidStep({ appliances: 'x', budget: 'y' })).toBe(0);
    expect(firstInvalidStep({})).toBeNull();
  });
});

describe('per-meal preview', () => {
  it('divides by days × meals × people', () => {
    expect(perMealPreview('1000', 7, 3, 1)).toBe(48);
    expect(perMealPreview('1000', 7, 3, 2)).toBe(24);
  });
  it('is 0 without a budget and never divides by zero', () => {
    expect(perMealPreview('', 7, 3, 1)).toBe(0);
    expect(perMealPreview('700', 0, 0, 0)).toBe(700);
  });
  it('grades tightness', () => {
    expect(budgetTightness(0)).toBe('ok');
    expect(budgetTightness(8)).toBe('very_tight');
    expect(budgetTightness(12)).toBe('tight');
    expect(budgetTightness(23)).toBe('tight');
    expect(budgetTightness(24)).toBe('ok');
  });
});

describe('accounts', () => {
  it('validates emails', () => {
    expect(validateEmail('')).toMatch(/Enter your email/);
    expect(validateEmail('priya@')).toMatch(/incomplete/);
    expect(validateEmail('priya@gmail')).toMatch(/incomplete/);
    expect(validateEmail('  priya@gmail.com ')).toBeUndefined();
  });
  it('only enforces length on sign up', () => {
    expect(validatePassword('', 'signin')).toMatch(/Enter your password/);
    expect(validatePassword('abc', 'signin')).toBeUndefined();
    expect(validatePassword('abcdefg', 'signup')).toMatch(/at least 8/);
    expect(validatePassword('abcdefgh', 'signup')).toBeUndefined();
  });
  it('scores password strength 0–3', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('abcdef')).toBe(1);
    expect(passwordStrength('abcdefghij')).toBe(2);
    expect(passwordStrength('abcdefgh12')).toBe(3);
  });
});

describe('chat and pantry', () => {
  it('validates chat messages', () => {
    expect(validateChat('  ')).toMatch(/Type what/);
    expect(validateChat('cheaper dinners')).toBeUndefined();
    expect(validateChat('x'.repeat(301))).toMatch(/under 300 characters \(301 now\)/);
  });
  it('clamps pantry quantities to what the server accepts', () => {
    expect(clampPantry(10)).toBe(50);
    expect(clampPantry(99_999)).toBe(20_000);
    expect(clampPantry(250.6)).toBe(251);
    expect(clampPantry(Number.NaN)).toBe(50);
  });
});
