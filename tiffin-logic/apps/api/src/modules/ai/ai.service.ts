import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  buildShortlists,
  filterRecipesForSlot,
  INGREDIENTS,
  INGREDIENT_MAP,
  recipeCostPerPersonInr,
  recipeNutritionPerServing,
  RECIPES,
  RECIPE_MAP,
  type Appliance,
  type Diet,
  type Goal,
  type MealSlot,
  type PlannerInput,
} from '@tiffin-logic/planner-engine';
import { APP_CONFIG, type AppConfig } from '../../config/index.js';
import type { AuthUser } from '../auth/index.js';
import { BillingService, PlusRequiredException, type PlusFeature } from '../billing/index.js';
import { cleanPrices } from '../grocery/grocery.controller.js';
import { quoteGroceryText } from '../grocery/grocery-quote.js';
import { matchPantryWithQuantities } from '../pantry/pantry-matcher.js';
import { PantryService, type PantryRow } from '../pantry/pantry.service.js';
import type { StoredPlan } from '../plans/repositories/plans.repository.js';
import { PlansService } from '../plans/plans.service.js';
import type {
  AiContext,
  AiFeature,
  AiIntent,
  AiProvider,
  AiTurnResult,
  AssistantAction,
  ChatClientContext,
  ClientAction,
  RebuildChanges,
  ShortlistEntry,
} from './ai.types.js';
import { parseAssistant } from './providers/assistant.parser.js';
import { sanitiseReply } from './providers/sanitise-reply.js';
import { AI_PROVIDER, AI_REPOSITORY, type AiRepository } from './repositories/ai.repository.js';

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain', 'vegan'];
const GOALS: Goal[] = ['balanced', 'high_protein', 'weight_loss', 'muscle_gain', 'diabetic_friendly'];
const APPLIANCES: Appliance[] = [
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

const rupees = (amount: number): string => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const grams = (g: number): string => (g >= 1000 ? `${+(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`);
const slotName = (slot: string) => slot.replace(/_/g, ' ');

/** The week a brand-new plan starts from when chat creates one: the app's "sample week" answers. */
export const DEFAULT_CHAT_PLAN_INPUT: PlannerInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove', 'pressure_cooker'],
  diet: 'veg',
  goal: 'balanced',
} as PlannerInput;

const HELP_TEXT =
  'I can build a plan, change it (cheaper, more protein, no onion, swap a dish), add to your pantry or shopping list, ' +
  'tick off what you bought, mark meals cooked, save favourites, open any screen, and turn reminders or Hindi on or off. Just say it.';

