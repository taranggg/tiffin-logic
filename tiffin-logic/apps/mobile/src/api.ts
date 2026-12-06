import { Platform } from 'react-native';

/**
 * API client. Every number shown in this app comes from the server — the app
 * never computes a price or a protein value itself (spec: the engine is the
 * single source of truth). This file only moves data and formats text.
 */
const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'web' ? '' : 'http://localhost:3001');

/**
 * Auth token holder. Set by AuthProvider on sign-in/restore, cleared on sign-out.
 * Kept module-level so every request picks it up without threading props.
 */
let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}
export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: string[],
  ) {
    super(message);
  }
}

/** Most calls answer in well under a second; planning and chat get longer. */
const DEFAULT_TIMEOUT_MS = 20_000;
const SLOW_TIMEOUT_MS = 45_000;

async function request<T>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = init;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timer = controller
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      signal: controller?.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(rest.headers ?? {}),
      },
    });
  } catch {
    // Status -1 = took too long, 0 = never reached the server (see logic/errors.ts).
    throw timedOut
      ? new ApiError('The server took too long to answer.', -1)
      : new ApiError('Could not reach the Tiffin Logic server.', 0);
  } finally {
    if (timer) clearTimeout(timer);
  }

  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // A proxy error page or a half-written response: never crash on it.
    if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
    throw new ApiError('The server sent something we could not read.', 502);
  }

  if (!res.ok) {
    const message =
      typeof body?.message === 'string'
        ? body.message
        : Array.isArray(body?.message)
          ? 'Please check the highlighted fields.'
          : `Request failed (${res.status})`;
    throw new ApiError(message, res.status, Array.isArray(body?.message) ? body.message : undefined);
  }
  return body as T;
}

// ---- Shapes returned by the API (mirrors @tiffin-logic/planner-engine) ----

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
  diet: Diet;
  goal?: Goal;
  pantry?: Record<string, number>;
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

// ---- Endpoints ----

export const api = {
  health: () => request<{ status: string; persistence: string }>('/health'),

  createPlan: (input: PlanInput) =>
    request<Plan>('/plans', { method: 'POST', body: JSON.stringify(input), timeoutMs: SLOW_TIMEOUT_MS }),

  getPlan: (id: string) => request<Plan>(`/plans/${encodeURIComponent(id)}`),

  swapMeal: (id: string, day: number, slot: Slot, recipeId: string) =>
    request<Plan>(`/plans/${encodeURIComponent(id)}/swap`, {
      method: 'POST',
      body: JSON.stringify({ day, slot, recipe_id: recipeId }),
      timeoutMs: SLOW_TIMEOUT_MS,
    }),

  // ---- Auth ----
  signUp: (email: string, password: string) =>
    request<AuthSession>('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password }) }),

  signIn: (email: string, password: string) =>
    request<AuthSession>('/auth/signin', { method: 'POST', body: JSON.stringify({ email, password }) }),

  me: () => request<AuthUser>('/auth/me'),

  /**
   * Keep plans built before signing in. The server attaches only unowned plans,
   * so a stale id from another account is reported back instead of stolen.
   */
  claimPlans: (planIds: string[]) =>
    request<{ claimed: string[]; already_yours: string[]; skipped: Array<{ id: string; reason: string }> }>(
      '/plans/claim',
      { method: 'POST', body: JSON.stringify({ plan_ids: planIds }) },
    ),

  // ---- AI (phase 2) ----
  /** Words in, a re-planned week out. The engine computes every number. */
  aiChat: (planId: string, message: string) =>
    request<AiTurn>('/ai/chat', { method: 'POST', body: JSON.stringify({ plan_id: planId, message }), timeoutMs: SLOW_TIMEOUT_MS }),

  /** "I have paneer, rice, dal" — stock gets used before buying more. */
  aiFridge: (planId: string, text: string) =>
    request<AiTurn>('/ai/fridge', { method: 'POST', body: JSON.stringify({ plan_id: planId, text }), timeoutMs: SLOW_TIMEOUT_MS }),

  aiUsage: () =>
    request<{ used_today: number; limit: number; provider: string }>('/ai/usage'),

  aiMessages: (planId: string) =>
    request<AiMessage[]>(`/ai/plans/${encodeURIComponent(planId)}/messages`),

  // ---- Household (family plan) ----
  /** Null when you have no household; a pending invite is accepted on this call. */
  myHousehold: () => request<HouseholdView | null>('/households/mine'),

  createHousehold: () => request<HouseholdView>('/households', { method: 'POST', body: '{}' }),

  inviteToHousehold: (email: string) =>
    request<HouseholdView>('/households/invites', { method: 'POST', body: JSON.stringify({ email }) }),

  revokeInvite: async (id: string) => {
    await request<null>(`/households/invites/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  removeMember: async (userId: string) => {
    await request<null>(`/households/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  },

  /** Leave; an owner dissolves the household for everyone. */
  leaveHousehold: async () => {
    await request<null>('/households/mine', { method: 'DELETE' });
  },

  // ---- Pantry (what's already at home) ----
  pantry: () => request<PantryRow[]>('/pantry'),

  /** Replaces the whole pantry — the app sends exactly what the screen shows. */
  savePantry: (items: Array<{ ingredient_id: string; qty_g: number }>) =>
    request<PantryRow[]>('/pantry', { method: 'PUT', body: JSON.stringify({ items }) }),

  /** "1 kg rice, paneer, dal" → recognised ingredients; no model involved. */
  parsePantry: (text: string) =>
    request<PantryParse>('/pantry/parse', { method: 'POST', body: JSON.stringify({ text }) }),

  ingredients: () => request<IngredientInfo[]>('/ingredients'),

  // ---- Plan history ----
  listPlans: () => request<Plan[]>('/plans'),

  deletePlan: async (id: string) => {
    await request<null>(`/plans/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  recipes: (params: { slot?: Slot; diet?: Diet } = {}) => {
    const qs = new URLSearchParams();
    if (params.slot) qs.set('slot', params.slot);
    if (params.diet) qs.set('diet', params.diet);
    const suffix = qs.toString() ? `?${qs}` : '';
    return request<RecipeSummary[]>(`/recipes${suffix}`);
  },

  recipe: (id: string) => request<RecipeDetail>(`/recipes/${encodeURIComponent(id)}`),
};
