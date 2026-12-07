/**
 * Read-only views over an engine plan: days, weekdays, the grocery receipt,
 * progress through the week. Nothing here invents a price — every rupee is a
 * sum or a copy of an engine figure.
 *
 * Pure — unit-tested in tests/plan.test.ts.
 */
import type { GroceryItem, Meal, Plan, Slot } from '../api';

export const SLOT_ORDER: Slot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface DayPlan {
  day: number;
  weekday: string;
  weekdayLong: string;
  meals: Meal[];
  cost: number;
}

/** Monday-based weekday index (0–6) of the plan's first day. */
export function startWeekday(createdAt: string): number {
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return 0;
  return (d.getDay() + 6) % 7;
}

export function groupByDay(plan: Pick<Plan, 'meals' | 'created_at'>): DayPlan[] {
  const start = startWeekday(plan.created_at);
  const map = new Map<number, Meal[]>();
  for (const meal of plan.meals) map.set(meal.day, [...(map.get(meal.day) ?? []), meal]);
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, meals]) => {
      const sorted = [...meals].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
      const idx = (start + day - 1) % 7;
      return {
        day,
        weekday: WEEKDAYS[idx],
        weekdayLong: WEEKDAYS_LONG[idx],
        meals: sorted,
        cost: Math.round(sorted.reduce((s, m) => s + m.cost_inr, 0)),
      };
    });
}

/** Per-person, per-day averages of the engine's daily totals (display only). */
export function dailyAverages(plan: Pick<Plan, 'daily_nutrition' | 'input'>): { protein: number; kcal: number } {
  const days = Math.max(1, plan.input.duration_days);
  const people = Math.max(1, plan.input.adults + (plan.input.children ?? 0));
  const sum = (k: 'protein_g' | 'kcal') => plan.daily_nutrition.reduce((s, d) => s + d[k], 0);
  return {
    protein: Math.round(sum('protein_g') / days / people),
    kcal: Math.round(sum('kcal') / days / people),
  };
}

export function budgetUsedPercent(spent: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.max(2, Math.round((spent / limit) * 100)));
}

export function mealKey(m: { day: number; slot: Slot }): string {
  return `${m.day}:${m.slot}`;
}

/** The first meal not yet cooked, in day/slot order — "what's next". */
export function nextMeal(days: DayPlan[], cooked: Record<string, boolean>): Meal | null {
  for (const d of days) for (const m of d.meals) if (!cooked[mealKey(m)]) return m;
  return null;
}

/* ------------------------------------------------------------------ */
/* Grocery                                                             */
/* ------------------------------------------------------------------ */

export const SECTION_ORDER = [
  'Vegetables',
  'Fruits',
  'Dairy & Eggs',
  'Meat & Poultry',
  'Pulses & Lentils',
  'Staples & Grains',
  'Spices & Masalas',
  'Oils & Fats',
  'Frozen & Packaged',
];

export interface GrocerySection {
  name: string;
  items: GroceryItem[];
  subtotal: number;
}

export function grocerySections(list: GroceryItem[]): GrocerySection[] {
  const map = new Map<string, GroceryItem[]>();
  for (const item of list) {
    if (item.qty_to_buy_g <= 0) continue;
    map.set(item.shop_section, [...(map.get(item.shop_section) ?? []), item]);
  }
  const rank = (s: string) => (SECTION_ORDER.indexOf(s) === -1 ? 99 : SECTION_ORDER.indexOf(s));
  return [...map.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
    .map(([name, items]) => ({
      name,
      items: [...items].sort((a, b) => a.name.localeCompare(b.name)),
      subtotal: Math.round(items.reduce((s, i) => s + i.cost_inr, 0)),
    }));
}

export function groceryTotal(sections: GrocerySection[]): number {
  return sections.reduce((s, sec) => s + sec.subtotal, 0);
}

/** Plain-text list for WhatsApp / SMS. No symbols that render as emoji. */
export function groceryShareText(
  sections: GrocerySection[],
  days: number,
  fmtWeight: (g: number) => string,
  fmtMoney: (n: number) => string,
): string {
  const lines = [`Tiffin Logic grocery list (${days} ${days === 1 ? 'day' : 'days'})`, ''];
  for (const sec of sections) {
    lines.push(`${sec.name.toUpperCase()} - ${fmtMoney(sec.subtotal)}`);
    for (const item of sec.items) {
      // Extras outside the price table have no weight or price to state.
      const unpriced = (item as { unpriced?: boolean }).unpriced;
      const parts = [item.name, item.qty_to_buy_g > 0 ? fmtWeight(item.qty_to_buy_g) : '', unpriced ? '' : fmtMoney(item.cost_inr)].filter(Boolean);
      lines.push(`- ${parts.join(', ')}`);
    }
    lines.push('');
  }
  lines.push(`Total (estimated): ${fmtMoney(groceryTotal(sections))}`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* The "building your plan" loader                                     */
/* ------------------------------------------------------------------ */

export const BUILD_STAGES = [
  { key: 'prices', label: 'Checking today\'s market prices' },
  { key: 'dishes', label: 'Picking dishes for your diet and kitchen' },
  { key: 'balance', label: 'Balancing protein across the week' },
  { key: 'list', label: 'Writing your grocery list' },
] as const;

/** Each stage gets at least this long on screen so it can be read. */
export const STAGE_MS = 450;

/**
 * Which stage to show after `elapsed` ms. While the server is still working
 * the last stage holds; once it answers (`done`) every stage is complete.
 */
export function buildStage(elapsed: number, done: boolean): { index: number; complete: boolean } {
  const reached = Math.min(BUILD_STAGES.length - 1, Math.floor(Math.max(0, elapsed) / STAGE_MS));
  if (done && elapsed >= STAGE_MS * BUILD_STAGES.length) return { index: BUILD_STAGES.length, complete: true };
  return { index: reached, complete: false };
}

/** The shortest time the loader stays up, so a fast server doesn't flash it. */
export const MIN_BUILD_MS = STAGE_MS * BUILD_STAGES.length;