/** "today" / "tomorrow" → "day N", so the plan provider understands relative days. */
export function resolveRelativeDays(message: string, todayDay?: number): string {
  if (!todayDay) return message;
  return message
    .replace(/\b(today'?s?|aaj)\b/gi, `day ${todayDay}`)
    .replace(/\b(tomorrow'?s?)\b/gi, `day ${todayDay + 1}`)
    .replace(/\byesterday'?s?\b/gi, `day ${Math.max(1, todayDay - 1)}`);
}

/** Running state of one chat turn. */
interface Turn {
  plan: StoredPlan | null;
  notes: string[];
  applied: string[];
  rejected: string[];
  client: ClientAction[];
  pantry?: PantryRow[];
  plusRequired?: PlusFeature;
}

/**
 * The AI layer.
 *
 * Division of labour, enforced here and in the types rather than in a prompt:
 *  - The **provider** only proposes a structured intent (swap this meal to one of
 *    these shortlisted dishes / re-plan with these inputs).
 *  - This service **re-validates** every intent against the engine's own
 *    shortlists and input bounds, so an invented dish, impossible day, or
 *    out-of-range budget dies before it can touch a plan.
 *  - The **engine** recomputes every number, and the reply text is composed from
 *    those numbers — the model never gets to state a price.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_REPOSITORY) private readonly repo: AiRepository,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly plans: PlansService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    /** Always provided by AiModule; optional so unit tests can build a bare service. */
    @Optional() private readonly billing?: BillingService,
    @Optional() private readonly pantry?: PantryService,
  ) {}

  get providerName(): string {
    return this.provider.name;
  }

  /** Daily AI allowance: the tier's limit when billing is wired, else the configured one. */
  private async dailyLimit(userId: string): Promise<number> {
    if (this.billing) return (await this.billing.entitlements(userId)).limits.ai_daily;
    return this.config.ai?.dailyLimit ?? 40;
  }

  private async isPlus(userId: string): Promise<boolean> {
    return this.billing ? this.billing.isPlus(userId) : true;
  }

  /**
   * POST /ai/chat — the assistant. One message can change the plan ("make it
   * cheaper"), act on the rest of the app ("add 2 kg rice to my pantry", "I
   * bought the onions", "open my shopping list"), ask a question ("what's for
   * dinner today?"), or start a plan when there is none. Every clause is
   * validated here; every number in the reply comes from the engine.
   */
  async chat(
    user: AuthUser,
    planId: string | null | undefined,
    message: string,
    client: ChatClientContext = {},
  ): Promise<AiTurnResult> {
    const trimmed = message.trim();
    if (!trimmed) throw new BadRequestException('Say what you would like changed.');

    const plan = planId ? await this.plans.findOne(planId, user.id) : null;
    await this.enforceQuota(user, 'chat_edit');

    const turn: Turn = { plan, notes: [], applied: [], rejected: [], client: [] };
    const todayDay =
      plan && client.today_day && client.today_day <= plan.input.duration_days ? client.today_day : undefined;
    const prices = cleanPrices(client.prices);

    const parsed = parseAssistant({
      message: trimmed,
      plan: plan ? { input: plan.input as PlannerInput, meals: plan.meals } : null,
      todayDay,
      ingredients: INGREDIENTS,
    });

    for (const action of parsed?.actions ?? []) {
      await this.runAction(action, turn, user, { message: trimmed, todayDay, prices });
    }

    // Whatever the assistant parser did not claim is a request about the plan.
    const planText = parsed ? parsed.unhandled.join('. ') : trimmed;
    let source: 'model' | 'rules' = 'rules';
    let planReply = '';
    if (planText) {
      if (turn.plan) {
        const before = turn.plan;
        const ctx = this.buildContext(before, resolveRelativeDays(planText, todayDay));
        const proposal = await this.provider.propose(ctx);
        source = proposal.source;
        const intent = await this.gateIntent(proposal.intent, turn, user);
        const outcome = await this.applyProposal(before, intent, user, 'chat_edit');
        turn.plan = outcome.plan;
        turn.applied.push(...outcome.applied);
        turn.rejected.push(...outcome.rejected);
        // An app action already answered: a "nothing to change" from the plan side is noise.
        const quiet = intent.kind === 'none' && (turn.applied.length > 0 || turn.notes.length > 0);
        planReply = quiet ? '' : this.composeReply(proposal.reply, outcome, before, outcome.plan);
      } else {
        // No plan yet: a plan-shaped request ("₹1500 a week, veg, for two") starts one.
        // "make it cheaper" with nothing to make cheaper is not a request for a plan.
        const planShaped =
          /(\bplan\b|\bweek|\bdays?\b|\bmonth|\bmeals?\b|₹|\brs\b|\brupees?\b|\bbudget\b|\bveg|\bjain\b|\bvegan\b|\bpeople\b|\badults?\b|\bkids?\b|\bchildren\b)/i.test(
            planText,
          );
        const created =
          planShaped && (await this.createPlanFromWords(planText, turn, user, prices, { onlyIfChanges: true }));
        if (!created) {
          turn.notes.push(
            'You do not have a plan yet. Say something like "make me a veg plan for ₹1500" and I will build one.',
          );
        }
      }
    }

    if (parsed?.asks.length) turn.notes.push(...parsed.asks);
    const reply = [...turn.notes, planReply].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || HELP_TEXT;

    if (turn.plan) {
      await this.repo.logMessage({ planId: turn.plan.id, role: 'user', text: trimmed });
      await this.repo.logMessage({
        planId: turn.plan.id,
        role: 'assistant',
        text: reply,
        actions: { actions: parsed?.actions ?? [], applied: turn.applied, rejected: turn.rejected },
      });
    }

    return {
      reply,
      source,
      provider: this.provider.name,
      applied: turn.applied,
      rejected: turn.rejected.filter(Boolean),
      plan: turn.plan,
      client_actions: turn.client,
      ...(turn.pantry ? { pantry: turn.pantry } : {}),
      ...(turn.plusRequired ? { plus_required: turn.plusRequired } : {}),
    };
  }

  /**
   * Plus limits on a plan intent, applied softly: the free part of a request
   * still happens, and the reply says what needs Plus.
   */
  private async gateIntent(intent: AiIntent, turn: Turn, user: AuthUser): Promise<AiIntent> {
    if (intent.kind !== 'rebuild' || (await this.isPlus(user.id))) return intent;
    const changes = { ...intent.changes };

    if (changes.pantry) {
      // Free: what you have is saved to the pantry (used by your next plan);
      // re-planning this week around it is Plus.
      const before = (turn.plan?.input as PlannerInput | undefined)?.pantry ?? {};
      const added = Object.fromEntries(Object.entries(changes.pantry).filter(([id]) => !(id in before)));
      delete changes.pantry;
      if (Object.keys(added).length > 0 && this.pantry) {
        turn.pantry = await this.pantry.addItems(user.id, added);
        turn.applied.push(`Pantry: added ${this.names(Object.keys(added))}`);
        turn.notes.push(
          'I saved those to your pantry, so your next plan uses them first. Re-planning this week around them is part of Plus.',
        );
        turn.plusRequired = 'fridge_replan';
      }
    }
    if (changes.duration_days !== undefined && this.billing) {
      const max = (await this.billing.entitlements(user.id)).limits.max_days;
      if (changes.duration_days > max) {
        delete changes.duration_days;
        turn.rejected.push(`Plans longer than ${max} days are part of Plus.`);
        turn.notes.push(
          `Plans longer than ${max} days are part of Plus, so this one stays at ${turn.plan?.input.duration_days ?? max} days.`,
        );
        turn.plusRequired = 'long_plans';
      }
    }
    return Object.keys(changes).length > 0 ? { kind: 'rebuild', changes } : { kind: 'none', reason: '' };
  }

  /** Build a new plan from words, starting from the current plan's answers or the sample week. */
  private async createPlanFromWords(
    text: string,
    turn: Turn,
    user: AuthUser,
    prices: Record<string, number> | undefined,
    opts: { onlyIfChanges: boolean },
  ): Promise<boolean> {
    const base: PlannerInput = { ...((turn.plan?.input as PlannerInput | undefined) ?? DEFAULT_CHAT_PLAN_INPUT) };
    delete base.pantry;
    if (prices && Object.keys(prices).length > 0) base.price_overrides = prices;
    const stockRows = this.pantry ? await this.pantry.list(user.id).catch(() => []) : [];
    if (stockRows.length > 0) base.pantry = Object.fromEntries(stockRows.map((r) => [r.ingredient_id, r.qty_g]));

    const virtual = this.virtualPlan(base);
    const proposal = await this.provider.propose(this.buildContext(virtual, text));
    const rawChanges = proposal.intent.kind === 'rebuild' ? proposal.intent.changes : {};
    if (opts.onlyIfChanges && Object.keys(rawChanges).length === 0) return false;

    const rejected: string[] = [];
    const changes = this.sanitiseChanges(rawChanges, virtual, rejected);
    turn.rejected.push(...rejected);
    const input: PlannerInput = { ...base, ...changes };
    if (changes.diet) delete input.diets;

    try {
      const created = await this.plans.create(input as never, user.id);
      turn.plan = created;
      const b = created.budget;
      turn.applied.push('New plan', ...describeChanges(changes, input));
      turn.notes.push(
        `Your new ${input.duration_days}-day plan is ready: ${rupees(b.total_eaten_cost_inr)} for ${created.meals.length} meals` +
          (b.fits_budget
            ? `, inside your ${rupees(b.budget_inr)} budget.`
            : `, ${rupees(b.gap_inr)} over your ${rupees(b.budget_inr)} budget.`),
      );
      turn.client.push({ type: 'navigate', to: 'week' });
    } catch (error) {
      if (error instanceof PlusRequiredException) {
        const body = error.getResponse() as { message?: string; feature?: PlusFeature };
        turn.notes.push(body.message ?? 'That needs Plus.');
        turn.plusRequired = body.feature;
      } else if (error instanceof BadRequestException) {
        turn.notes.push(`I could not build that plan: ${error.message}`);
      } else {
        throw error;
      }
    }
    return true;
  }

  /** A plan-shaped stand-in so the providers can read a request before any plan exists. */
  private virtualPlan(input: PlannerInput): StoredPlan {
    return {
      id: 'new',
      input,
      meals: [],
      budget: { total_eaten_cost_inr: 0, budget_inr: input.budget_inr, fits_budget: true },
    } as unknown as StoredPlan;
  }

  private names(ids: string[]): string {
    const list = ids.map((id) => INGREDIENT_MAP[id]?.name ?? id);
    return list.length > 4 ? `${list.slice(0, 4).join(', ')} and ${list.length - 4} more` : list.join(', ');
  }

  /** Validate and carry out one app action. Unknown ids never get past here. */
  private async runAction(
    action: AssistantAction,
    turn: Turn,
    user: AuthUser,
    env: { message: string; todayDay?: number; prices?: Record<string, number> },
  ): Promise<void> {
    const plan = turn.plan;
    const known = (ids: string[]) => ids.filter((id) => !!INGREDIENT_MAP[id]);

    switch (action.type) {
      case 'pantry_add': {
        if (!this.pantry) return;
        const items = Object.fromEntries(Object.entries(action.items).filter(([id, g]) => INGREDIENT_MAP[id] && g > 0));
        if (Object.keys(items).length === 0) return;
        turn.pantry = await this.pantry.addItems(user.id, items);
        const list = Object.entries(items).map(([id, g]) => `${INGREDIENT_MAP[id].name} (${grams(g)})`);
        turn.applied.push(`Pantry: added ${list.join(', ')}`);
        turn.notes.push(`Added to your pantry: ${list.join(', ')}. Your next plan uses them before buying more.`);
        return;
      }
      case 'pantry_remove': {
        if (!this.pantry) return;
        const ids = known(action.ingredient_ids);
        if (ids.length === 0) return;
        turn.pantry = await this.pantry.removeItems(user.id, ids);
        turn.applied.push(`Pantry: removed ${this.names(ids)}`);
        turn.notes.push(`Took ${this.names(ids)} out of your pantry.`);
        return;
      }
      case 'pantry_clear': {
        if (!this.pantry) return;
        turn.pantry = await this.pantry.clear(user.id);
        turn.applied.push('Pantry cleared');
        turn.notes.push('Your pantry is empty now.');
        return;
      }
      case 'create_plan': {
        await this.createPlanFromWords(env.message, turn, user, env.prices, { onlyIfChanges: false });
        return;
      }
      case 'answer': {
        turn.notes.push(await this.answer(action.topic, plan, user, action.day, action.slot));
        return;
      }
      case 'grocery_add': {
        const { items } = quoteGroceryText(action.text, env.prices);
        if (items.length === 0) {
          turn.notes.push('I could not tell what to add. Try "add 2 kg sugar to my shopping list".');
          return;
        }
        turn.client.push({ type: 'grocery_add', items });
        const priced = items.filter((i) => i.cost_inr !== null);
        const cost = priced.reduce((sum, i) => sum + (i.cost_inr ?? 0), 0);
        const list = items.map((i) => (i.ingredient_id ? `${i.name} (${grams(i.qty_to_buy_g)})` : i.name));
        turn.applied.push(`Shopping list: added ${list.join(', ')}`);
        turn.notes.push(
          `Added to your shopping list: ${list.join(', ')}.` +
            (priced.length > 0 ? ` That is about ${rupees(cost)} at your prices.` : ''),
        );
        return;
      }
      case 'grocery_remove': {
        turn.client.push(action);
        turn.applied.push(`Shopping list: removed ${action.names.join(', ')}`);
        turn.notes.push(`Taking ${action.names.join(', ')} off your shopping list.`);
        return;
      }
      case 'grocery_clear_extras': {
        turn.client.push(action);
        turn.applied.push('Shopping list: extras cleared');
        turn.notes.push("Cleared the items you added by hand. The plan's own list stays.");
        return;
      }
      case 'grocery_mark': {
        const ids = action.ingredient_ids === 'all' ? 'all' : known(action.ingredient_ids);
        if (ids !== 'all' && ids.length === 0) return;
        turn.client.push({ ...action, ingredient_ids: ids });
        const what = ids === 'all' ? 'everything' : this.names(ids);
        turn.applied.push(`${action.bought ? 'Ticked' : 'Unticked'} ${what}`);
        turn.notes.push(action.bought ? `Ticked off ${what} on your shopping list.` : `Unticked ${what}.`);
        return;
      }
      case 'mark_cooked': {
        if (!plan) return;
        const meal = plan.meals.find((m) => m.day === action.day && m.slot === action.slot);
        if (!meal) {
          turn.notes.push(`There is no ${slotName(action.slot)} on day ${action.day} in this plan.`);
          return;
        }
        turn.client.push(action);
        turn.applied.push(`Day ${action.day} ${slotName(action.slot)} ${action.cooked ? 'cooked' : 'not cooked'}`);
        turn.notes.push(
          action.cooked
            ? `Nice. Marked day ${action.day} ${slotName(action.slot)} (${meal.recipe_name}) as cooked.`
            : `Marked day ${action.day} ${slotName(action.slot)} as not cooked yet.`,
        );
        return;
      }
      case 'favourite': {
        const recipe = RECIPE_MAP[action.recipe_id];
        if (!recipe) return;
        turn.client.push(action);
        turn.applied.push(`${action.on ? 'Saved' : 'Removed'} ${recipe.name} ${action.on ? 'to' : 'from'} favourites`);
        turn.notes.push(
          action.on ? `Saved ${recipe.name} to your favourites.` : `Removed ${recipe.name} from your favourites.`,
        );
        return;
      }
      case 'navigate': {
        if ((action.to === 'recipe' || action.to === 'cook') && (!action.recipe_id || !RECIPE_MAP[action.recipe_id]))
          return;
        if (action.to === 'week' && !plan) {
          turn.notes.push('There is no plan to show yet. Say "make me a plan" to start one.');
          return;
        }
        turn.client.push(action);
        const label =
          action.to === 'recipe'
            ? `the recipe for ${RECIPE_MAP[action.recipe_id!].name}`
            : action.to === 'cook'
              ? `cook mode for ${RECIPE_MAP[action.recipe_id!].name}`
              : {
                  week: 'your week',
                  grocery: 'your shopping list',
                  pantry: 'your pantry',
                  profile: 'your profile',
                  household: 'your household',
                  favourites: 'your favourites',
                  planner: 'the planner',
                  plus: 'Tiffin Logic Plus',
                }[action.to];
        turn.notes.push(`Opening ${label}.`);
        return;
      }
      case 'settings': {
        turn.client.push(action);
        if (action.reminders !== undefined) {
          turn.applied.push(`Reminders ${action.reminders ? 'on' : 'off'}`);
          turn.notes.push(action.reminders ? 'Meal reminders are on.' : 'Meal reminders are off.');
        }
        if (action.lang) {
          turn.applied.push(`Language: ${action.lang === 'hi' ? 'Hindi' : 'English'}`);
          turn.notes.push(action.lang === 'hi' ? 'The app is in Hindi now.' : 'The app is in English now.');
        }
        return;
      }
      case 'share_grocery': {
        turn.client.push(action);
        turn.notes.push(
          action.via === 'whatsapp' ? 'Opening WhatsApp with your list.' : 'Opening share for your list.',
        );
        return;
      }
    }
  }

  /** Answers are written from figures the engine already computed. */
  private async answer(
    topic: 'meals' | 'budget' | 'grocery' | 'pantry' | 'help',
    plan: StoredPlan | null,
    user: AuthUser,
    day?: number,
    slot?: MealSlot,
  ): Promise<string> {
    if (topic === 'help') return HELP_TEXT;
    if (topic === 'pantry') {
      const rows = this.pantry ? await this.pantry.list(user.id) : [];
      if (rows.length === 0) return 'Your pantry is empty. Say "add 2 kg rice to my pantry" to start it.';
      return `In your pantry: ${rows.map((r) => `${r.name} (${grams(r.qty_g)})`).join(', ')}.`;
    }
    if (!plan) return 'You do not have a plan yet. Say "make me a plan" to start one.';
    const b = plan.budget;
    if (topic === 'budget') {
      return (
        `This plan comes to ${rupees(b.total_eaten_cost_inr)} for ${plan.meals.length} meals, about ${rupees(b.cost_per_day_inr)} a day. ` +
        (b.fits_budget
          ? `That fits your ${rupees(b.budget_inr)} budget with ${rupees(b.money_left_inr)} to spare.`
          : `That is ${rupees(b.gap_inr)} over your ${rupees(b.budget_inr)} budget.`)
      );
    }
    if (topic === 'grocery') {
      const fromPantry = plan.grocery_list.filter((g) => g.qty_from_pantry_g > 0).length;
      return (
        `The shopping bill for this plan is ${rupees(b.shopping_bill_inr)} across ${plan.grocery_list.length} items` +
        (fromPantry > 0 ? `, with ${fromPantry} partly covered by your pantry.` : '.') +
        ' Anything you added by hand is on top of that.'
      );
    }
    const d = day ?? 1;
    const meals = plan.meals.filter((m) => m.day === d && (!slot || m.slot === slot));
    if (meals.length === 0) return slot ? `There is no ${slotName(slot)} on day ${d}.` : `This plan has no day ${d}.`;
    return `Day ${d}: ${meals.map((m) => `${slotName(m.slot)} is ${m.recipe_name}`).join(', ')}.`;
  }

  /**
   * POST /ai/fridge — what's actually in the kitchen right now.
   * Text works with no external service. A photo needs a vision model, and we
   * say so instead of pretending to read it.
   */
  async fridge(user: AuthUser, planId: string, input: { text?: string; image_base64?: string }): Promise<AiTurnResult> {
    const plan = await this.plans.findOne(planId, user.id);
    await this.billing?.assert(user.id, 'fridge_replan');

    if (!input.text?.trim() && input.image_base64) {
      throw new ServiceUnavailableException(
        'Reading a fridge photo needs a vision model, which this build does not have configured. ' +
          'Type what you have instead — the engine will use it up first.',
      );
    }
    if (!input.text?.trim()) throw new BadRequestException('List what you have at home.');

    await this.enforceQuota(user, 'fridge_scan');
    const message = `I have ${input.text.trim()} at home`;
    await this.repo.logMessage({ planId, role: 'user', text: message });

    const ctx = this.buildContext(plan, message);
    const proposal = await this.provider.propose(ctx);

    // A stock request only ever re-plans with a pantry; meal swaps are not the ask.
    const intent: AiIntent =
      proposal.intent.kind === 'rebuild' && proposal.intent.changes.pantry
        ? { kind: 'rebuild', changes: { pantry: proposal.intent.changes.pantry } }
        : { kind: 'rebuild', changes: { pantry: this.pantryFromText(input.text, ctx) } };

    const outcome = await this.applyProposal(plan, intent, user, 'fridge_scan');
    const reply = this.composeReply(
      'Using up what you already have — that money is already spent.',
      { ...outcome, applied: outcome.applied },
      plan,
      outcome.plan,
    );
    await this.repo.logMessage({
      planId,
      role: 'assistant',
      text: reply,
      actions: { intent, applied: outcome.applied },
    });

    return {
      reply,
      source: proposal.source,
      provider: this.provider.name,
      applied: outcome.applied,
      rejected: outcome.rejected,
      plan: outcome.plan,
      client_actions: [],
    };
  }

  /** GET /ai/usage — how much of the daily allowance is used. */
  async usage(user: AuthUser): Promise<{ used_today: number; limit: number; provider: string }> {
    const used = await this.repo.countUsageToday(user.id);
    return { used_today: used, limit: await this.dailyLimit(user.id), provider: this.provider.name };
  }

  async history(user: AuthUser, planId: string) {
    await this.plans.findOne(planId, user.id);
    return this.repo.listMessages(planId);
  }

  // ---------------- internals ----------------

  private async enforceQuota(user: AuthUser, feature: AiFeature): Promise<void> {
    const used = await this.repo.countUsageToday(user.id);
    const limit = await this.dailyLimit(user.id);
    if (used >= limit) {
      throw new HttpException(
        `You have used all ${limit} AI requests for today. Everything else in the app still works — and the plan you have is already engine-checked.` +
          (this.billing && !(await this.isPlus(user.id)) ? ' Plus gives you ten times as many.' : ''),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.repo.logUsage(user.id, feature);
  }

  /** Engine shortlists per slot — the only dishes an AI is allowed to choose. */
  private buildContext(plan: StoredPlan, message: string): AiContext {
    const shortlists = buildShortlists(plan.input as PlannerInput);
    const shortlist: Record<string, ShortlistEntry[]> = {};
    for (const [slot, entries] of Object.entries(shortlists)) {
      shortlist[slot] = entries.slice(0, 12).map((entry) => ({
        recipe_id: entry.recipe.id,
        name: entry.recipe.name,
        cost_per_person_inr: entry.cost_per_person_inr,
        protein_g: entry.protein_g,
        time_min: entry.recipe.time_min,
      }));
    }

    // The safe pool per slot: everything the engine would allow here. A named
    // dish is honoured from this, not from the top-12 shortlist — the shortlist
    // is a ranking for *choosing*, not a whitelist of what exists.
    const pool: Record<string, ShortlistEntry[]> = {};
    for (const slot of plan.input.slots) {
      pool[slot] = filterRecipesForSlot(RECIPES, plan.input as PlannerInput, slot, false).map((recipe) => ({
        recipe_id: recipe.id,
        name: recipe.name,
        cost_per_person_inr: recipeCostPerPersonInr(recipe, (plan.input as PlannerInput).price_overrides),
        protein_g: recipeNutritionPerServing(recipe).protein_g,
        time_min: recipe.time_min,
      }));
    }

    return {
      message,
      plan: {
        id: plan.id,
        input: plan.input as PlannerInput,
        meals: plan.meals.map((m) => ({
          day: m.day,
          slot: m.slot,
          recipe_id: m.recipe_id,
          recipe_name: m.recipe_name,
          cost_inr: m.cost_inr,
        })),
        total_eaten_cost_inr: plan.budget.total_eaten_cost_inr,
        budget_inr: plan.budget.budget_inr,
        fits_budget: plan.budget.fits_budget,
      },
      shortlist,
      pool,
      ingredients: INGREDIENTS.map((i) => ({ id: i.id, name: i.name, hindi_name: i.hindi_name })),
    };
  }

  private pantryFromText(text: string, ctx: AiContext): Record<string, number> {
    const pantry = matchPantryWithQuantities(text, ctx.ingredients);
    if (Object.keys(pantry).length === 0) {
      throw new BadRequestException(
        'None of those sounded like ingredients the planner knows. Try “paneer, rice, dal” or “potato and peas”.',
      );
    }
    return pantry;
  }

  /**
   * Validate → apply → report. Nothing here trusts the provider: a swap must be
   * on the shortlist, a rebuild must stay inside the engine's input bounds.
   */
  private async applyProposal(
    plan: StoredPlan,
    intent: AiIntent,
    user: AuthUser,
    feature: AiFeature,
  ): Promise<{ plan: StoredPlan; applied: string[]; rejected: string[] }> {
    const rejected: string[] = [];

    if (intent.kind === 'none') {
      return { plan, applied: [], rejected: [intent.reason] };
    }

    if (intent.kind !== 'swap_meal' && intent.kind !== 'rebuild') {
      // A provider (model or otherwise) returned something we never defined.
      return { plan, applied: [], rejected: ['That request did not map to a change I can make.'] };
    }

    if (intent.kind === 'swap_meal') {
      const { day, slot, recipe_id } = intent;
      // Legal = passes the engine's own filter for this slot. `buildShortlists`
      // is the model's menu; the filter is the safety boundary, and an explicit
      // request for a dish that is safe must not be refused just because it
      // ranked 20th.
      const pool = filterRecipesForSlot(RECIPES, plan.input as PlannerInput, slot, false).map((r) => r.id);
      const onShortlist = pool.includes(recipe_id);

      if (!SLOTS.includes(slot) || !plan.input.slots.includes(slot)) {
        rejected.push(`There is no ${slot} in this plan.`);
        return { plan, applied: [], rejected };
      }
      if (day < 1 || day > plan.input.duration_days) {
        rejected.push(`This plan has ${plan.input.duration_days} days.`);
        return { plan, applied: [], rejected };
      }
      if (!RECIPE_MAP[recipe_id] || !onShortlist) {
        // The guardrail that matters: an invented or diet-unsafe dish never lands.
        rejected.push(
          `${RECIPE_MAP[recipe_id]?.name ?? 'That dish'} is not available for ${slot} with your current diet, appliances and time limits.`,
        );
        return { plan, applied: [], rejected };
      }

      const updated = await this.plans.swap(plan.id, { day, slot, recipe_id }, user.id);
      this.logger.log(`AI swap ${plan.id} day ${day} ${slot} → ${recipe_id} (${feature})`);
      return {
        plan: updated,
        applied: [`Day ${day} ${slot.replace('_', ' ')}: ${RECIPE_MAP[recipe_id].name}`],
        rejected,
      };
    }

    // ---- rebuild -----------------------------------------------------------
    const changes = this.sanitiseChanges(intent.changes, plan, rejected);
    if (Object.keys(changes).length === 0) {
      return { plan, applied: [], rejected };
    }

    const merged: PlannerInput = { ...(plan.input as PlannerInput), ...changes };
    // A chat diet change ("make it non-veg") replaces the whole table's diets.
    if (changes.diet) delete merged.diets;
    const updated = await this.plans.reapply(plan.id, changes, user.id);
    this.logger.log(`AI reapply ${plan.id} changes=${Object.keys(changes).join(',')} (${feature})`);

    return {
      plan: updated,
      applied: describeChanges(changes, merged),
      rejected,
    };
  }

  /** Clamp and drop anything outside the engine's contract. */
  private sanitiseChanges(raw: RebuildChanges, plan: StoredPlan, rejected: string[]): Partial<PlannerInput> {
    const out: Partial<PlannerInput> = {};

    if (raw.budget_inr !== undefined) {
      const budget = Math.round(Number(raw.budget_inr));
      if (budget >= 50 && budget <= 200_000) out.budget_inr = budget;
      else rejected.push('A budget has to be between ₹50 and ₹2,00,000.');
    }
    if (raw.duration_days !== undefined) {
      const days = Math.round(Number(raw.duration_days));
      if (days >= 1 && days <= 30) out.duration_days = days;
      else rejected.push('Plans run from 1 to 30 days.');
    }
    if (raw.adults !== undefined) {
      const adults = Math.round(Number(raw.adults));
      if (adults >= 1 && adults <= 20) out.adults = adults;
      else rejected.push('At least one adult has to eat.');
    }
    if (raw.children !== undefined) {
      const children = Math.round(Number(raw.children));
      if (children >= 0 && children <= 20) out.children = children;
    }
    if (raw.diet && DIETS.includes(raw.diet)) out.diet = raw.diet;
    if (raw.goal && GOALS.includes(raw.goal)) out.goal = raw.goal;
    if (raw.appliances) {
      const appliances = raw.appliances.filter((a): a is Appliance => APPLIANCES.includes(a as Appliance));
      if (appliances.length > 0) out.appliances = appliances;
      else rejected.push('A kitchen needs at least one appliance.');
    }
    if (raw.slots) {
      const slots = raw.slots.filter((s): s is MealSlot => SLOTS.includes(s as MealSlot));
      if (slots.length > 0) out.slots = slots;
      else rejected.push('A plan needs at least one meal slot.');
    }
    if (raw.max_time_weekday_min !== undefined) {
      const minutes = Math.round(Number(raw.max_time_weekday_min));
      if (minutes >= 5 && minutes <= 180) out.max_time_weekday_min = minutes;
    }
    if (raw.pantry && typeof raw.pantry === 'object') {
      const pantry: Record<string, number> = { ...((plan.input as PlannerInput).pantry ?? {}) };
      for (const [id, grams] of Object.entries(raw.pantry)) {
        const value = Math.round(Number(grams));
        if (!Number.isFinite(value) || value <= 0) continue;
        if (!INGREDIENTS.some((i) => i.id === id)) continue; // invented ingredient — drop
        pantry[id] = Math.min(value, 10_000);
      }
      if (Object.keys(pantry).length > 0) out.pantry = pantry;
    }
    return out;
  }

  /**
   * Reply = the provider's sentence (no numbers) + figures the engine computed.
   * This is why the AI can never misquote a price: it never states one.
   */
  private composeReply(
    lead: string,
    outcome: { applied: string[]; rejected: string[] },
    before: StoredPlan,
    after: StoredPlan,
  ): string {
    const parts: string[] = [];
    // Defence in depth: even a provider that skipped its own sanitiser cannot put
    // a rupee figure or a calorie claim into the reply.
    const clean = lead ? sanitiseReply(lead.replace(/\s+/g, ' ').trim()) : '';
    if (clean) parts.push(clean);

    if (outcome.applied.length > 0) {
      const budget = after.budget;
      const verdict = budget.fits_budget
        ? `that fits your ${rupees(budget.budget_inr)} budget`
        : `that is ${rupees(budget.gap_inr)} over your ${rupees(budget.budget_inr)} budget`;
      const delta = Math.round(before.budget.total_eaten_cost_inr - budget.total_eaten_cost_inr);
      const movement =
        delta > 0
          ? ` You save about ${rupees(delta)} on food.`
          : delta < 0
            ? ` Food costs about ${rupees(-delta)} more.`
            : '';

      parts.push(
        `The week now comes to ${rupees(budget.total_eaten_cost_inr)} for ${after.meals.length} meals — ${verdict}.${movement}`,
      );
    }

    if (outcome.rejected.length > 0) {
      // Don't say the same thing twice: a refusal that the lead sentence has
      // already explained ("Chicken is not part of a veg plan…") only needs to
      // reach the action log, not the user's eyeballs.
      const lead_ = clean.toLowerCase();
      const extra = outcome.rejected.filter((r) => r && !lead_.includes(r.toLowerCase().replace(/\.$/, '')));
      if (extra.length > 0) parts.push(extra.join(' '));
    }

    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }
}

/** Human-readable "what changed", written from validated values only. */
function describeChanges(changes: Partial<PlannerInput>, merged: PlannerInput): string[] {
  const applied: string[] = [];
  if (changes.budget_inr !== undefined) applied.push(`Budget → ${rupees(merged.budget_inr)}`);
  if (changes.duration_days !== undefined) applied.push(`${merged.duration_days}-day plan`);
  if (changes.diet) applied.push(`Diet → ${merged.diet}`);
  if (changes.goal) applied.push(`Goal → ${merged.goal.replace(/_/g, ' ')}`);
  if (changes.adults !== undefined || changes.children !== undefined) {
    applied.push(`People → ${merged.adults} adults${merged.children ? `, ${merged.children} children` : ''}`);
  }
  if (changes.appliances) applied.push(`Kitchen → ${merged.appliances.map((a) => a.replace(/_/g, ' ')).join(', ')}`);
  if (changes.slots) applied.push(`Meals → ${merged.slots.map((s) => s.replace(/_/g, ' ')).join(', ')}`);
  if (changes.max_time_weekday_min !== undefined)
    applied.push(`Weekday cooking under ${merged.max_time_weekday_min} min`);
  if (changes.pantry) {
    const names = Object.keys(changes.pantry)
      .map((id) => INGREDIENTS.find((i) => i.id === id)?.name ?? id)
      .slice(0, 4);
    applied.push(`Using stock at home: ${names.join(', ')}`);
  }
  return applied;
}
