import { Logger } from '@nestjs/common';
import type { PlansRepository, StoredPlan } from './plans.repository.js';

export interface SupabaseConfig {
  url: string;
  /** Service-role key — server-side only, never sent to the app. */
  key: string;
}

type FetchLike = typeof fetch;

/**
 * Postgres (Supabase/PostgREST) persistence.
 *
 * Design note: `plans.snapshot` holds the engine's full PlanResult verbatim.
 * That is the authoritative read path — a plan always comes back with exactly
 * the numbers the engine calculated, so nothing can drift between write and
 * read, and no second implementation of the maths can disagree.
 *
 * `plan_meals` and `grocery_items` are written alongside as *queryable
 * projections* (for analytics, "what did I cook" history, shopping-bill views).
 * They are best-effort: if the reference data (recipes/ingredients) has not
 * been seeded yet, the foreign keys reject them and we log a warning instead of
 * failing the user's plan.
 */
export class SupabasePlansRepository implements PlansRepository {
  private readonly logger = new Logger(SupabasePlansRepository.name);

  constructor(
    private readonly config: SupabaseConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.config.key,
      Authorization: `Bearer ${this.config.key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private rest(path: string): string {
    return `${this.config.url.replace(/\/$/, '')}/rest/v1/${path}`;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(this.rest(path), {
      ...init,
      headers: this.headers((init.headers as Record<string, string>) ?? {}),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase ${init.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 300)}`);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  async save(plan: StoredPlan): Promise<StoredPlan> {
    // 1) Authoritative row: the engine's output, verbatim.
    await this.request('plans?on_conflict=id', {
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
    if (!SupabasePlansRepository.isUuid(id)) return false;
    const rows = await this.request<Array<{ id: string }>>(
      `plans?id=eq.${id}&user_id=is.null&select=id`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ user_id: userId }),
      },
    );
    return rows.length > 0;
  }

  private async writeProjections(plan: StoredPlan): Promise<void> {
    try {
      await this.request(`plan_meals?plan_id=eq.${plan.id}`, { method: 'DELETE' });
      await this.request('plan_meals', {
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
      await this.request(`grocery_items?plan_id=eq.${plan.id}`, { method: 'DELETE' });
      await this.request('grocery_items', {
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

  /**
   * A stale link or a typo ("/plans/abc") must be a 404, not a 500.
   * Postgres rejects a non-UUID with 22P02, so we short-circuit first.
   */
  private static isUuid(id: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  }

  async findById(id: string): Promise<StoredPlan | null> {
    if (!SupabasePlansRepository.isUuid(id)) return null;
    const rows = await this.request<Array<{ id: string; created_at: string; user_id: string | null; snapshot: StoredPlan | null }>>(
      `plans?id=eq.${encodeURIComponent(id)}&select=id,created_at,user_id,snapshot&limit=1`,
    );
    const row = rows?.[0];
    if (!row) return null;
    if (!row.snapshot) {
      this.logger.warn(`Plan ${id} has no snapshot — cannot reconstruct engine output.`);
      return null;
    }
    return { ...row.snapshot, id: row.id, created_at: row.created_at, user_id: row.user_id };
  }

  async findAll(userId?: string | null, householdIds: string[] = []): Promise<StoredPlan[]> {
    const householdFilter =
      householdIds.length > 0 ? `,household_id.in.(${householdIds.map((h) => `"${h}"`).join(',')})` : '';
    const filter =
      userId === undefined
        ? ''
        : userId === null
          ? `&or=(user_id.is.null${householdFilter})`
          : `&or=(user_id.eq.${encodeURIComponent(userId)}${householdFilter})`;
    const rows = await this.request<Array<{ id: string; created_at: string; user_id: string | null; snapshot: StoredPlan | null }>>(
      `plans?select=id,created_at,user_id,snapshot&order=created_at.desc${filter}`,
    );
    return (rows ?? [])
      .filter((r) => r.snapshot)
      .map((r) => ({ ...(r.snapshot as StoredPlan), id: r.id, created_at: r.created_at, user_id: r.user_id }));
  }

  async delete(id: string): Promise<boolean> {
    if (!SupabasePlansRepository.isUuid(id)) return false;
    const res = await this.fetchImpl(this.rest(`plans?id=eq.${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: this.headers({ Prefer: 'return=representation' }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase DELETE plans failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text).length > 0 : false;
  }
}
