import type { MealSlot, ShopSection } from './enums.js';
import type { NutritionPer100g } from './ingredient.js';
import type { PlannerInput } from './planner-input.js';

export interface PlannedMeal {
  /** 1-based. */
  day: number;
  slot: MealSlot;
  recipe_id: string;
  recipe_name: string;
  /** Effective people (adults + children × factor). */
  servings: number;
  /** Cost of food eaten for this meal (household). */
  cost_inr: number;
  /** Per serving (per person). */
  nutrition: NutritionPer100g;
  time_min: number;
  is_weekend: boolean;
}

export interface GroceryItem {
  ingredient_id: string;
  name: string;
  shop_section: ShopSection;
  /** Total grams the plan eats. */
  qty_needed_g: number;
  qty_from_pantry_g: number;
  /** Rounded up to pack sizes. */
  qty_to_buy_g: number;
  /** Number of packs (greedy pack-size fill). */
  packs: number;
  /** Largest pack used (for display). */
  pack_size_g: number;
  /** Shopping cost for this item. */
  cost_inr: number;
  /** ₹/kg this item was priced at. */
  price_per_kg_inr?: number;
  /** True when that price is the user's own market price, not the city table. */
  own_price?: boolean;
}

export interface BudgetFeedback {
  fits_budget: boolean;
  total_eaten_cost_inr: number;
  shopping_bill_inr: number;
  /** Shopping − eaten. */
  leftover_staples_inr: number;
  budget_inr: number;
  /** > 0 means over budget by this much. */
  gap_inr: number;
  cost_per_day_inr: number;
  cost_per_meal_inr: number;
  money_left_inr: number;
  is_tight: boolean;
  warnings: string[];
  /** Smallest fixes, e.g. "Add ₹150" / "Drop the evening snack". */
  suggestions: string[];
}

export interface DailyNutrition {
  day: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  meals_count: number;
}

export interface PlanValidation {
  all_meals_within_diet: boolean;
  all_meals_cookable: boolean;
  all_slots_covered: boolean;
  repeats_ok: boolean;
  errors: string[];
  /** Non-blocking disclosures, e.g. "a small pool means some dishes repeat". */
  notes: string[];
}

export interface PlanResult {
  input: PlannerInput;
  meals: PlannedMeal[];
  grocery_list: GroceryItem[];
  budget: BudgetFeedback;
  /** Per-day nutrition (per person). */
  daily_nutrition: DailyNutrition[];
  /** Slot targets from the budget split (spec: Budget split across slots). */
  slot_targets_inr: Record<MealSlot, number>;
  prep_tips: string[];
  /** Shortlist size per slot — what would be sent to AI in phase 2. */
  shortlist_counts: Record<string, number>;
  /** True when the greedy fallback ran (AI unavailable / guest). */
  used_greedy_fallback: boolean;
  validation: PlanValidation;
}
