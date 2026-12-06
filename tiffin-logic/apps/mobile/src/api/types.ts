/** Shapes returned by the API. They mirror @tiffin-logic/planner-engine. */

export type Slot = 'breakfast' | 'lunch' | 'evening_snack' | 'dinner';
export type Diet = 'veg' | 'egg' | 'nonveg' | 'jain' | 'vegan';
export type Goal = 'balanced' | 'high_protein' | 'weight_loss' | 'muscle_gain' | 'diabetic_friendly';

export interface Nutrition {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
}

export interface Meal {
  day: number;
  slot: Slot;
  recipe_id: string;
  recipe_name: string;
  servings: number;
  cost_inr: number;
  nutrition: Nutrition;
  time_min: number;
  is_weekend: boolean;
}

export interface GroceryItem {
  ingredient_id: string;
  name: string;
  shop_section: string;
  qty_needed_g: number;
  qty_from_pantry_g: number;
  qty_to_buy_g: number;
  packs: number;
  pack_size_g: number;
  cost_inr: number;
  /** ₹/kg this item was priced at. */
  price_per_kg_inr?: number;
  /** True when that price is the user's own market price. */
  own_price?: boolean;
}

export interface Budget {
  fits_budget: boolean;
  total_eaten_cost_inr: number;
  shopping_bill_inr: number;
  leftover_staples_inr: number;
  budget_inr: number;
  gap_inr: number;
  cost_per_day_inr: number;
  cost_per_meal_inr: number;
  money_left_inr: number;
  is_tight: boolean;
  warnings: string[];
  suggestions: string[];
}

export interface PlanInput {
  budget_inr: number;
  duration_days: number;
  slots: Slot[];
  adults: number;
  children: number;
  child_portion_factor?: number;
  appliances: string[];
  /** The most permissive of `diets` (older servers and labels read this). */
  diet: Diet;
  /** Several diets at one table; a dish is allowed when it fits any of them. */
  diets?: Diet[];
  goal?: Goal;
  pantry?: Record<string, number>;
  /** The user's own market prices: ingredient id → ₹ per kg. */
  price_overrides?: Record<string, number>;
  cuisines?: string[];
  city?: string;
  /** Share this plan with your household (set from the "Share with family" toggle). */
  household_id?: string;
}

export interface Plan {
  id: string;
  created_at: string;
  user_id?: string | null;
  /** Set when the plan is shared with a household. */
  household_id?: string | null;
  input: PlanInput;
  meals: Meal[];
  grocery_list: GroceryItem[];
  budget: Budget;
  daily_nutrition: Array<{ day: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number; meals_count: number }>;
  slot_targets_inr: Record<Slot, number>;
  prep_tips: string[];
  validation: { errors: string[] };
}

export interface AuthUser {
  id: string;
  email: string | null;
  created_at?: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: 'bearer';
  user: AuthUser;
}

export interface Household {
  id: string;
  owner_id: string;
  created_at: string;
}

export interface HouseholdMember {
  household_id: string;
  user_id: string;
  role: 'owner' | 'member';
  email?: string | null;
}

export interface HouseholdInvite {
  id: string;
  household_id: string;
  email: string;
  invited_by: string;
  status: 'pending' | 'accepted' | 'revoked';
  created_at: string;
}

export interface HouseholdView {
  household: Household;
  members: HouseholdMember[];
  pending_invites: HouseholdInvite[];
  is_owner: boolean;
}

export interface AiTurn {
  reply: string;
  source: 'model' | 'rules';
  provider: string;
  applied: string[];
  rejected: string[];
  plan: Plan;
}

export interface AiMessage {
  id: string;
  plan_id: string;
  role: 'user' | 'assistant';
  text: string;
  created_at: string;
}

export interface PantryRow {
  ingredient_id: string;
  name: string;
  shop_section: string;
  qty_g: number;
  updated_at: string;
}

export interface IngredientInfo {
  id: string;
  name: string;
  hindi_name: string;
  shop_section: string;
  price_per_kg_inr: number;
  pack_sizes_g: number[];
}

export interface PantryParse {
  matched: Array<{ ingredient_id: string; name: string; qty_g: number }>;
  unmatched: string[];
}

export interface RecipeSummary {
  id: string;
  name: string;
  diet: Diet;
  cuisine: string;
  time_min: number;
  appliances: string[];
  tags: string[];
  meal_type: Slot[];
  cost_per_person_inr: number;
  nutrition_per_serving: Nutrition;
}

export interface RecipeDetail extends RecipeSummary {
  steps: string[];
  prep_ahead: string | null;
  skill: string;
  rating?: number;
  ingredient_details: Array<{ item: string; name: string; grams: number; price_per_kg_inr: number }>;
}
