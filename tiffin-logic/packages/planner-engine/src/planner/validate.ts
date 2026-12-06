import { appliancesAllowRecipe, dietAllowsRecipe, recipeBreaksDiet } from '../core/filter.js';
import { RECIPE_MAP } from '../data/recipes.js';
import type { MealSlot, PlannedMeal, PlannerInput, PlanValidation } from '../types/index.js';
import { effectiveRepeatCap, weekdayPoolSize } from './meals.js';

/**
 * Step 6 of the spec: check the plan in plain code, whatever built it. Diet
 * safety and cookability are re-checked per meal, so a bug in a strategy (or a
 * future AI picker) cannot ship an unsafe week silently.
 */
export function validatePlan(meals: PlannedMeal[], input: PlannerInput): PlanValidation {
  const errors: string[] = [];
  const notes: string[] = [];
  const maxRepeats = input.max_repeats_per_recipe ?? 2;
  let dietOk = true;
  let cookable = true;

  const expected = input.duration_days * input.slots.length;
  if (meals.length !== expected) {
    errors.push(
      `Expected ${expected} meals, got ${meals.length}. No cookable recipe for some slot — widen appliances, diet or time limit.`,
    );
  }

  for (const meal of meals) {
    const recipe = RECIPE_MAP[meal.recipe_id];
    if (!recipe) {
      errors.push(`Unknown recipe ${meal.recipe_id}.`);
      cookable = false;
      continue;
    }
    if (!dietAllowsRecipe(input.diet, recipe) || recipeBreaksDiet(recipe, input.diet)) {
      errors.push(`Day ${meal.day} ${meal.slot}: ${recipe.name} breaks the ${input.diet} diet.`);
      dietOk = false;
    }
    if (!appliancesAllowRecipe(recipe, input.appliances)) {
      errors.push(`Day ${meal.day} ${meal.slot}: ${recipe.name} needs appliances the user does not own.`);
      cookable = false;
    }
  }

  // Repeats check — per slot, against the cap this pool can honour (see
  // effectiveRepeatCap). Anything above the user's own cap is disclosed.
  const counts = new Map<string, number>();
  for (const m of meals) counts.set(`${m.slot}:${m.recipe_id}`, (counts.get(`${m.slot}:${m.recipe_id}`) ?? 0) + 1);
  let repeatsOk = true;
  for (const [key, count] of counts) {
    const slot = key.split(':')[0] as MealSlot;
    if (count > effectiveRepeatCap(input, slot, false)) repeatsOk = false;
  }
  if (!repeatsOk) errors.push(`A dish repeats more than its slot's variety limit allows.`);
  for (const slot of input.slots) {
    const cap = effectiveRepeatCap(input, slot, false);
    if (cap <= maxRepeats) continue;
    notes.push(
      `Only ${weekdayPoolSize(input, slot)} ${slot.replace('_', ' ')} dishes fit this kitchen, so over ${input.duration_days} days some repeat up to ${cap} times (normally at most ${maxRepeats}).`,
    );
  }

  return {
    all_meals_within_diet: dietOk,
    all_meals_cookable: cookable,
    all_slots_covered: meals.length === expected,
    repeats_ok: repeatsOk,
    errors,
    notes,
  };
}
