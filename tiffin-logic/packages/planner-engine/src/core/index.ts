/**
 * Pure calculators: cost, nutrition, filtering, scoring and the grocery list.
 * No planning decisions live here — see ../planner for those.
 */
export {
  effectivePeople,
  pricePerKgInr,
  recipeCostInr,
  recipeCostPerPersonInr,
  slotTargetsInr,
  perMealHintInr,
  isBudgetTight,
} from './cost.js';
export { recipeNutritionPerServing, proteinPerRupee } from './nutrition.js';
export {
  dietAllowsRecipe,
  recipeBreaksDiet,
  appliancesAllowRecipe,
  recipeAllowedForPlan,
  recipeFitsDiets,
  dietsOf,
  dietLabel,
  filterRecipesForSlot,
} from './filter.js';
export { scoreRecipes, pantryCoverage, type ScoredRecipe } from './scoring.js';
export { buildGroceryList, quoteIngredient, type IngredientQuote } from './grocery.js';
