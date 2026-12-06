import { INGREDIENT_MAP } from '../data/ingredients.js';
import type { NutritionPer100g, Recipe } from '../types/index.js';

/**
 * Nutrition calculation (spec): each ingredient maps to an IFCT 2017 food
 * code with values per 100 g. Recipe nutrition = Σ grams/100 × value/100g,
 * per serving. Cooking losses ignored in MVP; numbers shown as approximate.
 */

export function recipeNutritionPerServing(recipe: Recipe): NutritionPer100g {
  const out: NutritionPer100g = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 };
  for (const ri of recipe.ingredients) {
    const ing = INGREDIENT_MAP[ri.item];
    if (!ing) continue;
    const f = ri.grams / 100;
    out.kcal += ing.nutrition.kcal * f;
    out.protein_g += ing.nutrition.protein_g * f;
    out.carbs_g += ing.nutrition.carbs_g * f;
    out.fat_g += ing.nutrition.fat_g * f;
    out.fibre_g += ing.nutrition.fibre_g * f;
  }
  // Round for display: whole kcal, 1 decimal on macros (avoids float noise
  // like 27.349999999999998 in API responses).
  return {
    kcal: Math.round(out.kcal),
    protein_g: Math.round(out.protein_g * 10) / 10,
    carbs_g: Math.round(out.carbs_g * 10) / 10,
    fat_g: Math.round(out.fat_g * 10) / 10,
    fibre_g: Math.round(out.fibre_g * 10) / 10,
  };
}

/** Protein per rupee (per person) — the high_protein / muscle_gain scoring signal. */
export function proteinPerRupee(recipe: Recipe, costPerPersonInr: number): number {
  if (costPerPersonInr <= 0) return 0;
  return recipeNutritionPerServing(recipe).protein_g / costPerPersonInr;
}
