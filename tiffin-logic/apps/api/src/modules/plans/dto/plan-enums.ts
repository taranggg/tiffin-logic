import { ALL_APPLIANCES, type Cuisine, type Diet, type Goal, type MealSlot, type Skill } from '@tiffin-logic/planner-engine';

/**
 * Allowed values for planner fields, typed against the engine so a new enum
 * value in the engine is a compile error here rather than a silent 400.
 */
export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
export const DIETS: readonly Diet[] = ['veg', 'egg', 'nonveg', 'jain', 'vegan'];
export const GOALS: readonly Goal[] = ['balanced', 'high_protein', 'weight_loss', 'muscle_gain', 'diabetic_friendly'];
export const SKILLS: readonly Skill[] = ['easy', 'comfortable', 'expert'];
export const SPICE_LEVELS = ['mild', 'medium', 'hot'] as const;
export const CUISINES: readonly Cuisine[] = [
  'north_indian',
  'south_indian',
  'bengali',
  'gujarati',
  'maharashtrian',
  'punjabi',
  'rajasthani',
  'bihari',
  'street_food',
  'pan_indian',
];
export const APPLIANCES = ALL_APPLIANCES;

/** Bounds shared by the planner form and AI edits. */
export const PLAN_BOUNDS = {
  minBudget: 1,
  maxBudget: 500_000,
  maxDays: 31,
  maxAdults: 30,
  maxChildren: 30,
  maxPantryItems: 200,
  maxPantryGrams: 20_000,
  maxPriceItems: 200,
  /** ₹ per kg; matches the engine's ceiling. */
  maxPricePerKg: 500_000,
  maxListItems: 50,
} as const;
