import { request, SLOW_TIMEOUT_MS } from './client';
import type {
  AiMessage,
  AiTurn,
  AuthSession,
  AuthUser,
  VerificationRequired,
  BillingCatalog,
  BillingPeriod,
  Diet,
  Entitlements,
  ExtraGroceryItem,
  HouseholdView,
  IngredientInfo,
  PantryParse,
  PantryRow,
  Plan,
  PlanInput,
  Profile,
  ProfileInput,
  RecipeDetail,
  RecipeSummary,
  Slot,
} from './types';

/**
 * Every endpoint the app calls. Every number shown in the app comes from the
 * server: the app never computes a price or a protein value itself.
 */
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
  /** A session, or `verification_required` when the email must be confirmed with a code first. */
  signUp: (email: string, password: string) =>
    request<AuthSession | VerificationRequired>('/auth/signup', { method: 'POST', body: JSON.stringify({ email, password }), skipRefresh: true }),

  signIn: (email: string, password: string) =>
    request<AuthSession>('/auth/signin', { method: 'POST', body: JSON.stringify({ email, password }), skipRefresh: true }),

  /** Email a one-time code: to sign in, or ("signup") to confirm a new account again. */
  sendOtp: (email: string, purpose: 'signin' | 'signup' = 'signin') =>
    request<{ sent: true }>('/auth/otp/send', { method: 'POST', body: JSON.stringify({ email, purpose }), skipRefresh: true }),

  /** Trade the emailed code for a session. New emails get an account here. */
  verifyOtp: (email: string, token: string) =>
    request<AuthSession>('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ email, token }), skipRefresh: true }),

  /** Trade a refresh token for a new session. Never retried on 401 itself. */
  refresh: (refreshToken: string) =>
    request<AuthSession>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
      skipRefresh: true,
    }),

  me: () => request<AuthUser>('/auth/me'),

  // ---- Account profile ----
  /** The saved profile, or defaults with `onboarded: false` when setup is not done. */
  profile: () => request<Profile>('/profile'),

  /** Save the whole profile; the first save finishes account setup. */
  saveProfile: (input: ProfileInput) =>
    request<Profile>('/profile', { method: 'PUT', body: JSON.stringify(input) }),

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
  aiChat: (planId: string | null, message: string, context: { today_day?: number; prices?: Record<string, number> } = {}) =>
    request<AiTurn>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ ...(planId ? { plan_id: planId } : {}), message, context }),
      timeoutMs: SLOW_TIMEOUT_MS,
    }),

  /** "I have paneer, rice, dal" — stock gets used before buying more. */
  aiFridge: (planId: string, text: string) =>
    request<AiTurn>('/ai/fridge', { method: 'POST', body: JSON.stringify({ plan_id: planId, text }), timeoutMs: SLOW_TIMEOUT_MS }),

  aiUsage: () =>
    request<{ used_today: number; limit: number; provider: string }>('/ai/usage'),

  aiMessages: (planId: string) =>
    request<AiMessage[]>(`/ai/plans/${encodeURIComponent(planId)}/messages`),

  // ---- Tiffin Logic Plus ----
  billingPlans: () => request<BillingCatalog>('/billing/plans'),
  entitlements: () => request<Entitlements>('/billing/me'),
  checkout: (period: BillingPeriod) =>
    request<Entitlements>('/billing/checkout', { method: 'POST', body: JSON.stringify({ period }) }),
  cancelPlus: () => request<Entitlements>('/billing/cancel', { method: 'POST', body: '{}' }),

  // ---- Shopping-list extras ----
  /** "2 kg sugar, dish soap" → lines priced by the engine (unknown items stay unpriced). */
  groceryQuote: (text: string, prices?: Record<string, number>) =>
    request<{ items: ExtraGroceryItem[]; unmatched: string[] }>('/grocery/quote', {
      method: 'POST',
      body: JSON.stringify({ text, ...(prices && Object.keys(prices).length ? { prices } : {}) }),
    }),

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
