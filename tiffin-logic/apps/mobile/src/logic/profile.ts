/**
 * Account setup: the answers a person gives once (name, household, diet,
 * kitchen, tastes, usual week) and how they turn into a planner draft.
 *
 * Rules mirror the API's SaveProfileDto so mistakes are shown next to the
 * field, before a round trip. Pure TypeScript: tests/profile.test.ts.
 */
import type { Cuisine, Diet, Goal, PlanInput, Profile, ProfileInput, Skill, Slot, SpiceLevel } from '../api';
import { LIMITS, parseRupees } from './validation';

/** One question per screen, then a review. Edit mode opens on the review. */
export const SETUP_STEPS = [
  'about',
  'household',
  'diet',
  'avoid',
  'kitchen',
  'tastes',
  'goal',
  'routine',
  'review',
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export const PROFILE_LIMITS = {
  nameMax: 80,
  cityMax: 60,
  listItemMax: 64,
  listMax: 50,
  /** Usual weekly spend; empty means "ask me each time". */
  weeklyBudgetMin: LIMITS.budgetMin,
  weeklyBudgetMax: LIMITS.budgetMax,
} as const;

export const CUISINES: Cuisine[] = [
  'north_indian',
  'south_indian',
  'bihari',
  'bengali',
  'punjabi',
  'gujarati',
  'maharashtrian',
  'rajasthani',
  'street_food',
  'pan_indian',
];

export const CUISINE_LABEL: Record<Cuisine, string> = {
  north_indian: 'North Indian',
  south_indian: 'South Indian',
  bihari: 'Bihari / Jharkhandi',
  bengali: 'Bengali',
  punjabi: 'Punjabi',
  gujarati: 'Gujarati',
  maharashtrian: 'Maharashtrian',
  rajasthani: 'Rajasthani',
  street_food: 'Street food',
  pan_indian: 'Everyday Indian',
};

export const SPICE_LEVELS: SpiceLevel[] = ['mild', 'medium', 'hot'];
export const SKILLS: Skill[] = ['easy', 'comfortable', 'expert'];

/**
 * Common allergies as one-tap groups. The planner filters by ingredient id, so
 * each group lists the ids in the ingredient table that carry it. Anything
 * else is picked from the ingredient search.
 */
export const ALLERGY_GROUPS: { key: string; label: string; ids: string[] }[] = [
  { key: 'peanut', label: 'Peanuts', ids: ['peanuts'] },
  {
    key: 'milk',
    label: 'Milk and dairy',
    ids: ['milk', 'curd', 'paneer', 'paneer_low_fat', 'ghee', 'butter', 'khoya', 'buttermilk', 'milk_powder'],
  },
  { key: 'egg', label: 'Egg', ids: ['egg', 'egg_white'] },
  {
    key: 'wheat',
    label: 'Wheat (gluten)',
    ids: ['atta', 'maida', 'sooji', 'bread', 'vermicelli', 'pasta', 'wheat_dalia', 'instant_noodles'],
  },
  { key: 'soy', label: 'Soy', ids: ['soya_chunks', 'tofu', 'soya_sauce', 'soya_flour'] },
  { key: 'sesame', label: 'Sesame', ids: ['sesame_seeds'] },
  { key: 'mustard', label: 'Mustard', ids: ['mustard_seeds', 'mustard_oil', 'mustard_greens'] },
  { key: 'seafood', label: 'Fish and prawns', ids: ['fish_rohu', 'prawns'] },
];

/** True when every id of the group is on the list. */
export function groupOn(list: string[], ids: string[]): boolean {
  return ids.every((id) => list.includes(id));
}

/** Adds the whole group, or (when it is all there) takes the whole group off. */
export function toggleGroup(list: string[], ids: string[]): string[] {
  if (groupOn(list, ids)) return list.filter((id) => !ids.includes(id));
  return mergeIds(list, ids);
}

/** Avoid-list entries that no group covers: shown one by one. */
export function looseIds(list: string[]): string[] {
  const grouped = new Set(ALLERGY_GROUPS.filter((g) => groupOn(list, g.ids)).flatMap((g) => g.ids));
  return list.filter((id) => !grouped.has(id));
}

const MEAL_ORDER: Slot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
const DIET_ORDER: Diet[] = ['nonveg', 'egg', 'veg', 'jain', 'vegan'];

/** The form as the screen holds it (text fields stay strings until saved). */
export interface ProfileDraft {
  fullName: string;
  phone: string;
  city: string;
  region: string;
  language: 'en' | 'hi';
  adults: number;
  children: number;
  diets: Diet[];
  allergies: string[];
  dislikes: string[];
  appliances: string[];
  cuisines: Cuisine[];
  spice: SpiceLevel;
  skill: Skill;
  goal: Goal;
  slots: Slot[];
  /** Weekly budget in rupees, as typed. Empty is allowed. */
  budget: string;
}

export type ProfileField = 'fullName' | 'phone' | 'city' | 'people' | 'diets' | 'appliances' | 'slots' | 'budget';
export type ProfileErrors = Partial<Record<ProfileField, string>>;

/** Which step owns each field, so Save can jump back to the problem. */
export const PROFILE_FIELD_STEP: Record<ProfileField, SetupStep> = {
  fullName: 'about',
  phone: 'about',
  city: 'about',
  people: 'household',
  diets: 'diet',
  appliances: 'kitchen',
  slots: 'routine',
  budget: 'routine',
};

/** Where a brand-new account starts. `seed` carries what the device already knows. */
export function newProfileDraft(
  seed: { name?: string; city?: string; region?: string; language?: 'en' | 'hi' } = {},
): ProfileDraft {
  return {
    fullName: seed.name ?? '',
    phone: '',
    city: seed.city ?? '',
    region: seed.region ?? '',
    language: seed.language ?? 'en',
    adults: 1,
    children: 0,
    diets: ['veg'],
    allergies: [],
    dislikes: [],
    appliances: ['stove', 'pressure_cooker'],
    cuisines: [],
    spice: 'medium',
    skill: 'comfortable',
    goal: 'balanced',
    slots: ['breakfast', 'lunch', 'dinner'],
    budget: '1000',
  };
}

/**
 * The form for a profile from the server. An account that has never finished
 * setup comes back with defaults; `seed` fills in what those cannot know.
 */
export function draftFromProfile(
  profile: Profile,
  seed: { name?: string; city?: string; region?: string; language?: 'en' | 'hi' } = {},
): ProfileDraft {
  const fresh = !profile.onboarded;
  return {
    fullName: profile.full_name ?? seed.name ?? '',
    phone: profile.phone ?? '',
    // The server's default city is a placeholder until the person confirms it.
    city: fresh ? (seed.city ?? '') : profile.city,
    region: (fresh ? seed.region : profile.region) ?? '',
    language: fresh ? (seed.language ?? profile.language) : profile.language,
    adults: profile.adults,
    children: profile.children,
    diets: profile.diets.length ? profile.diets : [profile.diet],
    allergies: profile.allergies,
    dislikes: profile.dislikes,
    appliances: profile.appliances,
    cuisines: profile.cuisines,
    spice: profile.spice_level,
    skill: profile.skill,
    goal: profile.goal,
    slots: profile.slots,
    budget: profile.weekly_budget_inr ? String(profile.weekly_budget_inr) : '',
  };
}

export function validateFullName(name: string): string | undefined {
  const value = name.trim();
  if (!value) return 'Tell us what to call you.';
  if (value.length > PROFILE_LIMITS.nameMax) return `Keep your name under ${PROFILE_LIMITS.nameMax} characters.`;
  return undefined;
}

const PHONE = /^\+?[0-9][0-9 -]{6,18}[0-9]$/;

/** Optional: empty is fine, anything typed must look like a phone number. */
export function validatePhone(phone: string): string | undefined {
  const value = phone.trim();
  if (!value) return undefined;
  if (!PHONE.test(value)) return 'Enter a phone number like +91 98765 43210.';
  return undefined;
}

export function validateWeeklyBudget(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const value = parseRupees(text);
  if (value < PROFILE_LIMITS.weeklyBudgetMin)
    return `The smallest weekly budget is ₹${PROFILE_LIMITS.weeklyBudgetMin}.`;
  if (value > PROFILE_LIMITS.weeklyBudgetMax)
    return `Please keep it under ₹${PROFILE_LIMITS.weeklyBudgetMax.toLocaleString('en-IN')}.`;
  return undefined;
}

export function validateProfile(draft: ProfileDraft): ProfileErrors {
  const errors: ProfileErrors = {};
  const name = validateFullName(draft.fullName);
  if (name) errors.fullName = name;
  const phone = validatePhone(draft.phone);
  if (phone) errors.phone = phone;
  if (!draft.city.trim()) errors.city = 'Tell us your city, so prices fit where you shop.';
  else if (draft.city.trim().length > PROFILE_LIMITS.cityMax) errors.city = 'That city name is too long.';
  if (draft.adults < LIMITS.adultsMin) errors.people = 'At least one adult eats these meals.';
  else if (draft.adults > LIMITS.adultsMax || draft.children < 0 || draft.children > LIMITS.childrenMax)
    errors.people = `We plan for up to ${LIMITS.adultsMax} adults and ${LIMITS.childrenMax} children.`;
  if (draft.diets.length === 0) errors.diets = 'Pick at least one way you eat.';
  if (draft.appliances.length === 0) errors.appliances = 'Pick at least one thing you cook with.';
  if (draft.slots.length === 0) errors.slots = 'Pick at least one meal.';
  const budget = validateWeeklyBudget(draft.budget);
  if (budget) errors.budget = budget;
  return errors;
}

/** Errors that belong to one step. */
export function setupStepErrors(errors: ProfileErrors, step: SetupStep): ProfileErrors {
  const out: ProfileErrors = {};
  for (const [field, message] of Object.entries(errors) as [ProfileField, string][]) {
    if (PROFILE_FIELD_STEP[field] === step) out[field] = message;
  }
  return out;
}

/** The earliest step with a problem, or null. */
export function firstSetupStepWithError(errors: ProfileErrors): SetupStep | null {
  const steps = (Object.keys(errors) as ProfileField[]).map((f) => SETUP_STEPS.indexOf(PROFILE_FIELD_STEP[f]));
  return steps.length ? SETUP_STEPS[Math.min(...steps)] : null;
}

/** Adds ingredient ids to a list: no repeats, bounded. */
export function mergeIds(list: string[], add: string[]): string[] {
  const out = [...list];
  for (const id of add) {
    if (!id || out.includes(id) || out.length >= PROFILE_LIMITS.listMax) continue;
    out.push(id);
  }
  return out;
}

export function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : mergeIds(list, [id]);
}

