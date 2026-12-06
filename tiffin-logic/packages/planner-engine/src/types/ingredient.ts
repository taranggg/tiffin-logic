import type { ShopSection } from './enums.js';

/** Macros per 100 g (IFCT 2017). Also reused for per-serving nutrition. */
export interface NutritionPer100g {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
}

/** Diet-safety flags used by the final code check. */
export interface IngredientFlags {
  /** Potato, carrot, radish, beet, onion-family roots — Jain excludes. */
  is_root_vegetable: boolean;
  /** Onion / garlic — Jain excludes. */
  is_allium: boolean;
  contains_dairy: boolean;
  contains_egg: boolean;
  contains_meat: boolean;
  contains_honey: boolean;
}

/** One row of the ingredient table: IFCT nutrition + Ranchi prices. */
export interface Ingredient {
  id: string;
  name: string;
  hindi_name: string;
  shop_section: ShopSection;
  /** IFCT 2017 food code (NIN Hyderabad). Approximate mapping for MVP seed data. */
  ifct_code: string;
  /** Real pack sizes on sale, grams, ascending. Used to round the grocery list up. */
  pack_sizes_g: number[];
  nutrition: NutritionPer100g;
  /** Ranchi price per kg in ₹ (MVP seed table — admin updates monthly). */
  price_per_kg_inr: number;
  flags: IngredientFlags;
}
