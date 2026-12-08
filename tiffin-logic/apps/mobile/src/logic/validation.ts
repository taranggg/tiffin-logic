/**
 * Every rule the app checks before it talks to the server.
 *
 * The server validates again (class-validator DTOs), so these rules exist for
 * one reason: to tell people what is wrong, next to the thing that is wrong,
 * before they wait on a network round trip. Limits mirror the API's DTOs.
 *
 * Pure TypeScript, no React Native: unit-tested in tests/validation.test.ts.
 */
import type { Diet, Goal, Slot } from '../api';

export const LIMITS = {
  budgetMin: 100,
  budgetMax: 50_000,
  daysMin: 1,
  daysMax: 31,
  adultsMin: 1,
  adultsMax: 12,
  childrenMin: 0,
  childrenMax: 8,
  passwordMin: 8,
  /** Seconds before another sign-in code may be requested. */
  otpResendSeconds: 30,
  /** Digits in the emailed code. Mirrors Supabase: Authentication > Providers > Email > OTP length. */
  otpLength: 8,
  chatMax: 300,
  pantryMinG: 50,
  pantryMaxG: 20_000,
  /** Below this per-meal, per-person figure the engine repeats simple dishes. */
  tightPerMeal: 12,
} as const;

/** "₹1,000" / "1000" / " 1 000 " → 1000. Anything without digits → 0. */
export function parseRupees(text: string): number {
  const digits = (text ?? '').replace(/[^\d]/g, '');
  if (!digits) return 0;
  // Cap the length so a pasted phone number can't overflow the field.
  return Number(digits.slice(0, 7));
}

export interface PlannerDraft {
  budget: string;
  days: number;
  slots: Slot[];
  adults: number;
  children: number;
  appliances: string[];
  /** Every diet eaten at this table (pick one or more). */
  diets: Diet[];
  goal: Goal;
}

export type PlannerField = 'budget' | 'days' | 'slots' | 'people' | 'appliances' | 'diets';
export type FieldErrors = Partial<Record<PlannerField, string>>;

export function validateBudget(text: string): string | undefined {
  const value = parseRupees(text);
  if (!text.trim() || value === 0) return 'Enter how much you want to spend.';
  if (value < LIMITS.budgetMin) return `The smallest plan we can make is ₹${LIMITS.budgetMin}.`;
  if (value > LIMITS.budgetMax) return `Please keep it under ₹${LIMITS.budgetMax.toLocaleString('en-IN')}.`;
  return undefined;
}

export function validatePlanner(draft: PlannerDraft): FieldErrors {
  const errors: FieldErrors = {};
  const budget = validateBudget(draft.budget);
  if (budget) errors.budget = budget;
  if (!Number.isInteger(draft.days) || draft.days < LIMITS.daysMin || draft.days > LIMITS.daysMax) {
    errors.days = `Pick between ${LIMITS.daysMin} and ${LIMITS.daysMax} days.`;
  }
  if (draft.slots.length === 0) errors.slots = 'Pick at least one meal.';
  if (draft.adults < LIMITS.adultsMin) errors.people = 'At least one adult eats these meals.';
  else if (draft.adults > LIMITS.adultsMax || draft.children > LIMITS.childrenMax || draft.children < 0) {
    errors.people = `We plan for up to ${LIMITS.adultsMax} adults and ${LIMITS.childrenMax} children.`;
  }
  if (draft.appliances.length === 0) errors.appliances = 'Pick at least one thing you cook with.';
  if (draft.diets.length === 0) errors.diets = 'Pick at least one way you eat.';
  return errors;
}

/**
 * The planner asks one thing per screen, in this order, then shows a review.
 * Routes and links refer to a question by name (`{ name: 'planner', step: 'kitchen' }`).
 */
export const QUESTIONS = ['budget', 'days', 'meals', 'people', 'kitchen', 'diet', 'goal', 'review'] as const;
export type Question = (typeof QUESTIONS)[number];

