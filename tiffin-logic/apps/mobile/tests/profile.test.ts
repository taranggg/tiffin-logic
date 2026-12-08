import { describe, expect, it } from 'vitest';
import type { Profile } from '../src/api/types';
import {
  ALLERGY_GROUPS,
  SETUP_STEPS,
  draftFromProfile,
  firstName,
  firstSetupStepWithError,
  groupOn,
  looseIds,
  newProfileDraft,
  planInputFromProfile,
  profileExtras,
  searchIngredients,
  setupStepErrors,
  toProfileInput,
  toggleGroup,
  toggleId,
  validatePhone,
  validateProfile,
  validateWeeklyBudget,
  type ProfileDraft,
} from '../src/logic/profile';

const good: ProfileDraft = {
  ...newProfileDraft(),
  fullName: 'Priya Sharma',
  city: 'Ranchi',
};

const saved: Profile = {
  user_id: 'u1',
  email: 'priya@example.com',
  full_name: 'Priya Sharma',
  phone: null,
  city: 'Patna',
  region: 'Bihar',
  language: 'hi',
  adults: 2,
  children: 1,
  diet: 'egg',
  diets: ['egg', 'veg'],
  allergies: ['peanuts'],
  dislikes: ['bitter_gourd'],
  appliances: ['stove', 'mixer'],
  cuisines: ['bihari'],
  spice_level: 'mild',
  skill: 'easy',
  goal: 'high_protein',
  slots: ['breakfast', 'dinner'],
  weekly_budget_inr: 1800,
  onboarded: true,
  onboarded_at: '2026-12-08T00:00:00Z',
  created_at: '2026-12-08T00:00:00Z',
  updated_at: '2026-12-08T00:00:00Z',
};

describe('validateProfile', () => {
  it('a filled-in draft has no errors', () => {
    expect(validateProfile(good)).toEqual({});
  });

  it('needs a name and a city', () => {
    const errors = validateProfile({ ...good, fullName: '  ', city: '' });
    expect(Object.keys(errors).sort()).toEqual(['city', 'fullName']);
  });

  it('flags empty choices on the step that owns them', () => {
    const errors = validateProfile({ ...good, diets: [], appliances: [], slots: [] });
    expect(setupStepErrors(errors, 'diet')).toHaveProperty('diets');
    expect(setupStepErrors(errors, 'kitchen')).toHaveProperty('appliances');
    expect(setupStepErrors(errors, 'routine')).toHaveProperty('slots');
    expect(firstSetupStepWithError(errors)).toBe('diet');
  });

  it('phone is optional but must look like one when given', () => {
    expect(validatePhone('')).toBeUndefined();
    expect(validatePhone('+91 98765 43210')).toBeUndefined();
    expect(validatePhone('9876543210')).toBeUndefined();
    expect(validatePhone('call me')).toBeTruthy();
    expect(validatePhone('12')).toBeTruthy();
  });

  it('weekly budget is optional but bounded', () => {
    expect(validateWeeklyBudget('')).toBeUndefined();
    expect(validateWeeklyBudget('1500')).toBeUndefined();
    expect(validateWeeklyBudget('50')).toBeTruthy();
    expect(validateWeeklyBudget('900000')).toBeTruthy();
  });

  it('every step but the review is reachable from an error', () => {
    expect(SETUP_STEPS[SETUP_STEPS.length - 1]).toBe('review');
  });
});

describe('toProfileInput', () => {
  it('tidies text and leaves optional blanks out', () => {
    const body = toProfileInput({ ...good, fullName: '  Priya   Sharma ', phone: ' ', region: '', budget: '' });
    expect(body.full_name).toBe('Priya Sharma');
    expect(body).not.toHaveProperty('phone');
    expect(body).not.toHaveProperty('region');
    expect(body).not.toHaveProperty('weekly_budget_inr');
  });

  it('orders diets most permissive first and meals in meal order', () => {
    const body = toProfileInput({
      ...good,
      diets: ['veg', 'nonveg'],
      slots: ['dinner', 'breakfast'],
      budget: '₹1,200',
    });
    expect(body.diets).toEqual(['nonveg', 'veg']);
    expect(body.slots).toEqual(['breakfast', 'dinner']);
    expect(body.weekly_budget_inr).toBe(1200);
  });
});

