import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import {
  buildPlan,
  PlannerInputError,
  RECIPE_MAP,
  dietLabel,
  recipeAllowedForPlan,
  swapMeal,
  type PlannerInput,
  type PlanResult,
} from '@tiffin-logic/planner-engine';
import { BillingService, PlusRequiredException } from '../billing/index.js';
import { HouseholdsService } from '../households/households.service.js';
import type { ClaimPlansDto } from './dto/claim-plans.dto.js';
import type { CreatePlanDto } from './dto/create-plan.dto.js';
import type { SwapMealDto } from './dto/swap-meal.dto.js';
import { PLANS_REPOSITORY, type PlansRepository, type StoredPlan } from './repositories/plans.repository.js';

export interface ClaimResult {
  claimed: string[];
  already_yours: string[];
  skipped: Array<{ id: string; reason: string }>;
}

const MAX_CLAIM = 20;

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(
    @Inject(PLANS_REPOSITORY) private readonly repo: PlansRepository,
    private readonly households: HouseholdsService,
    /** Plus limits. Always provided by PlansModule; optional so unit tests can build a bare service. */
    @Optional() private readonly billing?: BillingService,
  ) {}

  /** Free accounts (and guests) plan up to 7 days; longer plans are Plus. */
  async assertPlanLength(days: number, userId: string | null | undefined): Promise<void> {
    if (!this.billing) return;
    const ent = await this.billing.entitlements(userId);
    if (days > ent.limits.max_days) {
      throw new PlusRequiredException(
        'long_plans',
        `Plans longer than ${ent.limits.max_days} days are part of Tiffin Logic Plus.`,
      );
    }
  }

  /** Free accounts keep a few saved weeks; Plus keeps every one. */
  private async assertRoomForPlan(userId: string): Promise<void> {
    if (!this.billing) return;
    const ent = await this.billing.entitlements(userId);
    const cap = ent.limits.saved_plans;
    if (cap === null) return;
    const own = (await this.repo.findAll(userId, [])).filter((p) => p.user_id === userId);
    if (own.length >= cap) {
      throw new PlusRequiredException(
        'unlimited_history',
        `The free plan keeps ${cap} saved weeks. Remove an old week in Profile, or get Plus to keep them all.`,
      );
    }
  }

  /** Emergency-brake content check: the engine validates, this catches regressions in prod. */
  private assertPlanSane(plan: StoredPlan, context: string): void {
    if (plan.meals.length === 0) this.logger.error(`${context}: engine produced an empty plan ${plan.id}`);
    if (!plan.validation.all_meals_within_diet) this.logger.error(`${context}: diet violation in plan ${plan.id}`);
    if (!plan.budget || typeof plan.budget.total_eaten_cost_inr !== 'number') {
      this.logger.error(`${context}: plan ${plan.id} is missing budget feedback`);
    }
  }

  /** The engine's own invariants become a 400, never a 500. */
  private runEngine(input: PlannerInput): PlanResult {
    try {
      return buildPlan(input);
    } catch (error) {
      if (error instanceof PlannerInputError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  /** POST /plans — build a plan with the planner engine (spec step 1–8). */
  async create(dto: CreatePlanDto, userId?: string | null): Promise<StoredPlan> {
    const { household_id: householdId, ...plannerFields } = dto;

    if (householdId) {
      if (!userId) throw new ForbiddenException('Sign in to share a plan with your household.');
      await this.households.assertMember(householdId, userId);
    }

    await this.assertPlanLength(Number(plannerFields.duration_days ?? 7), userId);
    if (userId) await this.assertRoomForPlan(userId);

    const result = this.runEngine(plannerFields as PlannerInput);
    const stored: StoredPlan = {
      ...result,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      user_id: userId ?? null,
      household_id: householdId ?? null,
    };
    this.assertPlanSane(stored, 'create');
    return this.repo.save(stored);
  }

  /**
   * Rebuild a saved plan with changed inputs, in place. Used by AI edits
   * ("make it cheaper", "only a stove now", "I have paneer at home"): the AI only
   * decides *what* to change — every rupee and gram below is recomputed by the
   * engine from the merged input, never trusted from AI text.
   */
  async reapply(id: string, changes: Partial<PlannerInput>, userId: string | null = null): Promise<StoredPlan> {
    const plan = await this.findOne(id, userId);
    if (changes.duration_days !== undefined) await this.assertPlanLength(changes.duration_days, userId);
    const result = this.runEngine({ ...plan.input, ...changes });
    const stored: StoredPlan = {
      ...result,
      id: plan.id,
      created_at: plan.created_at,
      user_id: plan.user_id ?? null,
      household_id: plan.household_id ?? null,
    };
    this.assertPlanSane(stored, 'reapply');
    return this.repo.save(stored);
  }

  /**
   * Ownership rule, applied to every read/write of a single plan:
   *  - guest plans (no owner, no household) are reachable by id, so a shared
   *    link works in guest mode; they are never listed for anyone.
   *  - owned plans are visible only to their owner and their household.
   * A non-owner gets 404 rather than 403 — we don't confirm that an id exists.
   */
  private async assertCanAccess(plan: StoredPlan, userId: string | null): Promise<void> {
    if (!plan.user_id && !plan.household_id) return; // guest plan: reachable by id
    if (plan.user_id && plan.user_id === userId) return; // owner
    if (plan.household_id && userId) {
      const households = await this.households.householdIdsFor(userId);
      if (households.includes(plan.household_id)) return; // household member
    }
    throw new NotFoundException(`Plan not found: ${plan.id}`);
  }

  async findOne(id: string, userId: string | null = null): Promise<StoredPlan> {
    const plan = await this.repo.findById(id);
    if (!plan) throw new NotFoundException(`Plan not found: ${id}`);
    await this.assertCanAccess(plan, userId);
    return plan;
  }

  /** GET /plans — history: your own plans plus anything shared with your household. */
  async findAll(userId: string): Promise<StoredPlan[]> {
    if (!userId) throw new ForbiddenException('Sign in to see your saved plans.');
    const householdIds = await this.households.householdIdsFor(userId);
    return this.repo.findAll(userId, householdIds);
  }

  /**
   * POST /plans/claim — "I built this before signing in, keep it."
   *
   * Guest mode is a spec requirement, but a guest week that evaporates at the
   * sign-up screen is a bad product: the plan is the thing they just made. The
   * app hands over the ids it kept locally; we attach the unowned ones and
   * report honestly about the rest (already theirs, or someone else's).
   */
  async claim(dto: ClaimPlansDto, userId: string): Promise<ClaimResult> {
    const ids = [...new Set(dto.plan_ids)].slice(0, MAX_CLAIM);
    const result: ClaimResult = { claimed: [], already_yours: [], skipped: [] };

    for (const id of ids) {
      const plan = await this.repo.findById(id);
      if (!plan) {
        result.skipped.push({ id, reason: 'no such plan' });
      } else if (plan.user_id === userId) {
        result.already_yours.push(id);
      } else if (plan.user_id) {
        // Someone else owns it. Never reassign a plan between accounts.
        result.skipped.push({ id, reason: 'belongs to another account' });
      } else if (await this.repo.claim(id, userId)) {
        result.claimed.push(id);
      } else {
        result.skipped.push({ id, reason: 'could not be claimed' });
      }
    }
    return result;
  }

  /**
   * POST /plans/:id/swap — replace one meal; the engine recalculates cost and
   * nutrition. Returns the updated plan with budget.fits_budget so the app can
   * ask the user to accept going over (spec: Swaps and chat edits).
   *
   * The replacement must be safe for this plan: a dish that breaks the diet
   * (by label or by ingredient) or needs an appliance the kitchen lacks is
   * refused here, not merely flagged by validation after it has been saved.
   */
  async swap(id: string, dto: SwapMealDto, userId: string | null = null): Promise<StoredPlan> {
    const plan = await this.findOne(id, userId);
    const recipe = RECIPE_MAP[dto.recipe_id];
    if (!recipe || recipe.status !== 'approved') {
      throw new BadRequestException(`Unknown recipe: ${dto.recipe_id}`);
    }
    if (!recipeAllowedForPlan(recipe, plan.input)) {
      throw new BadRequestException(
        `${recipe.name} cannot go into this plan: it does not fit the ${dietLabel(plan.input)} diet or needs an appliance this kitchen does not have.`,
      );
    }
    const exists = plan.meals.some((m) => m.day === dto.day && m.slot === dto.slot);
    if (!exists) {
      throw new BadRequestException(`No ${dto.slot} meal on day ${dto.day} in this plan`);
    }
    const updated: StoredPlan = {
      ...swapMeal(plan, dto.day, dto.slot, dto.recipe_id),
      id: plan.id,
      created_at: plan.created_at,
      user_id: plan.user_id ?? null,
      household_id: plan.household_id ?? null,
    };
    this.assertPlanSane(updated, 'swap');
    return this.repo.save(updated);
  }

  async remove(id: string, userId: string | null = null): Promise<void> {
    const plan = await this.findOne(id, userId);
    // Guests may delete a plan they just created (they hold the id); owners may
    // delete their own. A shared plan belongs to the family, but deleting it is
    // the creator's call — a member can swap meals, not erase the week.
    if (plan.user_id && plan.user_id !== userId) {
      throw new ForbiddenException('Only the person who created this plan can delete it');
    }
    const deleted = await this.repo.delete(id);
    if (!deleted) throw new NotFoundException(`Plan not found: ${id}`);
  }
}