export function questionIndex(q: Question | number | undefined): number {
  if (typeof q === 'number') return Math.max(0, Math.min(QUESTIONS.length - 1, q));
  const i = q ? QUESTIONS.indexOf(q) : 0;
  return i < 0 ? 0 : i;
}

/** Which question owns each field, so "Build" can jump back to the problem. */
export const FIELD_STEP: Record<PlannerField, number> = {
  budget: 0,
  days: 1,
  slots: 2,
  people: 3,
  appliances: 4,
  diets: 5,
};

/** Errors that belong to one wizard step (0-based). */
export function stepErrors(errors: FieldErrors, step: number): FieldErrors {
  const out: FieldErrors = {};
  for (const [field, message] of Object.entries(errors) as [PlannerField, string][]) {
    if (FIELD_STEP[field] === step) out[field] = message;
  }
  return out;
}

export function firstInvalidStep(errors: FieldErrors): number | null {
  const steps = (Object.keys(errors) as PlannerField[]).map((f) => FIELD_STEP[f]);
  return steps.length ? Math.min(...steps) : null;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * The amber "About ₹71 per meal" preview. A preview only — the real figure
 * comes from the engine. Children count as a full plate here on purpose: the
 * preview should never promise more room than there is.
 */
export function perMealPreview(budgetText: string, days: number, slots: number, people: number): number {
  const budget = parseRupees(budgetText);
  const meals = Math.max(1, days) * Math.max(1, slots) * Math.max(1, people);
  return budget > 0 ? Math.round(budget / meals) : 0;
}

export type Tightness = 'ok' | 'tight' | 'very_tight';

export function budgetTightness(perMeal: number): Tightness {
  if (perMeal <= 0) return 'ok';
  if (perMeal < LIMITS.tightPerMeal) return 'very_tight';
  if (perMeal < LIMITS.tightPerMeal * 2) return 'tight';
  return 'ok';
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (!value) return 'Enter your email address.';
  if (!EMAIL.test(value)) return 'That email looks incomplete, for example name@gmail.com.';
  return undefined;
}

export function validatePassword(password: string, mode: 'signin' | 'signup'): string | undefined {
  if (!password) return 'Enter your password.';
  if (mode === 'signup' && password.length < LIMITS.passwordMin) {
    return `Use at least ${LIMITS.passwordMin} characters.`;
  }
  return undefined;
}

/** The emailed code: LIMITS.otpLength digits. */
export function validateOtp(code: string): string | undefined {
  const digits = (code ?? '').replace(/\s/g, '');
  if (!digits) return 'Enter the code from the email.';
  if (!/^\d+$/.test(digits) || digits.length !== LIMITS.otpLength)
    return `The code is the ${LIMITS.otpLength} digits in the email.`;
  return undefined;
}

/** Password strength for the sign-up meter: 0 (empty) to 3 (strong). */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 {
  if (!password) return 0;
  let score = 0;
  if (password.length >= LIMITS.passwordMin) score++;
  if (password.length >= 10) score++;
  if (/\d/.test(password) && /[a-zA-Z]/.test(password)) score++;
  return Math.max(1, Math.min(3, score)) as 1 | 2 | 3;
}

/* ------------------------------------------------------------------ */
/* Chat, pantry                                                        */
/* ------------------------------------------------------------------ */

export function validateChat(message: string): string | undefined {
  const value = message.trim();
  if (!value) return 'Type what you would like to change.';
  if (value.length > LIMITS.chatMax) return `Keep it under ${LIMITS.chatMax} characters (${value.length} now).`;
  return undefined;
}

export function clampPantry(grams: number): number {
  if (!Number.isFinite(grams)) return LIMITS.pantryMinG;
  return Math.min(LIMITS.pantryMaxG, Math.max(LIMITS.pantryMinG, Math.round(grams)));
}
