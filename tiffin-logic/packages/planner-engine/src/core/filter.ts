import { DIET_COMPATIBILITY, JAIN_FORBIDDEN_FLAGS, VEGAN_FORBIDDEN_FLAGS } from '../constants/index.js';
import { INGREDIENT_MAP } from '../data/ingredients.js';
import type { MealSlot, PlannerInput, Recipe } from '../types/index.js';

/**
 * Filter recipes (spec step 2 — normal code):
 * Keep recipes whose diet matches, whose appliances are ALL owned, whose
 * meal_type includes the slot, whose time fits the weekday/weekend limit,
 * and that avoid allergens and dislikes. Only approved recipes are planned.
 */

export function dietAllowsRecipe(userDiet: PlannerInput['diet'], recipe: Recipe): boolean {
  return DIET_COMPATIBILITY[userDiet].includes(recipe.diet);
}

/** Per-ingredient diet safety — the final code check (spec: Diet safety guardrail). */
export function recipeBreaksDiet(recipe: Recipe, userDiet: PlannerInput['diet']): boolean {
  if (userDiet === 'jain') {
    return recipe.ingredients.some((ri) => {
      const ing = INGREDIENT_MAP[ri.item];
      return ing && JAIN_FORBIDDEN_FLAGS.some((f) => ing.flags[f]);
    });
  }
  if (userDiet === 'vegan') {
    return recipe.ingredients.some((ri) => {
      const ing = INGREDIENT_MAP[ri.item];
      return ing && VEGAN_FORBIDDEN_FLAGS.some((f) => ing.flags[f]);
    });
  }
  if (userDiet === 'veg') {
    return recipe.ingredients.some((ri) => {
      const ing = INGREDIENT_MAP[ri.item];
      return ing && (ing.flags.contains_meat || ing.flags.contains_egg);
    });
  }
  return false;
}

export function appliancesAllowRecipe(recipe: Recipe, owned: PlannerInput['appliances']): boolean {
  return recipe.appliances.every((a) => owned.includes(a));
}

/**
 * The safety gate for putting a recipe into an existing plan (manual swap or
 * AI edit): the diet — by recipe label *and* per ingredient — and the kitchen
 * must both allow it. Preferences (time, cuisine, slot) are not checked here:
 * a person may knowingly choose a slower dish, but never an unsafe one.
 */
export function recipeAllowedForPlan(recipe: Recipe, input: Pick<PlannerInput, 'diet' | 'appliances'>): boolean {
  return (
    recipe.status === 'approved' &&
    dietAllowsRecipe(input.diet, recipe) &&
    !recipeBreaksDiet(recipe, input.diet) &&
    appliancesAllowRecipe(recipe, input.appliances)
  );
}

export function filterRecipesForSlot(
  recipes: Recipe[],
  input: PlannerInput,
  slot: MealSlot,
  isWeekend: boolean,
): Recipe[] {
  const avoid = new Set([...(input.allergies ?? []), ...(input.dislikes ?? [])]);
  const timeLimit = isWeekend ? input.max_time_weekend_min : input.max_time_weekday_min;

  return recipes.filter((recipe) => {
    if (recipe.status !== 'approved') return false;
    if (!recipe.meal_type.includes(slot)) return false;
    if (!dietAllowsRecipe(input.diet, recipe)) return false;
    if (recipeBreaksDiet(recipe, input.diet)) return false;
    if (!appliancesAllowRecipe(recipe, input.appliances)) return false;
    if (timeLimit != null && recipe.time_min > timeLimit) return false;
    if (input.skill) {
      const rank = { easy: 0, comfortable: 1, expert: 2 } as const;
      if (rank[recipe.skill] > rank[input.skill]) return false;
    }
    if (input.packed_lunch && slot === 'lunch' && !recipe.tags.includes('packable')) return false;
    if (recipe.ingredients.some((ri) => avoid.has(ri.item))) return false;
    return true;
  });
}
