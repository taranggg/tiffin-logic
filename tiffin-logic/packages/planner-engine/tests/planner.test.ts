import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  perMealHintInr,
  recipeCostInr,
  recipeNutritionPerServing,
  slotTargetsInr,
  swapMeal,
  pantryCoverage,
  RECIPES,
  RECIPE_MAP,
  type PlannerInput,
} from '../src/index.js';

const base: PlannerInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
};

describe('budget split (spec worked example)', () => {
  it('₹1000, 7 days, breakfast+dinner → ~₹57 breakfast, ~₹86 dinner', () => {
    const targets = slotTargetsInr(base);
    expect(Math.round(targets.breakfast)).toBe(57);
    expect(Math.round(targets.dinner)).toBe(86);
  });

  it('live hint: ₹1000 / 14 meals / 1 person ≈ ₹71 per meal', () => {
    expect(Math.round(perMealHintInr(base))).toBe(71);
  });
});

describe('cost & nutrition maths', () => {
  it('soya bhurji costs less than paneer butter masala per person', () => {
    const soya = recipeCostInr(RECIPE_MAP['soya_bhurji'], 1);
    const paneer = recipeCostInr(RECIPE_MAP['paneer_butter_masala'], 1);
    expect(soya).toBeLessThan(paneer);
    expect(soya).toBeGreaterThan(0);
  });

  it('soya bhurji is high protein (>15g per serving)', () => {
    expect(recipeNutritionPerServing(RECIPE_MAP['soya_bhurji']).protein_g).toBeGreaterThan(15);
  });

  it('household scaling: 2 adults + 1 child (0.6) = 2.6× single cost', () => {
    const one = recipeCostInr(RECIPE_MAP['poha'], 1);
    const family = recipeCostInr(RECIPE_MAP['poha'], 2.6);
    expect(family).toBeCloseTo(one * 2.6, 0);
  });
});

