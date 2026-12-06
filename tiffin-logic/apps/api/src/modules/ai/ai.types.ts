import type { Appliance, Diet, Goal, MealSlot, PlannerInput } from '@tiffin-logic/planner-engine';

/**
 * The AI never produces numbers. It produces *intents* — a structured decision
 * about what the person wants changed — and the engine turns that into rupees,
 * grams and plates. That is the spec guardrail, enforced in types rather than
 * in a prompt someone can talk their way past.
 */
export type AiFeature = 'chat_edit' | 'fridge_scan' | 'adaptation';

/** Input changes an AI edit may request. Deliberately narrow. */
export type RebuildChanges = Partial<{
  budget_inr: number;
  duration_days: number;
  slots: MealSlot[];
  adults: number;
  children: number;
  appliances: Appliance[];
  diet: Diet;
  goal: Goal;
  max_time_weekday_min: number;
  pantry: Record<string, number>;
  dislikes: string[];
}>;

export type AiIntent =
  /** Change one meal — must name a recipe that survived the engine's shortlist. */
  | { kind: 'swap_meal'; day: number; slot: MealSlot; recipe_id: string }
  /** Re-plan with different inputs; the engine rebuilds every number. */
  | { kind: 'rebuild'; changes: RebuildChanges }
  /** Nothing actionable (chit-chat, or a request we can't honour safely). */
  | { kind: 'none'; reason: string };

/** One line of a shortlist: only facts the engine already computed. */
export interface ShortlistEntry {
  recipe_id: string;
  name: string;
  cost_per_person_inr: number;
  protein_g: number;
  time_min: number;
}

export interface AiContext {
  message: string;
  plan: {
    id: string;
    input: PlannerInput;
    meals: Array<{ day: number; slot: MealSlot; recipe_id: string; recipe_name: string; cost_inr: number }>;
    total_eaten_cost_inr: number;
    budget_inr: number;
    fits_budget: boolean;
  };
  /** Engine shortlists per slot — the only dishes a *model* may pick from. */
  shortlist: Record<string, ShortlistEntry[]>;
  /**
   * Every dish that is legal for this plan's slot (diet, appliances, time,
   * allergens) — the engine's filtered pool, not ranked. Used to honour a dish
   * the user names explicitly ("put poha on day 2"), which may rank below the
   * shortlist's top 12 while still being perfectly safe to cook.
   */
  pool: Record<string, ShortlistEntry[]>;
  /** Ingredient ids + names the planner knows, for "I have X at home" matching. */
  ingredients: Array<{ id: string; name: string; hindi_name?: string }>;
}

export interface AiProposal {
  /** Human sentence. Must not contain prices — the service adds engine numbers. */
  reply: string;
  intent: AiIntent;
  source: 'model' | 'rules';
}

export interface AiProvider {
  readonly name: string;
  propose(ctx: AiContext): Promise<AiProposal>;
}

/** Applied result returned to the app. */
export interface AiTurnResult {
  reply: string;
  source: 'model' | 'rules';
  provider: string;
  /** Human-readable list of what actually changed. */
  applied: string[];
  /** Requests the guardrail refused (e.g. a dish outside the shortlist). */
  rejected: string[];
  plan: unknown;
}
