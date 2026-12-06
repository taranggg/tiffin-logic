import type { Appliance, Cuisine, Diet, Goal, MealSlot, Skill } from './enums.js';

/** Planner input (spec: 10 questions; first 7 required). */
export interface PlannerInput {
  /** Hard total limit, ₹. */
  budget_inr: number;
  /** 1, 3, 7, 14, 30, or custom. */
  duration_days: number;
  /** Chosen meal slots per day. */
  slots: MealSlot[];
  adults: number;
  children: number;
  /** Default 0.6. */
  child_portion_factor?: number;
  appliances: Appliance[];
  /** The household's diet. With `diets`, the most permissive of them (kept for older clients and labels). */
  diet: Diet;
  /**
   * Several diets at one table (e.g. veg + egg, or jain + non-veg). A dish is
   * allowed when it fully fits at least one of them. Omitted → just `diet`.
   */
  diets?: Diet[];
  /** Default 'balanced'. */
  goal: Goal;
  /** Ingredients already at home: ingredient id → grams available. Cost ₹0 until used up. */
  pantry?: Record<string, number>;
  cuisines?: Cuisine[];
  spice_level?: 'mild' | 'medium' | 'hot';
  /** Ingredient ids to avoid. */
  dislikes?: string[];
  /** Ingredient ids to avoid (hard filter). */
  allergies?: string[];
  max_time_weekday_min?: number;
  max_time_weekend_min?: number;
  skill?: Skill;
  packed_lunch?: boolean;
  /** Max times one dish may repeat in a slot. Default 2 (spec: variety). */
  max_repeats_per_recipe?: number;
  /**
   * The user's own current market prices: ingredient id → ₹ per kg. Wins over
   * the city price table wherever cost is worked out (meals, scoring, the
   * shopping bill and pantry value). Unknown ids and non-positive values are ignored.
   */
  price_overrides?: Record<string, number>;
  /** Default 'Ranchi'. */
  city?: string;
  /** 1-based day numbers that are weekends (for time limits). Default: the last 2 days. */
  weekend_days?: number[];
}
