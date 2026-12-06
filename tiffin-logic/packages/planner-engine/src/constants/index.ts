import type { Appliance, Diet, MealSlot } from '../types/index.js';

/** Spec: Budget split across slots — default weights. */
export const SLOT_WEIGHTS: Record<MealSlot, number> = {
  breakfast: 1.0,
  lunch: 1.5,
  evening_snack: 0.5,
  dinner: 1.5,
};

/** Spec: child = 0.6 portion by default. */
export const DEFAULT_CHILD_PORTION = 0.6;

/** Spec: budget below ₹25 per person per meal shows a "very tight" warning. */
export const MIN_BUDGET_PER_PERSON_PER_MEAL_INR = 25;

/** Spec: repair loop runs up to 5 rounds. */
export const MAX_REPAIR_ROUNDS = 5;

/** Spec: AI shortlist is about 40 scored recipes per slot (phase 2). */
export const AI_SHORTLIST_SIZE = 40;

export const ALL_APPLIANCES: Appliance[] = [
  'stove',
  'pressure_cooker',
  'microwave',
  'airfryer',
  'oven',
  'mixer',
  'toaster',
  'kettle',
  'rice_cooker',
  'sandwich_maker',
  'idli_steamer',
  'wet_grinder',
];

export const APPLIANCE_LABELS: Record<Appliance, string> = {
  stove: 'Stove / Induction',
  pressure_cooker: 'Pressure cooker',
  microwave: 'Microwave',
  airfryer: 'Airfryer',
  oven: 'Oven / OTG',
  mixer: 'Mixer',
  toaster: 'Toaster',
  kettle: 'Kettle',
  rice_cooker: 'Rice cooker',
  sandwich_maker: 'Sandwich maker / grill',
  idli_steamer: 'Idli steamer',
  wet_grinder: 'Wet grinder',
};

export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  evening_snack: 'Evening snack',
  dinner: 'Dinner',
};

/**
 * Diet compatibility: which recipe `diet` values a user with `userDiet` may eat.
 * - veg user: veg, jain, vegan recipes (no egg, no meat)
 * - egg user: + egg recipes
 * - nonveg user: everything
 * - jain user: jain only (strict — no onion/garlic/root veg, checked again per ingredient)
 * - vegan user: vegan only (no dairy/egg/meat/honey, checked again per ingredient)
 */
export const DIET_COMPATIBILITY: Record<Diet, Diet[]> = {
  veg: ['veg', 'jain', 'vegan'],
  egg: ['veg', 'egg', 'jain', 'vegan'],
  nonveg: ['veg', 'egg', 'nonveg', 'jain', 'vegan'],
  jain: ['jain'],
  vegan: ['vegan'],
};

/** Ingredients a Jain diet must never include (checked per ingredient, not just recipe diet). */
export const JAIN_FORBIDDEN_FLAGS = ['is_root_vegetable', 'is_allium'] as const;

/** Ingredients a vegan diet must never include. */
export const VEGAN_FORBIDDEN_FLAGS = ['contains_dairy', 'contains_egg', 'contains_meat', 'contains_honey'] as const;