describe('plan builder', () => {
  it('fills every day × slot', () => {
    const plan = buildPlan(base);
    expect(plan.meals).toHaveLength(14);
    expect(plan.validation.all_slots_covered).toBe(true);
  });

  it('respects the variety limit (no dish more than twice)', () => {
    const plan = buildPlan(base);
    const counts = new Map<string, number>();
    for (const m of plan.meals) counts.set(m.recipe_id, (counts.get(m.recipe_id) ?? 0) + 1);
    for (const c of counts.values()) expect(c).toBeLessThanOrEqual(2);
    expect(plan.validation.repeats_ok).toBe(true);
  });

  it('only uses stove-cookable veg recipes', () => {
    const plan = buildPlan(base);
    for (const m of plan.meals) {
      const r = RECIPE_MAP[m.recipe_id];
      expect(r.appliances).toEqual(['stove']);
      expect(['veg', 'jain', 'vegan']).toContain(r.diet);
    }
    expect(plan.validation.all_meals_within_diet).toBe(true);
    expect(plan.validation.all_meals_cookable).toBe(true);
  });

  it('fits the ₹1000 budget for breakfast+dinner', () => {
    const plan = buildPlan(base);
    expect(plan.budget.fits_budget).toBe(true);
    expect(plan.budget.total_eaten_cost_inr).toBeLessThanOrEqual(1000);
  });

  it('grocery list rounds up to pack sizes and never buys less than needed', () => {
    const plan = buildPlan(base);
    for (const g of plan.grocery_list) {
      expect(g.qty_to_buy_g).toBeGreaterThanOrEqual(g.qty_needed_g - g.qty_from_pantry_g);
      expect(g.packs).toBeGreaterThanOrEqual(0);
    }
    // Shopping bill ≥ food eaten (pack rounding), staples left over shown.
    expect(plan.budget.shopping_bill_inr).toBeGreaterThanOrEqual(plan.budget.total_eaten_cost_inr);
  });

  it('Jain plan contains no onion, garlic or root vegetables', () => {
    const plan = buildPlan({ ...base, diet: 'jain', budget_inr: 1500 });
    expect(plan.meals.length).toBeGreaterThan(0);
    for (const m of plan.meals) {
      expect(RECIPE_MAP[m.recipe_id].diet).toBe('jain');
    }
    expect(plan.validation.all_meals_within_diet).toBe(true);
  });

  it('vegan plan contains no dairy, egg, meat or honey', () => {
    const plan = buildPlan({ ...base, diet: 'vegan', budget_inr: 1500 });
    expect(plan.meals.length).toBeGreaterThan(0);
    for (const m of plan.meals) {
      expect(RECIPE_MAP[m.recipe_id].diet).toBe('vegan');
    }
  });

  it('appliance filter: airfryer-only pakora is excluded when airfryer not owned', () => {
    const plan = buildPlan({
      ...base,
      slots: ['evening_snack'],
      duration_days: 3,
      budget_inr: 500,
    });
    expect(plan.meals.some((m) => m.recipe_id === 'airfryer_pakora')).toBe(false);
  });

  it('pantry items cost ₹0 — net eaten cost drops and grocery buy drops', () => {
    const without = buildPlan(base);
    const withPantry = buildPlan({ ...base, pantry: { atta: 5000, rice: 5000, oil: 2000 } });
    expect(withPantry.budget.total_eaten_cost_inr).toBeLessThan(without.budget.total_eaten_cost_inr);
    const atta = withPantry.grocery_list.find((g) => g.ingredient_id === 'atta');
    if (atta) expect(atta.qty_from_pantry_g).toBeGreaterThan(0);
  });

  it('honest reporting: impossible budget returns a gap + smallest fixes', () => {
    const plan = buildPlan({
      budget_inr: 100, // ₹3.6 per meal — below any real cost, must report honestly
      duration_days: 7,
      slots: ['breakfast', 'lunch', 'evening_snack', 'dinner'],
      adults: 1,
      children: 0,
      appliances: ['stove'],
      diet: 'veg',
      goal: 'balanced',
    });
    expect(plan.budget.fits_budget).toBe(false);
    expect(plan.budget.gap_inr).toBeGreaterThan(0);
    expect(plan.budget.suggestions.length).toBeGreaterThan(0);
    expect(plan.budget.suggestions[0]).toContain('Add ₹');
    expect(plan.budget.is_tight).toBe(true);
  });

  it('swap recalculates cost and nutrition', () => {
    const plan = buildPlan(base);
    const before = plan.budget.total_eaten_cost_inr;
    const current = plan.meals.find((m) => m.day === 1 && m.slot === 'breakfast')?.recipe_id;
    const replacement = current === 'poha' ? 'upma' : 'poha';
    const swapped = swapMeal(plan, 1, 'breakfast', replacement);
    expect(swapped.meals.find((m) => m.day === 1 && m.slot === 'breakfast')?.recipe_id).toBe(replacement);
    expect(swapped.budget.total_eaten_cost_inr).not.toBe(before);
    expect(swapped.daily_nutrition[0].protein_g).toBeGreaterThan(0);
  });

  it('high-protein goal picks higher-protein meals than balanced on same budget', () => {
    const balanced = buildPlan(base);
    const highProtein = buildPlan({ ...base, goal: 'high_protein' });
    const avg = (p: typeof balanced) =>
      p.daily_nutrition.reduce((s, d) => s + d.protein_g, 0) / p.daily_nutrition.length;
    expect(avg(highProtein)).toBeGreaterThanOrEqual(avg(balanced));
  });
});

describe('pantry preference (phase 2: "use up what I have")', () => {
  const base: PlannerInput = {
    budget_inr: 1200,
    duration_days: 3,
    slots: ['dinner'],
    adults: 2,
    children: 0,
    appliances: ['stove', 'pressure_cooker'],
    diet: 'veg',
    goal: 'balanced',
  };

  it('stock in the kitchen shifts the choice of dish and is never charged twice', () => {
    const without = buildPlan(base);
    const withPantry = buildPlan({ ...base, pantry: { rice: 2000, toor_dal: 2000 } });

    const riceMeals = (plan: typeof withPantry) =>
      plan.meals.filter((m) => RECIPE_MAP[m.recipe_id]?.ingredients.some((i) => i.item === 'rice')).length;

    expect(riceMeals(withPantry)).toBeGreaterThanOrEqual(riceMeals(without));
    expect(withPantry.budget.total_eaten_cost_inr).toBeLessThanOrEqual(without.budget.total_eaten_cost_inr);
  });

  it('pantryCoverage is a bounded fraction of the recipe weight', () => {
    const dalRice = RECIPE_MAP['dal_rice'];
    expect(pantryCoverage(dalRice, base)).toBe(0);

    const covered = pantryCoverage(dalRice, { ...base, pantry: { rice: 2000, toor_dal: 2000 } });
    expect(covered).toBeGreaterThan(0.5);
    expect(covered).toBeLessThanOrEqual(1);
  });

  it('a pantry makes the engine pick pantry dishes where it can', () => {
    const plan = buildPlan({ ...base, pantry: { paneer: 2000 } });
    const usesPaneer = plan.meals.filter((m) =>
      RECIPE_MAP[m.recipe_id]?.ingredients.some((i) => i.item === 'paneer'),
    );
    expect(usesPaneer.length).toBeGreaterThan(0);
  });
});

