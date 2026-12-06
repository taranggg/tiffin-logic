/**
 * Where you are in your week, and how it is going: today's day of the plan,
 * tonight's prep, the cooking streak, the week wrap-up, the shop-by-shop
 * grocery view and budgets said out loud.
 *
 * Like plan.ts, nothing here invents a price: every rupee is a sum or a copy
 * of an engine figure. Pure — unit-tested in tests/progress.test.ts.
 */
import type { GroceryItem, Meal, Plan } from '../api';
import { mealKey, type GrocerySection, SECTION_ORDER } from './plan';

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

/** Local calendar date as YYYY-MM-DD. */
export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function midnight(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

export type WeekPhase = 'during' | 'after';

/**
 * Which day of the plan today is. Day 1 is the day the plan was made; after
 * the last day the phase is 'after' and `day` stays on the last day.
 */
export function todayInPlan(plan: Pick<Plan, 'created_at' | 'input'>, now: Date): { day: number; phase: WeekPhase } {
  const start = new Date(plan.created_at);
  const total = Math.max(1, plan.input.duration_days);
  if (Number.isNaN(start.getTime())) return { day: 1, phase: 'during' };
  const n = Math.round((midnight(now) - midnight(start)) / DAY_MS) + 1;
  if (n > total) return { day: total, phase: 'after' };
  return { day: Math.max(1, n), phase: 'during' };
}

/** "Good morning" / "Good afternoon" / "Good evening". */
export function greeting(now: Date): 'morning' | 'afternoon' | 'evening' {
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

/* ------------------------------------------------------------------ */
/* Prep                                                                */
/* ------------------------------------------------------------------ */

/**
 * The engine's cook-ahead tips that belong to `day`, without the "Day N:"
 * prefix, e.g. "soak rajma 8 hours for rajma chawal."
 */
export function prepFor(tips: string[], day: number): string[] {
  const out: string[] = [];
  for (const tip of tips) {
    const m = /^Day (\d+):\s*(.+)$/.exec(tip.trim());
    if (m && Number(m[1]) === day) out.push(m[2].charAt(0).toUpperCase() + m[2].slice(1));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Streak                                                              */
/* ------------------------------------------------------------------ */

/**
 * Days in a row with at least one meal cooked, ending today (or yesterday,
 * so the streak does not look broken before you have cooked today).
 */
export function cookingStreak(log: string[], now: Date): { days: number; cookedToday: boolean } {
  const set = new Set(log);
  const today = dateKey(now);
  const cookedToday = set.has(today);
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!cookedToday) cursor.setDate(cursor.getDate() - 1);
  let days = 0;
  while (set.has(dateKey(cursor))) {
    days++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { days, cookedToday };
}

/** Adds today to the log once, keeping only the last 120 days. */
export function logCooked(log: string[], now: Date): string[] {
  const today = dateKey(now);
  if (log.includes(today)) return log;
  return [...log, today].sort().slice(-120);
}

/* ------------------------------------------------------------------ */
/* Wrap-up                                                             */
/* ------------------------------------------------------------------ */

export interface WeekWrap {
  cooked: number;
  meals: number;
  /** Cost of the meals you cooked, summed from the engine's per-meal cost. */
  cookedValue: number;
  /** Protein per person across the meals you cooked, in grams. */
  proteinPerPerson: number;
  /** The engine's money left (positive) or over (negative) for the plan. */
  underBudget: number;
  /** Home-cooked meals per person, i.e. meals not bought outside. */
  platesPerPerson: number;
  done: boolean;
}

export function weekWrap(plan: Pick<Plan, 'meals' | 'budget' | 'input'>, cooked: Record<string, boolean>): WeekWrap {
  const people = Math.max(1, plan.input.adults + (plan.input.children ?? 0));
  const done = plan.meals.filter((m) => cooked[mealKey(m)]);
  return {
    cooked: done.length,
    meals: plan.meals.length,
    cookedValue: Math.round(done.reduce((s, m) => s + m.cost_inr, 0)),
    proteinPerPerson: Math.round(done.reduce((s, m) => s + (m.nutrition?.protein_g ?? 0), 0) / people),
    underBudget: Math.round(plan.budget.fits_budget ? plan.budget.money_left_inr : plan.budget.gap_inr),
    platesPerPerson: done.length,
    done: plan.meals.length > 0 && done.length === plan.meals.length,
  };
}

/** Today's meals in slot order, plus the first one not cooked yet. */
export function todaysMeals(meals: Meal[], day: number, cooked: Record<string, boolean>): { meals: Meal[]; next: Meal | null } {
  const order = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
  const list = meals.filter((m) => m.day === day).sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
  return { meals: list, next: list.find((m) => !cooked[mealKey(m)]) ?? null };
}

/* ------------------------------------------------------------------ */
/* Shop by shop                                                        */
/* ------------------------------------------------------------------ */

export type Shop = 'sabzi' | 'dairy' | 'meat' | 'kirana';

export const SHOP_LABEL: Record<Shop, string> = {
  sabzi: 'Sabzi-wala',
  dairy: 'Dairy',
  meat: 'Meat shop',
  kirana: 'Kirana store',
};
export const SHOP_ORDER: Shop[] = ['sabzi', 'dairy', 'meat', 'kirana'];

/** Which kind of shop sells an aisle's items, the way most Indian households shop. */
export function shopFor(section: string): Shop {
  if (section === 'Vegetables' || section === 'Fruits') return 'sabzi';
  if (section === 'Dairy & Eggs') return 'dairy';
  if (section === 'Meat & Poultry') return 'meat';
  return 'kirana';
}

/** The grocery list grouped by shop instead of by aisle. */
export function shopSections(list: GroceryItem[]): GrocerySection[] {
  const map = new Map<Shop, GroceryItem[]>();
  for (const item of list) {
    if (item.qty_to_buy_g <= 0) continue;
    const shop = shopFor(item.shop_section);
    map.set(shop, [...(map.get(shop) ?? []), item]);
  }
  const aisle = (s: string) => (SECTION_ORDER.indexOf(s) === -1 ? 99 : SECTION_ORDER.indexOf(s));
  return SHOP_ORDER.filter((s) => map.has(s)).map((shop) => {
    const items = [...(map.get(shop) ?? [])].sort((a, b) => aisle(a.shop_section) - aisle(b.shop_section) || a.name.localeCompare(b.name));
    return { name: SHOP_LABEL[shop], items, subtotal: Math.round(items.reduce((s, i) => s + i.cost_inr, 0)) };
  });
}

/* ------------------------------------------------------------------ */
/* Budgets said out loud                                               */
/* ------------------------------------------------------------------ */

const WORDS: Record<string, number> = {
  one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4, chaar: 4, five: 5, paanch: 5, panch: 5,
  six: 6, chhe: 6, che: 6, seven: 7, saat: 7, sat: 7, eight: 8, aath: 8, nine: 9, nau: 9, ten: 10, das: 10,
  fifteen: 15, pandrah: 15, twenty: 20, bees: 20, 'ढाई': 2.5, dhai: 2.5, dedh: 1.5, 'डेढ़': 1.5,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
};
const SCALE: Record<string, number> = {
  hundred: 100, sau: 100, 'सौ': 100, thousand: 1000, hazaar: 1000, hazar: 1000, 'हज़ार': 1000, 'हजार': 1000,
};

/**
 * "1500", "₹1,500", "fifteen hundred", "ek hazaar", "dedh hazaar", "दो हज़ार"
 * → rupees. 0 when nothing in it reads as an amount.
 */
export function parseSpokenRupees(text: string): number {
  const t = (text ?? '')
    .toLowerCase()
    .replace(/(\d)[,\s](?=\d{2,3}\b)/g, '$1') // 1,500 / 1 500 / 1,00,000
    .replace(/₹/g, ' ')
    .replace(/rupees?|rs\.?|रुपये|रुपए/g, ' ');
  let total = 0;
  let current = 0;
  let saw = false;
  for (const raw of t.split(/\s+/).filter(Boolean)) {
    const word = raw.replace(/[^\p{L}\p{M}\d.]/gu, '');
    if (/^\d+(\.\d+)?$/.test(word)) {
      current += Number(word);
      saw = true;
    } else if (word in WORDS) {
      current += WORDS[word];
      saw = true;
    } else if (word in SCALE) {
      total += (current || 1) * SCALE[word];
      current = 0;
      saw = true;
    }
  }
  return saw ? Math.round(total + current) : 0;
}
