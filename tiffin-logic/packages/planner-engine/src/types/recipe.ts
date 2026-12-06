import type { Appliance, Cuisine, Diet, MealSlot, Skill } from './enums.js';

/**
 * Recipes never store cost or nutrition; both are calculated from
 * ingredients + prices + IFCT nutrition at plan time.
 */
export interface RecipeIngredient {
  /** Ingredient id. */
  item: string;
  /** Grams per serving (1 person, 1.0 portion). */
  grams: number;
}

export type RecipeStatus = 'draft' | 'approved' | 'hidden';

export interface Recipe {
  id: string;
  name: string;
  diet: Diet;
  meal_type: MealSlot[];
  cuisine: Cuisine;
  /** ALL of these must be owned (spec: appliance filter). */
  appliances: Appliance[];
  time_min: number;
  /** e.g. "soak 8 hours" — drives prep tips. */
  prep_ahead: string | null;
  skill: Skill;
  /** Base servings the grams are written for (1 in seed data). */
  servings: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  /** e.g. "high_protein", "packable". */
  tags: string[];
  youtube_query: string;
  status: RecipeStatus;
  /** Optional user-rating average (0–5) used in scoring. Seed data only. */
  rating?: number;
}
