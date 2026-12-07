import type { Appliance, Diet, Goal, MealSlot, PlannerInput } from '@tiffin-logic/planner-engine';
import type { PlusFeature } from '../billing/billing.types.js';
import type { ExtraGroceryItem } from '../grocery/grocery-quote.js';
import type { PantryRow } from '../pantry/pantry.service.js';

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

/** Screens the assistant can open. */
export type NavTarget =
  | 'week'
  | 'grocery'
  | 'pantry'
  | 'profile'
  | 'household'
  | 'favourites'
  | 'planner'
  | 'plus'
  | 'recipe'
  | 'cook';

/** Questions answered from engine figures the plan already holds. */
export type AnswerTopic = 'meals' | 'budget' | 'grocery' | 'pantry' | 'help';

/**
 * Everything else a person can do in the app, said in words. Like plan intents,
 * these carry no prices: the service validates every id and the engine prices
 * anything that costs money.
 */
export type AssistantAction =
  // Applied on the server (account data)
  | { type: 'pantry_add'; items: Record<string, number> }
  | { type: 'pantry_remove'; ingredient_ids: string[] }
  | { type: 'pantry_clear' }
  | { type: 'create_plan'; changes: RebuildChanges }
  | { type: 'answer'; topic: AnswerTopic; day?: number; slot?: MealSlot }
  // Applied on the device (state that lives there)
  | { type: 'grocery_add'; text: string }
  | { type: 'grocery_remove'; names: string[] }
  | { type: 'grocery_clear_extras' }
  | { type: 'grocery_mark'; ingredient_ids: string[] | 'all'; bought: boolean }
  | { type: 'mark_cooked'; day: number; slot: MealSlot; cooked: boolean }
  | { type: 'favourite'; recipe_id: string; on: boolean }
  | { type: 'navigate'; to: NavTarget; recipe_id?: string; day?: number; slot?: MealSlot }
  | { type: 'settings'; reminders?: boolean; lang?: 'en' | 'hi' }
  | { type: 'share_grocery'; via: 'whatsapp' | 'share' };

/** What the app is told to do on the device after a turn. */
export type ClientAction =
  | { type: 'grocery_add'; items: ExtraGroceryItem[] }
  | Extract<
      AssistantAction,
      {
        type:
          | 'grocery_remove'
          | 'grocery_clear_extras'
          | 'grocery_mark'
          | 'mark_cooked'
          | 'favourite'
          | 'navigate'
          | 'settings'
          | 'share_grocery';
      }
    >;

/** Device-side facts the app sends with a turn. */
export interface ChatClientContext {
  /** Which day of the plan "today" is (1-based), from the phone's calendar. */
  today_day?: number;
  /** The user's own market prices, so extras are priced like their plan. */
  prices?: Record<string, number>;
}

export interface AiProposal {
  /** Human sentence. Must not contain prices — the service adds engine numbers. */
  reply: string;
  intent: AiIntent;
  source: 'model' | 'rules';
  /** App actions beyond the plan ("add rice to my pantry"). */
  actions?: AssistantAction[];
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
  /** The plan after this turn; null when there is still no plan. */
  plan: unknown;
  /** Things the app should do on the device (shopping list, ticks, navigation…). */
  client_actions: ClientAction[];
  /** The pantry after this turn, when it changed. */
  pantry?: PantryRow[];
  /** Set when part of the request needs Plus; the app offers the upgrade. */
  plus_required?: PlusFeature;
}
