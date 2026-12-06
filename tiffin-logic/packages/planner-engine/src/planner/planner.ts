import { effectivePeople, slotTargetsInr } from '../core/cost.js';
import { filterRecipesForSlot } from '../core/filter.js';
import { buildGroceryList } from '../core/grocery.js';
import { scoreRecipes, type ScoredRecipe } from '../core/scoring.js';
import { RECIPES, RECIPE_MAP } from '../data/recipes.js';
import type { MealSlot, PlannerInput, PlanResult } from '../types/index.js';
import { assertPlannableInput, withDefaults } from './defaults.js';
import { makeMeal } from './meals.js';
import { buildBudgetFeedback, buildDailyNutrition, buildPrepTips, nutritionForDay } from './report.js';
import { buildGreedy, repairPlan, upgradePlan } from './strategies.js';
import { validatePlan } from './validate.js';

/**
 * Plan generation algorithm (spec — 8 steps, AI in only 2 of them):
 *  1. Collect inputs + defaults from profile.
 *  2. Filter recipes (normal code).
 *  3. Price each recipe (normal code).
 *  4. Score each recipe for the user.
 *  5. Build the plan — AI-assisted in phase 2; greedy fallback here
 *     (guests + AI-unavailable path, spec: Reliability).
 *  6. Check the plan (normal code) + repair loop, up to 5 rounds.
 *  7. Report honestly — show the gap and smallest fixes if still over.
 *  8. Finish: grocery list, prep tips, (videos + AI summary in phase 2).
 */

/** Shortlist per slot (spec step 5 input for AI in phase 2). */
export function buildShortlists(inputIn: PlannerInput): Record<string, ScoredRecipe[]> {
  const input = withDefaults(inputIn);
  const people = effectivePeople(input);
  const targets = slotTargetsInr(input);
  const out: Record<string, ScoredRecipe[]> = {};

  for (const slot of input.slots) {
    // Use weekday filter as the base shortlist; weekend-only recipes are
    // added back in the builder when scoring weekend days.
    const filtered = filterRecipesForSlot(RECIPES, input, slot, false);
    const targetPP = people > 0 ? targets[slot] / people : 0;
    out[slot] = scoreRecipes(filtered, input, slot, targetPP, new Set());
  }
  return out;
}

/** Main entry point: build a full plan from planner inputs. */
export function buildPlan(inputIn: PlannerInput): PlanResult {
  assertPlannableInput(inputIn);
  const input = withDefaults(inputIn);
  const shortlists = buildShortlists(input);
  const shortlist_counts = Object.fromEntries(Object.entries(shortlists).map(([k, v]) => [k, v.length]));

  let meals = buildGreedy(input);
  meals = repairPlan(meals, input);
  meals = upgradePlan(meals, input);
  meals.sort((a, b) => a.day - b.day || input.slots.indexOf(a.slot) - input.slots.indexOf(b.slot));

  const grocery_list = buildGroceryList(meals, input);

  return {
    input,
    meals,
    grocery_list,
    budget: buildBudgetFeedback(meals, input, grocery_list),
    daily_nutrition: buildDailyNutrition(meals, input.duration_days),
    slot_targets_inr: slotTargetsInr(input),
    prep_tips: buildPrepTips(meals),
    shortlist_counts,
    used_greedy_fallback: true, // AI selection lands in phase 2; engine re-checks either way
    validation: validatePlan(meals, input),
  };
}

/**
 * Swap one meal (spec: Swap a meal). Returns the new plan with cost and
 * nutrition recalculated. The caller checks `budget.fits_budget` and can
 * ask the user to accept going over. Diet/kitchen safety of the new recipe is
 * the caller's gate (see `recipeAllowedForPlan`); validation re-reports it.
 */
export function swapMeal(plan: PlanResult, day: number, slot: MealSlot, newRecipeId: string): PlanResult {
  const input = plan.input;
  const recipe = RECIPE_MAP[newRecipeId];
  if (!recipe) throw new Error(`Unknown recipe: ${newRecipeId}`);

  const meals = plan.meals.map((m) => (m.day === day && m.slot === slot ? makeMeal(day, slot, recipe, input) : m));
  const grocery_list = buildGroceryList(meals, input);

  return {
    ...plan,
    meals,
    grocery_list,
    budget: buildBudgetFeedback(meals, input, grocery_list),
    daily_nutrition: plan.daily_nutrition.map((d) => (d.day === day ? nutritionForDay(meals, day) : d)),
    prep_tips: buildPrepTips(meals),
    validation: validatePlan(meals, input),
  };
}
