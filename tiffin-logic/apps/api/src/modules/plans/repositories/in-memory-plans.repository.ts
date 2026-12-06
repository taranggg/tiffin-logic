import { Injectable } from '@nestjs/common';
import type { PlansRepository, StoredPlan } from './plans.repository.js';

/**
 * Default store: process memory. Used for local dev, tests and offline demos
 * (no Supabase credentials needed). Plans disappear on restart.
 */
@Injectable()
export class InMemoryPlansRepository implements PlansRepository {
  private plans = new Map<string, StoredPlan>();

  async save(plan: StoredPlan): Promise<StoredPlan> {
    this.plans.set(plan.id, plan);
    return plan;
  }

  async findById(id: string): Promise<StoredPlan | null> {
    return this.plans.get(id) ?? null;
  }

  async findAll(userId?: string | null, householdIds: string[] = []): Promise<StoredPlan[]> {
    const all = [...this.plans.values()];
    if (userId === undefined) return all;
    const households = new Set(householdIds);
    return all.filter(
      (p) =>
        (p.user_id ?? null) === (userId ?? null) ||
        (p.household_id ? households.has(p.household_id) : false),
    );
  }

  async claim(id: string, userId: string): Promise<boolean> {
    const plan = this.plans.get(id);
    if (!plan || plan.user_id) return false;
    this.plans.set(id, { ...plan, user_id: userId });
    return true;
  }

  async delete(id: string): Promise<boolean> {
    return this.plans.delete(id);
  }
}
