import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  buildShortlists,
  filterRecipesForSlot,
  INGREDIENTS,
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
import { matchPantry } from '../pantry/pantry-matcher.js';
import type { StoredPlan } from '../plans/repositories/plans.repository.js';
import { PlansService } from '../plans/plans.service.js';
import type {
  AiContext,
  AiFeature,
  AiIntent,
  AiProvider,
  AiTurnResult,
  RebuildChanges,
  ShortlistEntry,
} from './ai.types.js';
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
  ) {}

  get providerName(): string {
    return this.provider.name;
  }

  private get dailyLimit(): number {
    return this.config.ai?.dailyLimit ?? 40;
  }

  /** POST /ai/chat — "make it cheaper", "no onion", "swap dinner to poha". */
  async chat(user: AuthUser, planId: string, message: string): Promise<AiTurnResult> {
    const trimmed = message.trim();
    if (!trimmed) throw new BadRequestException('Say what you would like changed.');

    const plan = await this.plans.findOne(planId, user.id);
    await this.enforceQuota(user, 'chat_edit');
    await this.repo.logMessage({ planId, role: 'user', text: trimmed });

    const ctx = this.buildContext(plan, trimmed);
    const proposal = await this.provider.propose(ctx);
    const outcome = await this.applyProposal(plan, proposal.intent, user, 'chat_edit');

    const reply = this.composeReply(proposal.reply, outcome, plan, outcome.plan);
    await this.repo.logMessage({
      planId,
      role: 'assistant',
      text: reply,
      actions: { intent: proposal.intent, applied: outcome.applied, rejected: outcome.rejected },
    });

    return {
      reply,
      source: proposal.source,
      provider: this.provider.name,
      applied: outcome.applied,
      rejected: outcome.rejected,
      plan: outcome.plan,
    };
  }

  /**
   * POST /ai/fridge — what's actually in the kitchen right now.
   * Text works with no external service. A photo needs a vision model, and we
   * say so instead of pretending to read it.
   */
  async fridge(
    user: AuthUser,
    planId: string,
    input: { text?: string; image_base64?: string },
  ): Promise<AiTurnResult> {
    const plan = await this.plans.findOne(planId, user.id);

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
    };
  }

  /** GET /ai/usage — how much of the daily allowance is used. */
  async usage(user: AuthUser): Promise<{ used_today: number; limit: number; provider: string }> {
    const used = await this.repo.countUsageToday(user.id);
    return { used_today: used, limit: this.dailyLimit, provider: this.provider.name };
  }

  async history(user: AuthUser, planId: string) {
    await this.plans.findOne(planId, user.id);
    return this.repo.listMessages(planId);
  }

  // ---------------- internals ----------------

  private async enforceQuota(user: AuthUser, feature: AiFeature): Promise<void> {
    const used = await this.repo.countUsageToday(user.id);
    if (used >= this.dailyLimit) {
      throw new HttpException(
        `You have used all ${this.dailyLimit} AI requests for today. Everything else in the app still works — and the plan you have is already engine-checked.`,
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
    const pantry = matchPantry(text, ctx.ingredients);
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
  private sanitiseChanges(
    raw: RebuildChanges,
    plan: StoredPlan,
    rejected: string[],
  ): Partial<PlannerInput> {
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
        delta > 0 ? ` You save about ${rupees(delta)} on food.` : delta < 0 ? ` Food costs about ${rupees(-delta)} more.` : '';

      parts.push(
        `The week now comes to ${rupees(budget.total_eaten_cost_inr)} for ${after.meals.length} meals — ${verdict}.${movement}`,
      );
    }

    if (outcome.rejected.length > 0) {
      // Don't say the same thing twice: a refusal that the lead sentence has
      // already explained ("Chicken is not part of a veg plan…") only needs to
      // reach the action log, not the user's eyeballs.
      const lead_ = clean.toLowerCase();
      const extra = outcome.rejected.filter(
        (r) => r && !lead_.includes(r.toLowerCase().replace(/\.$/, '')),
      );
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
