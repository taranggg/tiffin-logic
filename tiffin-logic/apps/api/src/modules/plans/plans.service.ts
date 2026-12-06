import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  buildPlan,
  RECIPE_MAP,
  swapMeal,
  type MealSlot,
  type PlannerInput,
} from '@tiffin-logic/planner-engine';
import { PLANS_REPOSITORY, type PlansRepository, type StoredPlan } from './plans.repository.js';
import { HouseholdsService } from '../households/households.service.js';
import type { ClaimPlansDto } from './dto/claim-plans.dto.js';
import type { CreatePlanDto } from './dto/create-plan.dto.js';
import type { SwapMealDto } from './dto/swap-meal.dto.js';

/** Emergency-brake content check: the engine validates, this catches regressions in prod. */
function assertPlanSane(plan: StoredPlan, context: string): void {
  const logger = new Logger('PlansService');
  if (plan.meals.length === 0) {
    logger.error(`${context}: engine produced an empty plan`);
  }
  if (!plan.validation.all_meals_within_diet) {
    logger.error(`${context}: diet violation in plan ${plan.id}`);
  }
  if (!plan.budget || typeof plan.budget.total_eaten_cost_inr !== 'number') {
    logger.error(`${context}: plan ${plan.id} is missing budget feedback`);
  }
}

@Injectable()
export class PlansService {
  constructor(
    @Inject(PLANS_REPOSITORY) private readonly repo: PlansRepository,
    private readonly households: HouseholdsService,
  ) {}

  /** POST /plans — build a plan with the planner engine (spec step 1–8). */
  async create(dto: CreatePlanDto, userId?: string | null): Promise<StoredPlan> {
    const { household_id: householdId, ...plannerFields } = dto as unknown as PlannerInput & {
      household_id?: string;
    };

    if (householdId) {
      if (!userId) throw new ForbiddenException('Sign in to share a plan with your household.');
      await this.households.assertMember(householdId, userId);
    }

    const result = buildPlan(plannerFields as PlannerInput);
    const stored: StoredPlan = {
      ...result,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      user_id: userId ?? null,
      household_id: householdId ?? null,
    };
    assertPlanSane(stored, 'create');
    return this.repo.save(stored);
  }

  /**
   * Rebuild a saved plan with changed inputs, in place. Used by AI edits
   * ("make it cheaper", "only a stove now", "I have paneer at home"): the AI only
   * decides *what* to change — every rupee and gram below is recomputed by the
   * engine from the merged input, never trusted from AI text.
   */
  async reapply(
    id: string,
    changes: Partial<PlannerInput>,
    userId: string | null = null,
  ): Promise<StoredPlan> {
    const plan = await this.findOne(id, userId);
    const next: PlannerInput = { ...plan.input, ...changes };
    const result = buildPlan(next);
    const stored: StoredPlan = {
      ...result,
      id: plan.id,
      created_at: plan.created_at,
      user_id: plan.user_id ?? null,
      household_id: plan.household_id ?? null,
    };
    assertPlanSane(stored, 'reapply');
    return this.repo.save(stored);
  }

  /**
   * Ownership rule, applied to every read/write of a single plan:
   *  - guest plans (user_id null) are reachable by id, so a shared link works
   *    in guest mode; they are never listed for anyone.
   *  - owned plans are visible only to their owner.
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

  /**
   * GET /plans — history: your own plans plus anything shared with your
   * household. Guests have no list.
   */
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
  async claim(
    dto: ClaimPlansDto,
    userId: string,
  ): Promise<{ claimed: string[]; already_yours: string[]; skipped: Array<{ id: string; reason: string }> }> {
    const ids = [...new Set(dto.plan_ids)].slice(0, 20);
    const claimed: string[] = [];
    const alreadyYours: string[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];

    for (const id of ids) {
      const plan = await this.repo.findById(id);
      if (!plan) {
        skipped.push({ id, reason: 'no such plan' });
        continue;
      }
      if (plan.user_id === userId) {
        alreadyYours.push(id);
        continue;
      }
      if (plan.user_id) {
        // Someone else owns it. Never reassign a plan between accounts.
        skipped.push({ id, reason: 'belongs to another account' });
        continue;
      }
      if (await this.repo.claim(id, userId)) claimed.push(id);
      else skipped.push({ id, reason: 'could not be claimed' });
    }

    return { claimed, already_yours: alreadyYours, skipped };
  }

  /**
   * POST /plans/:id/swap — replace one meal; the engine recalculates cost and
   * nutrition. Returns the updated plan with budget.fits_budget so the app can
   * ask the user to accept going over (spec: Swaps and chat edits).
   */
  async swap(id: string, dto: SwapMealDto, userId: string | null = null): Promise<StoredPlan> {
    const plan = await this.findOne(id, userId);
    if (!RECIPE_MAP[dto.recipe_id]) {
      throw new BadRequestException(`Unknown recipe: ${dto.recipe_id}`);
    }
    const exists = plan.meals.some((m) => m.day === dto.day && m.slot === dto.slot);
    if (!exists) {
      throw new BadRequestException(`No ${dto.slot} meal on day ${dto.day} in this plan`);
    }
    const updated = swapMeal(plan, dto.day, dto.slot as MealSlot, dto.recipe_id);
    assertPlanSane({ ...updated, id: plan.id, created_at: plan.created_at }, 'swap');
    return this.repo.save({
      ...updated,
      id: plan.id,
      created_at: plan.created_at,
      user_id: plan.user_id ?? null,
      household_id: plan.household_id ?? null,
    });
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
