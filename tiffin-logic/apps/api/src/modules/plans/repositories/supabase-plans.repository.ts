import { Logger } from '@nestjs/common';
import {
  isUuid,
  SupabaseRestClient,
  type FetchLike,
  type SupabaseConfig,
} from '../../../common/supabase/index.js';
import type { PlansRepository, StoredPlan } from './plans.repository.js';

type PlanRow = {
  id: string;
  created_at: string;
  user_id: string | null;
  /** Absent on rows written before the households migration. */
  household_id?: string | null;
  snapshot: StoredPlan | null;
};

const PLAN_COLUMNS = 'id,created_at,user_id,household_id,snapshot';

/**
 * Postgres (Supabase/PostgREST) persistence.
 *
 * Design note: `plans.snapshot` holds the engine's full PlanResult verbatim.
 * That is the authoritative read path — a plan always comes back with exactly
 * the numbers the engine calculated, so nothing can drift between write and
 * read, and no second implementation of the maths can disagree. Ownership
 * columns (`user_id`, `household_id`) are read from the row, never from the
 * snapshot, because claiming or leaving a household changes them in place.
 *
 * `plan_meals` and `grocery_items` are written alongside as *queryable
 * projections* (for analytics, "what did I cook" history, shopping-bill views).
 * They are best-effort: if the reference data (recipes/ingredients) has not
 * been seeded yet, the foreign keys reject them and we log a warning instead of
 * failing the user's plan.
 */
export class SupabasePlansRepository implements PlansRepository {
  private readonly logger = new Logger(SupabasePlansRepository.name);
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db = clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  private toPlan(row: PlanRow): StoredPlan {
    return {
      ...(row.snapshot as StoredPlan),
      id: row.id,
      created_at: row.created_at,
      user_id: row.user_id,
      household_id: row.household_id !== undefined ? row.household_id : (row.snapshot?.household_id ?? null),
    };
  }

  async save(plan: StoredPlan): Promise<StoredPlan> {
    // 1) Authoritative row: the engine's output, verbatim.
    await this.db.rest('plans?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([
        {
          id: plan.id,
          user_id: plan.user_id ?? null,
          household_id: plan.household_id ?? null,
          inputs: plan.input,
          total_cost: Math.round(plan.budget.total_eaten_cost_inr),
          snapshot: plan,
          status: 'active',
          created_at: plan.created_at,
        },
      ]),
    });

    // 2) Queryable projections (best-effort — see class docs).
    await this.writeProjections(plan);
    return plan;
  }

  /**
   * Claim a guest plan. The `user_id=is.null` filter is the guard: if somebody
   * else already owns the row, the PATCH matches nothing and we report false
   * instead of quietly reassigning another household's plan.
   */
  async claim(id: string, userId: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const rows = await this.db.rest<Array<{ id: string }>>(`plans?id=eq.${id}&user_id=is.null&select=id`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ user_id: userId }),
    });
    return Array.isArray(rows) && rows.length > 0;
  }

  private async writeProjections(plan: StoredPlan): Promise<void> {
    try {
      await this.db.rest(`plan_meals?plan_id=eq.${plan.id}`, { method: 'DELETE' });
      await this.db.rest('plan_meals', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(
          plan.meals.map((m) => ({
            plan_id: plan.id,
            day: m.day,
            slot: m.slot,
            recipe_id: m.recipe_id,
            servings: m.servings,
            cost_inr: m.cost_inr,
          })),
        ),
      });
      await this.db.rest(`grocery_items?plan_id=eq.${plan.id}`, { method: 'DELETE' });
      await this.db.rest('grocery_items', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(
          plan.grocery_list.map((g) => ({
            plan_id: plan.id,
            ingredient_id: g.ingredient_id,
            qty_g: g.qty_to_buy_g,
            pack_qty: g.packs,
            cost: g.cost_inr,
          })),
        ),
      });
    } catch (err) {
      this.logger.warn(
        `Saved plan ${plan.id} without meal/grocery projection rows ` +
          `(is database/seed.sql loaded?): ${(err as Error).message}`,
      );
    }
  }

  async findById(id: string): Promise<StoredPlan | null> {
    if (!isUuid(id)) return null;
    const rows = await this.db.rest<PlanRow[]>(`plans?id=eq.${encodeURIComponent(id)}&select=${PLAN_COLUMNS}&limit=1`);
    const row = rows?.[0];
    if (!row) return null;
    if (!row.snapshot) {
      this.logger.warn(`Plan ${id} has no snapshot — cannot reconstruct engine output.`);
      return null;
    }
    return this.toPlan(row);
  }

  async findAll(userId?: string | null, householdIds: string[] = []): Promise<StoredPlan[]> {
    // Ids come from our own tables, but they are spliced into a filter string,
    // so only well-formed UUIDs are allowed through.
    const safeHouseholds = householdIds.filter(isUuid);
    const householdFilter = safeHouseholds.length > 0 ? `,household_id.in.(${safeHouseholds.join(',')})` : '';
    const filter =
      userId === undefined
        ? ''
        : userId === null
          ? `&or=(user_id.is.null${householdFilter})`
          : `&or=(user_id.eq.${encodeURIComponent(userId)}${householdFilter})`;
    const rows = await this.db.rest<PlanRow[]>(`plans?select=${PLAN_COLUMNS}&order=created_at.desc&limit=200${filter}`);
    return (rows ?? []).filter((r) => r.snapshot).map((r) => this.toPlan(r));
  }

  async delete(id: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    return (await this.db.deleteReturningCount(`plans?id=eq.${encodeURIComponent(id)}`)) > 0;
  }
}