/**
 * Ingredients matching what was typed, by English or Hindi name or id, best
 * first (name starts with the text, then contains it). Empty text: nothing.
 */
export function searchIngredients<T extends { id: string; name: string; hindi_name?: string }>(
  all: T[],
  text: string,
  limit = 8,
): T[] {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const scored: { item: T; score: number }[] = [];
  for (const item of all) {
    const name = item.name.toLowerCase();
    const hindi = (item.hindi_name ?? '').toLowerCase();
    const id = item.id.replace(/_/g, ' ');
    const score =
      name.startsWith(q) || hindi.startsWith(q) ? 0 : name.includes(q) || hindi.includes(q) || id.includes(q) ? 1 : -1;
    if (score >= 0) scored.push({ item, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((s) => s.item);
}

/** The request body for PUT /profile. Optional blanks are left out, not sent empty. */
export function toProfileInput(draft: ProfileDraft): ProfileInput {
  const phone = draft.phone.trim();
  const region = draft.region.trim();
  const budget = parseRupees(draft.budget);
  return {
    full_name: draft.fullName.trim().replace(/\s+/g, ' '),
    ...(phone ? { phone } : {}),
    city: draft.city.trim(),
    ...(region ? { region } : {}),
    language: draft.language,
    adults: draft.adults,
    children: draft.children,
    diets: [...draft.diets].sort((a, b) => DIET_ORDER.indexOf(a) - DIET_ORDER.indexOf(b)),
    allergies: draft.allergies,
    dislikes: draft.dislikes,
    appliances: draft.appliances,
    cuisines: draft.cuisines,
    spice_level: draft.spice,
    skill: draft.skill,
    goal: draft.goal,
    slots: MEAL_ORDER.filter((s) => draft.slots.includes(s)),
    ...(budget > 0 ? { weekly_budget_inr: budget } : {}),
  };
}

/**
 * The planner's starting answers from a saved profile: who eats, how, with
 * what, and the usual spend. Anything the profile does not cover keeps the
 * planner's own default.
 */
export function planInputFromProfile(profile: Profile): PlanInput {
  const diets = profile.diets.length ? profile.diets : [profile.diet];
  const sorted = [...diets].sort((a, b) => DIET_ORDER.indexOf(a) - DIET_ORDER.indexOf(b));
  return {
    budget_inr: profile.weekly_budget_inr ?? 1000,
    duration_days: 7,
    slots: profile.slots.length
      ? MEAL_ORDER.filter((s) => profile.slots.includes(s))
      : ['breakfast', 'lunch', 'dinner'],
    adults: profile.adults,
    children: profile.children,
    appliances: profile.appliances.length ? profile.appliances : ['stove'],
    diet: sorted[0],
    ...(sorted.length > 1 ? { diets: sorted } : {}),
    goal: profile.goal,
    ...profileExtras(profile),
  };
}

/**
 * What the profile adds to any plan that the planner questions do not ask:
 * tastes, cooking skill and the ingredients to leave out. City is not sent:
 * prices are Ranchi rates wherever you are, and the screens say so.
 */
export function profileExtras(
  profile: Profile | null | undefined,
): Pick<PlanInput, 'cuisines' | 'allergies' | 'dislikes' | 'spice_level' | 'skill'> {
  if (!profile?.onboarded) return {};
  return {
    ...(profile.cuisines.length ? { cuisines: profile.cuisines } : {}),
    ...(profile.allergies.length ? { allergies: profile.allergies } : {}),
    ...(profile.dislikes.length ? { dislikes: profile.dislikes } : {}),
    spice_level: profile.spice_level,
    skill: profile.skill,
  };
}

/** The name to greet someone by: the first word of what they told us, if anything. */
export function firstName(fullName: string | null | undefined): string | null {
  const first = (fullName ?? '').trim().split(/\s+/)[0];
  return first ? first : null;
}
