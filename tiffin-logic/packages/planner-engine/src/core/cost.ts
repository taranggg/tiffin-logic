import { DEFAULT_CHILD_PORTION, MIN_BUDGET_PER_PERSON_PER_MEAL_INR, SLOT_WEIGHTS } from '../constants/index.js';
import { INGREDIENT_MAP } from '../data/ingredients.js';
import type { MealSlot, PlannerInput, Recipe } from '../types/index.js';

/**
 * Cost formula (spec):
 *   cost = Σ (grams_i / 1000 × price_per_kg_i × people × portion_factor)
 * Pantry items count as ₹0 until used up — handled by the caller passing
 * remaining pantry grams; this function prices a recipe at full cost.
 */

/** ₹ per kg for an ingredient: the user's own market price if they set one, else the city table. */
export function pricePerKgInr(ingredientId: string, overrides?: Record<string, number>): number {
  const own = overrides?.[ingredientId];
  if (typeof own === 'number' && Number.isFinite(own) && own > 0) return own;
  return INGREDIENT_MAP[ingredientId]?.price_per_kg_inr ?? 0;
}

export function effectivePeople(input: PlannerInput): number {
  const childFactor = input.child_portion_factor ?? DEFAULT_CHILD_PORTION;
  return input.adults + input.children * childFactor;
}

/** Cost of one recipe for the whole household (food eaten, before pack rounding). */
export function recipeCostInr(recipe: Recipe, people: number, prices?: Record<string, number>): number {
  let total = 0;
  for (const ri of recipe.ingredients) {
    if (!INGREDIENT_MAP[ri.item]) continue;
    total += (ri.grams / 1000) * pricePerKgInr(ri.item, prices) * people;
  }
  return total;
}

/** Cost per person for one recipe (used for scoring protein-per-rupee etc.). */
export function recipeCostPerPersonInr(recipe: Recipe, prices?: Record<string, number>): number {
  return recipeCostInr(recipe, 1, prices);
}

/**
 * Budget split across slots (spec): budget is divided by weight, so snacks
 * get less than main meals. Targets, not hard caps — only the total is hard.
 * Example: ₹1000, 7 days, breakfast+dinner, 1 person → weights sum 2.5/day,
 * 17.5 total → breakfast ≈ ₹57, dinner ≈ ₹86.
 */
export function slotTargetsInr(input: PlannerInput): Record<MealSlot, number> {
  const totalWeightPerDay = input.slots.reduce((s, slot) => s + SLOT_WEIGHTS[slot], 0);
  const totalWeight = totalWeightPerDay * input.duration_days;
  const targets = {} as Record<MealSlot, number>;
  for (const slot of input.slots) {
    targets[slot] = totalWeight > 0 ? (input.budget_inr * SLOT_WEIGHTS[slot]) / totalWeight : 0;
  }
  return targets;
}

/** Live hint for the form: "₹71 per meal" (spec: Planner form). */
export function perMealHintInr(input: Pick<PlannerInput, 'budget_inr' | 'duration_days' | 'slots' | 'adults' | 'children'>): number {
  const people = effectivePeople(input as PlannerInput);
  const meals = input.duration_days * input.slots.length;
  if (meals === 0 || people === 0) return 0;
  return input.budget_inr / meals / people;
}

export function isBudgetTight(input: PlannerInput): boolean {
  return perMealHintInr(input) < MIN_BUDGET_PER_PERSON_PER_MEAL_INR;
}
