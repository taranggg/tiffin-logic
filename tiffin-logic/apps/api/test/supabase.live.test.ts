import { describe, expect, it } from 'vitest';
import { buildPlan } from '@tiffin-logic/planner-engine';
import { SupabasePlansRepository } from '../src/plans/supabase-plans.repository.js';

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const enabled = Boolean(url && key);

/**
 * Live integration test — runs ONLY when a real Supabase project is configured.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm test --workspace=@tiffin-logic/api
 *
 * Requires database/schema.sql + database/seed.sql to have been applied.
 * Skipped (not failed) without credentials so `npm test` stays green offline.
 */
describe.skipIf(!enabled)('Supabase live round-trip', () => {
  const repo = new SupabasePlansRepository({ url: url!, key: key! });

  it('saves a plan, reads it back with identical numbers, then deletes it', async () => {
    const result = buildPlan({
      budget_inr: 1000,
      duration_days: 3,
      slots: ['breakfast', 'dinner'],
      adults: 1,
      children: 0,
      appliances: ['stove'],
      diet: 'veg',
      goal: 'balanced',
    } as never);

    const id = crypto.randomUUID();
    const plan = { ...result, id, created_at: new Date().toISOString(), user_id: null };

    await repo.save(plan);
    const read = await repo.findById(id);

    expect(read).not.toBeNull();
    expect(read!.budget.total_eaten_cost_inr).toBe(plan.budget.total_eaten_cost_inr);
    expect(read!.budget.shopping_bill_inr).toBe(plan.budget.shopping_bill_inr);
    expect(read!.meals.map((m) => `${m.day}:${m.slot}:${m.recipe_id}`)).toEqual(
      plan.meals.map((m) => `${m.day}:${m.slot}:${m.recipe_id}`),
    );
    expect(read!.grocery_list.length).toBe(plan.grocery_list.length);

    expect(await repo.delete(id)).toBe(true);
    expect(await repo.findById(id)).toBeNull();
  }, 30_000);
});
