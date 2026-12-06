import { ALL_APPLIANCES, DEFAULT_CHILD_PORTION, DIET_COMPATIBILITY, SLOT_WEIGHTS } from '../constants/index.js';
import type { PlannerInput } from '../types/index.js';

/** Hard limits on what the engine will plan. Callers (API DTOs, AI edits) validate first; this is the backstop. */
export const PLANNER_LIMITS = {
  maxDays: 366,
  /** A user-entered ₹/kg above this is a typo, not a price. */
  maxPricePerKg: 500_000,
  maxPeople: 100,
} as const;

/** Thrown for input the engine cannot plan (a programming error upstream, not a user mistake). */
export class PlannerInputError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'PlannerInputError';
  }
}

/**
 * Reject input that would make the maths meaningless or unbounded (NaN budgets,
 * zero-day plans, a million diners). Shape-level validation belongs to the
 * caller; this only guards the engine's own invariants.
 */
export function assertPlannableInput(input: PlannerInput): void {
  const fail = (msg: string): never => {
    throw new PlannerInputError(msg);
  };
  if (!Number.isFinite(input.budget_inr) || input.budget_inr < 0) fail('budget_inr must be a non-negative number');
  if (!Number.isInteger(input.duration_days) || input.duration_days < 1 || input.duration_days > PLANNER_LIMITS.maxDays) {
    fail(`duration_days must be an integer from 1 to ${PLANNER_LIMITS.maxDays}`);
  }
  for (const key of ['adults', 'children'] as const) {
    const n = input[key];
    if (!Number.isInteger(n) || n < 0 || n > PLANNER_LIMITS.maxPeople) fail(`${key} must be an integer from 0 to ${PLANNER_LIMITS.maxPeople}`);
  }
  if (!Array.isArray(input.slots) || input.slots.length === 0) fail('slots must list at least one meal slot');
  if (input.slots.some((s) => !(s in SLOT_WEIGHTS))) fail('slots contains an unknown meal slot');
  if (!Array.isArray(input.appliances) || input.appliances.some((a) => !ALL_APPLIANCES.includes(a))) {
    fail('appliances contains an unknown appliance');
  }
  if (!(input.diet in DIET_COMPATIBILITY)) fail('diet is not a known diet');
  if (input.diets !== undefined) {
    if (!Array.isArray(input.diets) || input.diets.length === 0) fail('diets must list at least one diet');
    if (input.diets.some((d) => !(d in DIET_COMPATIBILITY))) fail('diets contains an unknown diet');
  }
  if (input.price_overrides !== undefined) {
    const p = input.price_overrides;
    if (!p || typeof p !== 'object' || Array.isArray(p)) fail('price_overrides must map ingredient ids to ₹ per kg');
    for (const v of Object.values(p)) {
      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > PLANNER_LIMITS.maxPricePerKg) {
        fail(`price_overrides values must be ₹ per kg between 1 and ${PLANNER_LIMITS.maxPricePerKg}`);
      }
    }
  }
}

function defaultWeekendDays(durationDays: number): number[] {
  if (durationDays < 3) return [];
  return [durationDays - 1, durationDays]; // 1-based day numbers
}

/** Step 1 of the spec: fill optional answers with their documented defaults. */
export function withDefaults(input: PlannerInput): PlannerInput {
  return {
    ...input,
    goal: input.goal ?? 'balanced',
    child_portion_factor: input.child_portion_factor ?? DEFAULT_CHILD_PORTION,
    max_repeats_per_recipe: input.max_repeats_per_recipe ?? 2,
    city: input.city ?? 'Ranchi',
    weekend_days: input.weekend_days ?? defaultWeekendDays(input.duration_days),
  };
}

export function isWeekend(input: PlannerInput, day: number): boolean {
  return (input.weekend_days ?? []).includes(day);
}
