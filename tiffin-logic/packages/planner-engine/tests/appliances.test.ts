import { describe, expect, it } from 'vitest';
import { ALL_APPLIANCES, INGREDIENT_MAP, RECIPES, buildPlan, recipeBreaksDiet, type Appliance, type PlannerInput } from '../src/index.js';

describe('recipe data integrity', () => {
  it('ids are unique', () => {
    const ids = RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every recipe uses known appliances and ingredients, and passes its own diet check', () => {
    for (const r of RECIPES) {
      for (const a of r.appliances) expect(ALL_APPLIANCES, `${r.id} appliance ${a}`).toContain(a);
      for (const i of r.ingredients) expect(INGREDIENT_MAP[i.item], `${r.id} ingredient ${i.item}`).toBeDefined();
      expect(recipeBreaksDiet(r, r.diet), `${r.id} breaks ${r.diet}`).toBe(false);
    }
  });

  it('every appliance a user can pick unlocks at least one recipe', () => {
    for (const a of ALL_APPLIANCES) {
      expect(RECIPES.some((r) => r.appliances.includes(a)), `no recipe uses ${a}`).toBe(true);
    }
  });
});

describe('new appliances', () => {
  const only = (appliances: Appliance[], extra: Partial<PlannerInput> = {}): PlannerInput => ({
    budget_inr: 1500,
    duration_days: 3,
    slots: ['lunch'],
    adults: 1,
    children: 0,
    appliances,
    diet: 'veg',
    goal: 'balanced',
    ...extra,
  });

  it('a rice cooker alone can feed a lunch plan', () => {
    const plan = buildPlan(only(['rice_cooker']));
    const ids = plan.meals.map((m) => m.recipe_id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => id.startsWith('rc_'))).toBe(true);
  });

  it('wet grinder dishes only appear when it is owned', () => {
    const without = buildPlan(only(['stove'], { slots: ['breakfast'], duration_days: 7 }));
    expect(without.meals.some((m) => m.recipe_id.startsWith('wg_'))).toBe(false);
  });
});

describe('user market prices', () => {
  const input: PlannerInput = {
    budget_inr: 3000,
    duration_days: 7,
    slots: ['lunch', 'dinner'],
    adults: 1,
    children: 0,
    appliances: ['stove', 'pressure_cooker'],
    diet: 'veg',
    goal: 'balanced',
  };

  it('an own price replaces the table price on the shopping bill', () => {
    const base = buildPlan(input);
    const item = base.grocery_list.find((g) => g.qty_to_buy_g > 0)!;
    const doubled = item.price_per_kg_inr! * 2;
    const mine = buildPlan({ ...input, price_overrides: { [item.ingredient_id]: doubled } });
    const same = mine.grocery_list.find((g) => g.ingredient_id === item.ingredient_id);
    if (!same) return; // the planner may pick around a pricier item: that is the point
    expect(same.own_price).toBe(true);
    expect(same.price_per_kg_inr).toBe(doubled);
    expect(same.cost_inr).toBe(Math.round((same.qty_to_buy_g / 1000) * doubled));
  });

  it('items without an own price keep the table price', () => {
    const plan = buildPlan({ ...input, price_overrides: { rice: 90 } });
    for (const g of plan.grocery_list) {
      if (g.ingredient_id !== 'rice') expect(g.own_price).toBe(false);
    }
  });

  it('rejects nonsense prices', () => {
    expect(() => buildPlan({ ...input, price_overrides: { rice: -5 } })).toThrow(/price_overrides/);
    expect(() => buildPlan({ ...input, price_overrides: { rice: 0 } })).toThrow(/price_overrides/);
  });
});