describe('draftFromProfile', () => {
  it('round-trips a saved profile', () => {
    const draft = draftFromProfile(saved);
    expect(draft).toMatchObject({ fullName: 'Priya Sharma', city: 'Patna', budget: '1800', spice: 'mild' });
    expect(toProfileInput(draft)).toMatchObject({
      full_name: 'Priya Sharma',
      diets: ['egg', 'veg'],
      weekly_budget_inr: 1800,
    });
  });

  it('a profile that was never set up takes name, city and language from the device', () => {
    const fresh = {
      ...saved,
      onboarded: false,
      full_name: null,
      city: 'Ranchi',
      region: null,
      language: 'en' as const,
    };
    const draft = draftFromProfile(fresh, { name: 'Priya', city: 'Delhi', region: 'Delhi', language: 'hi' });
    expect(draft).toMatchObject({ fullName: 'Priya', city: 'Delhi', region: 'Delhi', language: 'hi' });
  });
});

describe('allergy groups', () => {
  const milk = ALLERGY_GROUPS.find((g) => g.key === 'milk')!;

  it('toggle the whole group on and off', () => {
    const on = toggleGroup([], milk.ids);
    expect(groupOn(on, milk.ids)).toBe(true);
    expect(toggleGroup(on, milk.ids)).toEqual([]);
  });

  it('a partial group is completed, not removed', () => {
    const partial = ['milk'];
    expect(groupOn(toggleGroup(partial, milk.ids), milk.ids)).toBe(true);
  });

  it('ids outside a complete group are listed one by one', () => {
    const list = [...milk.ids, 'peas'];
    expect(looseIds(list)).toEqual(['peas']);
  });

  it('every group id is a plain ingredient id', () => {
    for (const g of ALLERGY_GROUPS) for (const id of g.ids) expect(id).toMatch(/^[a-z0-9_]+$/);
  });

  it('toggleId adds and removes one id', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('searchIngredients', () => {
  const all = [
    { id: 'bitter_gourd', name: 'Bitter gourd', hindi_name: 'Karela' },
    { id: 'bottle_gourd', name: 'Bottle gourd', hindi_name: 'Lauki' },
    { id: 'brinjal', name: 'Brinjal', hindi_name: 'Baingan' },
  ];

  it('finds by English or Hindi name, best match first', () => {
    expect(searchIngredients(all, 'karela').map((i) => i.id)).toEqual(['bitter_gourd']);
    expect(searchIngredients(all, 'gourd').map((i) => i.id)).toEqual(['bitter_gourd', 'bottle_gourd']);
    expect(searchIngredients(all, 'b')[0].id).toBe('bitter_gourd');
  });

  it('finds nothing for empty text', () => {
    expect(searchIngredients(all, '  ')).toEqual([]);
  });
});

describe('planner from profile', () => {
  it('starts the planner from the household, diet, kitchen and budget', () => {
    const input = planInputFromProfile(saved);
    expect(input).toMatchObject({
      budget_inr: 1800,
      duration_days: 7,
      adults: 2,
      children: 1,
      diet: 'egg',
      diets: ['egg', 'veg'],
      appliances: ['stove', 'mixer'],
      goal: 'high_protein',
      slots: ['breakfast', 'dinner'],
      allergies: ['peanuts'],
      dislikes: ['bitter_gourd'],
      spice_level: 'mild',
      skill: 'easy',
    });
    // Prices are Ranchi rates; the profile city is not sent as if it changed them.
    expect(input).not.toHaveProperty('city');
  });

  it('a single diet is sent as `diet` only', () => {
    expect(planInputFromProfile({ ...saved, diets: ['veg'], diet: 'veg' })).not.toHaveProperty('diets');
  });

  it('adds nothing for a profile that was never set up', () => {
    expect(profileExtras({ ...saved, onboarded: false })).toEqual({});
    expect(profileExtras(null)).toEqual({});
  });
});

describe('firstName', () => {
  it.each([
    ['Priya Sharma', 'Priya'],
    ['  Ravi ', 'Ravi'],
    ['', null],
    [null, null],
  ])('%j', (input, out) => expect(firstName(input)).toBe(out));
});
