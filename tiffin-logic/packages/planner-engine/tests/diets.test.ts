import { describe, expect, it } from 'vitest';
import { RECIPE_MAP, buildPlan, recipeFitsDiets, type PlannerInput } from '../src/index.js';

const base: PlannerInput = {
  budget_inr: 3000,
  duration_days: 7,
  slots: ['lunch', 'dinner'],
  adults: 2,
  children: 0,
  appliances: ['stove', 'pressure_cooker', 'mixer'],
  diet: 'veg',
  goal: 'balanced',
};

describe('several diets at one table', () => {
  it('a dish fits when it fits any one chosen diet', () => {
    const egg = Object.values(RECIPE_MAP).find((r) => r.diet === 'egg')!;
    expect(recipeFitsDiets(egg, { diet: 'veg' })).toBe(false);
    expect(recipeFitsDiets(egg, { diet: 'veg', diets: ['veg', 'egg'] })).toBe(true);
    expect(recipeFitsDiets(egg, { diet: 'jain', diets: ['jain', 'vegan'] })).toBe(false);
  });

  it('an empty diets list falls back to diet', () => {
    const egg = Object.values(RECIPE_MAP).find((r) => r.diet === 'egg')!;
    expect(recipeFitsDiets(egg, { diet: 'egg', diets: [] })).toBe(true);
  });

  it('plans stay inside the union and validate', () => {
    const plan = buildPlan({ ...base, diet: 'egg', diets: ['jain', 'egg'] });
    expect(plan.validation.all_meals_within_diet).toBe(true);
    for (const m of plan.meals) expect(['veg', 'egg', 'jain', 'vegan']).toContain(RECIPE_MAP[m.recipe_id].diet);
  });

  it('rejects unknown diets', () => {
    expect(() => buildPlan({ ...base, diets: ['veg', 'keto' as never] })).toThrow(/diets/);
  });
});
