import type { Slot } from '../api';

/** ₹ formatting — whole rupees, Indian grouping. */
export function rupees(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString('en-IN')}`;
}

/** Grams → "400 g" / "1.2 kg" for shopping. */
export function gramsWeight(g: number): string {
  if (g >= 1000) {
    const kg = g / 1000;
    return `${kg % 1 === 0 ? kg.toFixed(0) : kg.toFixed(1)} kg`;
  }
  return `${Math.round(g)} g`;
}

export function minutes(m: number): string {
  return `${m} min`;
}

export const SLOT_LABEL: Record<Slot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  evening_snack: 'Evening snack',
  dinner: 'Dinner',
};

export const SLOT_ORDER: Slot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];

export const SLOT_SHORT: Record<Slot, string> = {
  breakfast: 'B',
  lunch: 'L',
  evening_snack: 'S',
  dinner: 'D',
};

export const DIET_LABEL: Record<string, string> = {
  veg: 'Vegetarian',
  egg: 'Eggetarian',
  nonveg: 'Non-veg',
  jain: 'Jain',
  vegan: 'Vegan',
};

export const GOAL_LABEL: Record<string, string> = {
  balanced: 'Balanced',
  high_protein: 'High protein',
  weight_loss: 'Lighter meals',
  muscle_gain: 'Muscle gain',
  diabetic_friendly: 'Diabetic-friendly',
};

export const APPLIANCE_LABEL: Record<string, string> = {
  stove: 'Gas stove / induction',
  pressure_cooker: 'Pressure cooker',
  microwave: 'Microwave',
  airfryer: 'Air fryer',
  oven: 'Oven / OTG',
  mixer: 'Mixer / grinder',
  toaster: 'Toaster',
  kettle: 'Electric kettle',
  rice_cooker: 'Rice cooker',
  sandwich_maker: 'Sandwich maker / grill',
  idli_steamer: 'Idli steamer',
  wet_grinder: 'Wet grinder',
};

/** Tight labels for the recipe meta strip, where two words won't fit. */
export const SHORT_APPLIANCE: Record<string, string> = {
  stove: 'Stove',
  pressure_cooker: 'Cooker',
  microwave: 'Microwave',
  airfryer: 'Air fryer',
  oven: 'Oven',
  mixer: 'Mixer',
  toaster: 'Toaster',
  kettle: 'Kettle',
  rice_cooker: 'Rice cooker',
  sandwich_maker: 'Grill',
  idli_steamer: 'Steamer',
  wet_grinder: 'Grinder',
};

/** 'south_indian' → 'South Indian' */
export function titleCase(value: string): string {
  return value
    .split(/[_\s]+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

/** "Day 1" plus a weekday name so a 7-day plan reads like a week. */
export function dayLabel(day: number): string {
  return `Day ${day}`;
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}

/**
 * Accounts are created with an email, so that's all we know about someone.
 * "priya.sharma99@gmail.com" reads as "Priya Sharma" — nicer than a raw handle,
 * and no invented name ever reaches the screen.
 */
export function displayName(email?: string | null): string {
  if (!email) return 'Guest cook';
  const local = email.split('@')[0] ?? '';
  const cleaned = local
    .replace(/[._\-]+/g, ' ')
    .replace(/\d+/g, ' ')
    .trim();
  if (!cleaned) return local.slice(0, 12) || 'Guest cook';
  const words = cleaned.split(/\s+/).filter(Boolean);
  // Drop stray initials left over from dotted handles ("e2e.tiffin" → "Tiffin").
  const meaningful = words.filter((w) => w.length > 1);
  return (meaningful.length > 0 ? meaningful : words)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** One-word diet names for tight spaces (planner values, profile tags). */
export const DIET_SHORT: Record<string, string> = {
  veg: 'Veg',
  egg: 'Egg',
  nonveg: 'Non-veg',
  jain: 'Jain',
  vegan: 'Vegan',
};

/** Most permissive first: the one that stands for a mixed table in `diet`. */
const DIET_ORDER = ['nonveg', 'egg', 'veg', 'jain', 'vegan'] as const;
type DietId = (typeof DIET_ORDER)[number];

/** Which recipe diets each household diet may eat (mirrors the planner engine). */
const DIET_ALLOWS: Record<DietId, DietId[]> = {
  veg: ['veg', 'jain', 'vegan'],
  egg: ['veg', 'egg', 'jain', 'vegan'],
  nonveg: ['veg', 'egg', 'nonveg', 'jain', 'vegan'],
  jain: ['jain'],
  vegan: ['vegan'],
};

/** The diets a plan was made for: `diets` when given, else `diet`. */
export function dietsOf(input: { diet: string; diets?: string[] }): DietId[] {
  return (input.diets?.length ? input.diets : [input.diet]) as DietId[];
}

/** Picked diets in a stable order, and the one that speaks for them. */
export function sortDiets<T extends string>(diets: T[]): T[] {
  return [...diets].sort((a, b) => DIET_ORDER.indexOf(a as DietId) - DIET_ORDER.indexOf(b as DietId));
}
export function primaryDiet<T extends string>(diets: T[]): T {
  return sortDiets(diets)[0];
}

/** A recipe labelled `recipeDiet` fits a table that eats any of `diets`. */
export function dietsAllow(diets: string[], recipeDiet: string): boolean {
  return diets.some((d) => DIET_ALLOWS[d as DietId]?.includes(recipeDiet as DietId));
}

/** ["veg","egg"] → "Veg + Egg". */
export function dietsLabel(diets: string[], names: Record<string, string> = DIET_SHORT): string {
  return sortDiets(diets).map((d) => names[d] ?? d).join(' + ');
}

/** 7 → "1 week", 14 → "2 weeks", 30 → "1 month", 5 → "5 days". */
export function daysLabel(days: number): string {
  if (days === 30) return '1 month';
  if (days > 0 && days % 7 === 0) {
    const weeks = days / 7;
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** "1 Adult", "2 Adults, 1 Child". */
export function peopleLabel(adults: number, children = 0): string {
  const a = `${adults} ${adults === 1 ? 'Adult' : 'Adults'}`;
  if (!children) return a;
  return `${a}, ${children} ${children === 1 ? 'Child' : 'Children'}`;
}

/** Plan dates as a range: "24 Nov – 30 Nov". */
export function dateRange(startIso: string, days: number): string {
  const start = new Date(startIso);
  const end = new Date(start.getTime() + Math.max(0, days - 1) * 86_400_000);
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${fmt(start)} – ${fmt(end)}`;
}
