import type { PlanResult } from '@tiffin-logic/planner-engine';

/** A plan as the API stores and returns it. */
export interface StoredPlan extends PlanResult {
  id: string;
  created_at: string;
  /** Null for guest plans. */
  user_id?: string | null;
  /** When set, every member of the household can open, swap and re-plan it. */
  household_id?: string | null;
}

/**
 * Storage contract. The API only talks to this interface, so swapping
 * in-memory storage for Postgres changes nothing above it.
 */
export interface PlansRepository {
  save(plan: StoredPlan): Promise<StoredPlan>;
  findById(id: string): Promise<StoredPlan | null>;
  /**
   * Plans visible to a user: their own plus any belonging to a household they
   * are a member of. Passing userId `undefined` means "everything" (used by the
   * in-memory store for admin/debug paths only).
   */
  findAll(userId?: string | null, householdIds?: string[]): Promise<StoredPlan[]>;
  delete(id: string): Promise<boolean>;
  /**
   * Attach an unowned (guest) plan to an account. Returns false when the plan
   * does not exist or already has an owner — claiming is never allowed to steal
   * a plan from someone else.
   */
  claim(id: string, userId: string): Promise<boolean>;
}

export const PLANS_REPOSITORY = Symbol('PLANS_REPOSITORY');
