import { effectivePeople, recipeCostPerPersonInr } from './cost.js';
import { proteinPerRupee, recipeNutritionPerServing } from './nutrition.js';
import type { MealSlot, PlannerInput, Recipe } from '../types/index.js';

/**
 * Score each recipe for the user (spec step 4):
 * cost against the slot target, goal fit (protein per rupee for high_protein,
 * calories for weight_loss), cuisine match, rating history and ingredient
 * overlap with recipes already picked (ingredient sharing).
 * Higher score = better. Scores are relative within a slot, not absolute.
 */

export interface ScoredRecipe {
  recipe: Recipe;
  score: number;
  cost_per_person_inr: number;
  protein_g: number;
  kcal: number;
}

/**
 * How much of a recipe's (cost-bearing) weight is already sitting in the pantry,
 * 0..1. Grams matter, not ingredient count: half a kilo of rice covers more of
 * a rice dish than one spoon of cumin covers of anything.
 */
export function pantryCoverage(recipe: Recipe, input: PlannerInput): number {
  if (!input.pantry) return 0;
  const people = effectivePeople(input);
  let total = 0;
  let covered = 0;
  for (const ri of recipe.ingredients) {
    const grams = ri.grams * people;
    total += grams;
    const available = input.pantry[ri.item] ?? 0;
    if (available > 0) covered += Math.min(grams, available);
  }
  if (total <= 0) return 0;
  return Math.min(1, covered / total);
}

export function scoreRecipes(
  recipes: Recipe[],
  input: PlannerInput,
  slot: MealSlot,
  slotTargetPerPersonInr: number,
  alreadyPickedIngredientIds: Set<string>,
): ScoredRecipe[] {
  return recipes
    .map((recipe) => {
      const costPP = recipeCostPerPersonInr(recipe, input.price_overrides);
      const nutrition = recipeNutritionPerServing(recipe);
      let score = 0;

      // 1) Cost vs slot target: peaks near 85% of target — spending close to
      // the target buys better food; far under is not automatically better,
      // far over is penalised.
      if (slotTargetPerPersonInr > 0) {
        const ratio = costPP / slotTargetPerPersonInr;
        const closeness = 1 - Math.abs(ratio - 0.85) / 0.85;
        score += Math.max(0, 40 * closeness);
        if (ratio > 1) score -= (ratio - 1) * 30;
      } else {
        score += 20;
      }

      // 2) Goal fit.
      switch (input.goal) {
        case 'high_protein':
        case 'muscle_gain':
          score += Math.min(30, proteinPerRupee(recipe, costPP) * 8);
          break;
        case 'weight_loss':
          // Prefer filling, lower-calorie meals with decent protein.
          score += Math.max(0, 20 - nutrition.kcal / 40) + Math.min(10, nutrition.protein_g);
          break;
        case 'diabetic_friendly':
          // Prefer lower carbs, higher fibre.
          score += Math.max(0, 15 - nutrition.carbs_g / 4) + Math.min(10, nutrition.fibre_g);
          break;
        case 'balanced':
        default:
          // Prefer a sensible protein floor without overpaying for it.
          score += Math.min(20, nutrition.protein_g * 1.2);
          break;
      }

      // 3) Cuisine match.
      if (input.cuisines?.length) {
        score += input.cuisines.includes(recipe.cuisine) ? 15 : 0;
      }

      // 4) Rating history (seed data; real ratings feed this in phase 2).
      if (recipe.rating) score += recipe.rating * 2;

      // 5) Ingredient overlap with already-picked recipes (sharing cuts waste).
      const overlap = recipe.ingredients.filter((ri) => alreadyPickedIngredientIds.has(ri.item)).length;
      score += Math.min(15, overlap * 3);

      // 6) Stock already in the kitchen. A recipe that uses what's paid for is
      // worth more than one that sends you shopping again — this is what makes
      // "I have paneer at home" actually change the week, not just the bill.
      const coverage = pantryCoverage(recipe, input);
      if (coverage > 0) score += 25 * coverage;

      // 7) Quick weekday meals get a small nudge when a time limit exists.
      if (input.max_time_weekday_min != null) {
        score += Math.max(0, 5 - recipe.time_min / 10);
      }

      return {
        recipe,
        score,
        cost_per_person_inr: costPP,
        protein_g: nutrition.protein_g,
        kcal: nutrition.kcal,
      };
    })
    .sort((a, b) => b.score - a.score);
}
