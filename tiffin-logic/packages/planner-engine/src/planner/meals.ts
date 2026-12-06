import { effectivePeople, pricePerKgInr, recipeCostInr } from '../core/cost.js';
import { filterRecipesForSlot } from '../core/filter.js';
import { recipeNutritionPerServing } from '../core/nutrition.js';
import { INGREDIENT_MAP } from '../data/ingredients.js';
import { RECIPES, RECIPE_MAP } from '../data/recipes.js';
import type { MealSlot, PlannedMeal, PlannerInput, Recipe } from '../types/index.js';
import { isWeekend } from './defaults.js';

/** Shared building blocks for the plan strategies, the report and validation. */

export function makeMeal(day: number, slot: MealSlot, recipe: Recipe, input: PlannerInput): PlannedMeal {
  const people = effectivePeople(input);
  return {
    day,
    slot,
    recipe_id: recipe.id,
    recipe_name: recipe.name,
    servings: people,
    cost_inr: Math.round(recipeCostInr(recipe, people, input.price_overrides)),
    nutrition: recipeNutritionPerServing(recipe),
    time_min: recipe.time_min,
    is_weekend: isWeekend(input, day),
  };
}

/** ₹ value of pantry stock the plan consumes (it is already paid for). */
export function pantryValueUsed(meals: PlannedMeal[], input: PlannerInput): number {
  if (!input.pantry) return 0;
  const needed = new Map<string, number>();
  for (const meal of meals) {
    const recipe = RECIPE_MAP[meal.recipe_id];
    if (!recipe) continue;
    for (const ri of recipe.ingredients) {
      needed.set(ri.item, (needed.get(ri.item) ?? 0) + ri.grams * meal.servings);
    }
  }
  let value = 0;
  for (const [id, grams] of needed.entries()) {
    const ing = INGREDIENT_MAP[id];
    const fromPantry = Math.min(grams, input.pantry[id] ?? 0);
    if (ing && fromPantry > 0) value += (fromPantry / 1000) * pricePerKgInr(id, input.price_overrides);
  }
  return value;
}

export function totalGrossCost(meals: PlannedMeal[]): number {
  return meals.reduce((s, m) => s + m.cost_inr, 0);
}

export function totalNetCost(meals: PlannedMeal[], input: PlannerInput): number {
  return Math.max(0, totalGrossCost(meals) - Math.round(pantryValueUsed(meals, input)));
}

/**
 * How many times a dish already appears **in this slot**.
 *
 * Variety is enforced per slot, not across the whole plan: a dish that can be
 * eaten at breakfast or dinner (dal-rice, khichdi) should not burn its whole
 * allowance by being used once in each. Counting globally made a 14-day Jain
 * fortnight impossible — 27 Jain dishes, 56 meals, cap of 2 — and the plan then
 * came back with a variety warning the user could do nothing about. Per slot,
 * "don't eat the same breakfast every day" is the rule that actually matters.
 */
export function countRepeats(meals: PlannedMeal[], recipeId: string, slot?: MealSlot): number {
  return meals.filter((m) => m.recipe_id === recipeId && (slot === undefined || m.slot === slot)).length;
}

/**
 * Pool sizes are asked for hundreds of times while one plan is built (every
 * candidate of every meal of every repair round). They depend only on the input
 * and the (slot, weekend) pair, so they are cached per input object.
 */
const poolSizeCache = new WeakMap<PlannerInput, Map<string, number>>();

function slotPoolSize(input: PlannerInput, slot: MealSlot, weekend: boolean): number {
  let cache = poolSizeCache.get(input);
  if (!cache) {
    cache = new Map();
    poolSizeCache.set(input, cache);
  }
  const key = `${slot}:${weekend}`;
  let size = cache.get(key);
  if (size === undefined) {
    size = filterRecipesForSlot(RECIPES, input, slot, weekend).length;
    cache.set(key, size);
  }
  return size;
}

/**
 * The variety cap this plan can actually honour.
 *
 * "No dish more than twice" is a quality goal, not a safety rule. Some kitchens
 * cannot meet it: a stove-only Jain household has ~6 breakfasts that pass every
 * filter, and 14 days of breakfasts from 6 dishes means something repeats 3
 * times. Refusing to relax the cap there produced a plan with a red error the
 * user could not fix without changing their diet or buying appliances. So the
 * cap rises to what the pool allows, and the plan discloses it in
 * `validation.notes` instead of pretending.
 */
export function effectiveRepeatCap(input: PlannerInput, slot: MealSlot, weekend: boolean): number {
  const wanted = input.max_repeats_per_recipe ?? 2;
  const pool = slotPoolSize(input, slot, weekend);
  if (pool === 0) return wanted;
  return Math.max(wanted, Math.ceil(input.duration_days / pool));
}

/** Size of the legal pool for a slot (weekday filter) — used in disclosures. */
export function weekdayPoolSize(input: PlannerInput, slot: MealSlot): number {
  return slotPoolSize(input, slot, false);
}
