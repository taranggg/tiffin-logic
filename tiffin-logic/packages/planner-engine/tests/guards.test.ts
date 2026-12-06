import { describe, expect, it } from 'vitest';
import {
  buildGroceryList,
  buildPlan,
  INGREDIENT_MAP,
  PlannerInputError,
  RECIPE_MAP,
  recipeAllowedForPlan,
  type PlannedMeal,
  type PlannerInput,
} from '../src/index.js';

const base: PlannerInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove', 'pressure_cooker'],
  diet: 'veg',
  goal: 'balanced',
};

describe('assertPlannableInput (engine backstop)', () => {
  it.each([
    ['a NaN budget', { budget_inr: Number.NaN }],
    ['a negative budget', { budget_inr: -1 }],
    ['zero days', { duration_days: 0 }],
    ['fractional days', { duration_days: 2.5 }],
    ['an absurd number of days', { duration_days: 10_000 }],
    ['negative adults', { adults: -1 }],
    ['a million diners', { adults: 1_000_000 }],
    ['no slots', { slots: [] }],
    ['an unknown slot', { slots: ['brunch'] }],
    ['an unknown appliance', { appliances: ['stove', 'jetpack'] }],
    ['an unknown diet', { diet: 'carnivore' }],
  ])('rejects %s', (_label, patch) => {
    expect(() => buildPlan({ ...base, ...(patch as Partial<PlannerInput>) })).toThrow(PlannerInputError);
  });

  it('accepts the spec example', () => {
    expect(() => buildPlan(base)).not.toThrow();
  });
});

describe('recipeAllowedForPlan (swap safety gate)', () => {
  it('refuses meat in a veg plan and allows a veg dish', () => {
    expect(recipeAllowedForPlan(RECIPE_MAP.chicken_curry_rice, base)).toBe(false);
    expect(recipeAllowedForPlan(RECIPE_MAP.poha, base)).toBe(true);
  });

  it('refuses onion (an allium) for a Jain household even in a "veg" recipe', () => {
    expect(recipeAllowedForPlan(RECIPE_MAP.poha, { diet: 'jain', appliances: ['stove'] })).toBe(false);
    expect(recipeAllowedForPlan(RECIPE_MAP.jain_poha, { diet: 'jain', appliances: ['stove'] })).toBe(true);
  });

  it('refuses a dish the kitchen cannot cook', () => {
    expect(recipeAllowedForPlan(RECIPE_MAP.idli_sambar, { diet: 'veg', appliances: ['stove'] })).toBe(false);
  });
});

describe('buildGroceryList pack guard', () => {
  it('terminates and buys loose when an ingredient has no usable pack size', () => {
    const rice = INGREDIENT_MAP.rice;
    const original = rice.pack_sizes_g;
    rice.pack_sizes_g = [0];
    try {
      const meal: PlannedMeal = {
        day: 1,
        slot: 'lunch',
        recipe_id: 'lemon_rice',
        recipe_name: 'Lemon rice',
        servings: 1,
        cost_inr: 10,
        nutrition: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 },
        time_min: 20,
        is_weekend: false,
      };
      const list = buildGroceryList([meal], base);
      const item = list.find((g) => g.ingredient_id === 'rice');
      expect(item).toBeDefined();
      expect(item!.qty_to_buy_g).toBeGreaterThanOrEqual(item!.qty_needed_g);
      expect(Number.isFinite(item!.cost_inr)).toBe(true);
    } finally {
      rice.pack_sizes_g = original;
    }
  });
});
