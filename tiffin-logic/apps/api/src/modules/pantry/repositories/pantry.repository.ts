/**
 * What's already in your kitchen.
 *
 * Pantry rows are `(user_id, ingredient_id) → grams`. They exist so the planner
 * can cook what you own before it puts it on the shopping list — the grocery
 * bill and the "money left" figure both depend on them.
 */
export interface PantryItem {
  ingredient_id: string;
  qty_g: number;
  updated_at: string;
}

export interface PantryRepository {
  list(userId: string): Promise<PantryItem[]>;
  /** Replaces the whole pantry in one shot (the app sends the list it shows). */
  replace(userId: string, items: Array<{ ingredient_id: string; qty_g: number }>): Promise<PantryItem[]>;
  remove(userId: string, ingredientId: string): Promise<boolean>;
}

export const PANTRY_REPOSITORY = Symbol('PANTRY_REPOSITORY');