describe('Phase 0 data breadth: every diet can actually plan', () => {
  const DIETS = ['veg', 'egg', 'nonveg', 'jain', 'vegan'] as const;
  const SLOTS = ['breakfast', 'lunch', 'evening_snack', 'dinner'] as const;

  for (const diet of DIETS) {
    it(`${diet}: a 14-day, 4-slot plan is diet-safe, cookable and priced`, () => {
      const plan = buildPlan({
        budget_inr: 4000,
        duration_days: 14,
        slots: [...SLOTS],
        adults: 2,
        children: 1,
        appliances: ['stove', 'pressure_cooker', 'mixer'],
        diet,
        goal: 'balanced',
      });

      expect(plan.meals).toHaveLength(56);
      expect(plan.validation.all_meals_within_diet).toBe(true);
      expect(plan.validation.all_meals_cookable).toBe(true);
      expect(plan.validation.all_slots_covered).toBe(true);
      expect(plan.validation.errors).toEqual([]);
      // Real money, from real prices — not a placeholder.
      expect(plan.budget.total_eaten_cost_inr).toBeGreaterThan(0);
      expect(plan.grocery_list.length).toBeGreaterThan(5);
      // Variety is per slot: the same breakfast at most twice in a fortnight.
      const counts = new Map<string, number>();
      for (const m of plan.meals) counts.set(`${m.slot}:${m.recipe_id}`, (counts.get(`${m.slot}:${m.recipe_id}`) ?? 0) + 1);
      expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
      expect(plan.validation.repeats_ok).toBe(true);
    });
  }

  it('a Jain plan contains no onion, garlic or root vegetable', () => {
    const plan = buildPlan({
      budget_inr: 3000,
      duration_days: 7,
      slots: ['breakfast', 'lunch', 'dinner'],
      adults: 2,
      children: 0,
      appliances: ['stove', 'pressure_cooker'],
      diet: 'jain',
      goal: 'balanced',
    });
    const forbidden = ['onion', 'garlic', 'potato', 'carrot', 'radish', 'beetroot', 'sweet_potato', 'turnip', 'yam', 'tapioca', 'colocasia', 'lotus_stem', 'spring_onion'];
    for (const meal of plan.meals) {
      const recipe = RECIPE_MAP[meal.recipe_id];
      for (const ri of recipe.ingredients) {
        expect(forbidden).not.toContain(ri.item);
      }
    }
  });

  it('a stove-only kitchen still gets a full week', () => {
    const plan = buildPlan({
      budget_inr: 1500,
      duration_days: 7,
      slots: ['breakfast', 'dinner'],
      adults: 2,
      children: 0,
      appliances: ['stove'],
      diet: 'veg',
      goal: 'balanced',
    });
    expect(plan.meals).toHaveLength(14);
    expect(plan.validation.all_meals_cookable).toBe(true);
    for (const meal of plan.meals) {
      expect(RECIPE_MAP[meal.recipe_id].appliances).toEqual(['stove']);
    }
  });

  it('the dataset is deep enough to be interesting, not just valid', () => {
    const total = RECIPES.length;
    const perSlot = (slot: string) => RECIPES.filter((r) => r.meal_type.includes(slot as never)).length;
    expect(total).toBeGreaterThanOrEqual(200);
    for (const slot of SLOTS) expect(perSlot(slot)).toBeGreaterThanOrEqual(60);
  });
});
