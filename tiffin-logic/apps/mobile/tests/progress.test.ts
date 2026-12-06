import { describe, expect, it } from 'vitest';
import type { GroceryItem, Meal } from '../src/api';
import {
  cookingStreak,
  dateKey,
  greeting,
  logCooked,
  parseSpokenRupees,
  prepFor,
  shopFor,
  shopSections,
  todayInPlan,
  todaysMeals,
  weekWrap,
} from '../src/logic/progress';

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h);
const meal = (day: number, slot: Meal['slot'], cost = 40, protein = 12): Meal => ({
  day,
  slot,
  recipe_id: `${slot}-${day}`,
  recipe_name: `${slot} ${day}`,
  servings: 2,
  cost_inr: cost,
  nutrition: { kcal: 400, protein_g: protein, carbs_g: 50, fat_g: 10, fibre_g: 5 },
  time_min: 20,
  is_weekend: false,
});

describe('today in the plan', () => {
  const plan = { created_at: at(2026, 12, 7, 20).toISOString(), input: { duration_days: 7 } as never };
  it('starts on day 1 the day the plan is made', () => {
    expect(todayInPlan(plan, at(2026, 12, 7, 22))).toEqual({ day: 1, phase: 'during' });
  });
  it('counts calendar days, not 24-hour periods', () => {
    expect(todayInPlan(plan, at(2026, 12, 8, 7))).toEqual({ day: 2, phase: 'during' });
    expect(todayInPlan(plan, at(2026, 12, 13))).toEqual({ day: 7, phase: 'during' });
  });
  it('is over after the last day', () => {
    expect(todayInPlan(plan, at(2026, 12, 14))).toEqual({ day: 7, phase: 'after' });
  });
  it('greets by the time of day', () => {
    expect(greeting(at(2026, 1, 1, 8))).toBe('morning');
    expect(greeting(at(2026, 1, 1, 13))).toBe('afternoon');
    expect(greeting(at(2026, 1, 1, 20))).toBe('evening');
  });
});

describe('tonight’s prep', () => {
  const tips = ['Day 2: soak rajma 8 hours for rajma chawal.', 'Day 4: soak chana 8 hours for chole.', 'Leftover rice tip: make lemon rice.'];
  it('picks the tips for one day and drops the prefix', () => {
    expect(prepFor(tips, 2)).toEqual(['Soak rajma 8 hours for rajma chawal.']);
    expect(prepFor(tips, 3)).toEqual([]);
  });
});

describe('cooking streak', () => {
  it('counts days in a row ending today', () => {
    expect(cookingStreak(['2026-12-05', '2026-12-06', '2026-12-07'], at(2026, 12, 7))).toEqual({ days: 3, cookedToday: true });
  });
  it('is not broken before you cook today', () => {
    expect(cookingStreak(['2026-12-05', '2026-12-06'], at(2026, 12, 7))).toEqual({ days: 2, cookedToday: false });
  });
  it('resets after a missed day', () => {
    expect(cookingStreak(['2026-12-04', '2026-12-05'], at(2026, 12, 7)).days).toBe(0);
  });
  it('crosses month ends', () => {
    expect(cookingStreak(['2026-11-30', '2026-12-01'], at(2026, 12, 1)).days).toBe(2);
  });
  it('logs a day once', () => {
    const once = logCooked([], at(2026, 12, 7));
    expect(logCooked(once, at(2026, 12, 7, 20))).toBe(once);
    expect(once).toEqual([dateKey(at(2026, 12, 7))]);
  });
});

describe('week wrap-up', () => {
  const plan = {
    meals: [meal(1, 'lunch', 50, 20), meal(1, 'dinner', 30, 10), meal(2, 'lunch', 40, 14)],
    budget: { fits_budget: true, money_left_inr: 178.4, gap_inr: 178.4 } as never,
    input: { adults: 2, children: 0 } as never,
  };
  it('adds up only what was cooked', () => {
    const w = weekWrap(plan, { '1:lunch': true, '2:lunch': true });
    expect(w).toMatchObject({ cooked: 2, meals: 3, cookedValue: 90, proteinPerPerson: 17, underBudget: 178, done: false });
  });
  it('is done when every meal is cooked', () => {
    expect(weekWrap(plan, { '1:lunch': true, '1:dinner': true, '2:lunch': true }).done).toBe(true);
  });
  it('finds today’s next meal', () => {
    const r = todaysMeals(plan.meals, 1, { '1:lunch': true });
    expect(r.meals.map((m) => m.slot)).toEqual(['lunch', 'dinner']);
    expect(r.next?.slot).toBe('dinner');
  });
});

describe('shop by shop', () => {
  const item = (name: string, shop_section: string, cost = 10): GroceryItem => ({
    ingredient_id: name,
    name,
    shop_section,
    qty_needed_g: 100,
    qty_from_pantry_g: 0,
    qty_to_buy_g: 100,
    packs: 1,
    pack_size_g: 100,
    cost_inr: cost,
  });
  it('sends each aisle to its shop', () => {
    expect(shopFor('Vegetables')).toBe('sabzi');
    expect(shopFor('Dairy & Eggs')).toBe('dairy');
    expect(shopFor('Spices & Masalas')).toBe('kirana');
  });
  it('groups and totals by shop, sabzi-wala first', () => {
    const s = shopSections([item('Rice', 'Staples & Grains', 60), item('Onion', 'Vegetables', 20), item('Lemon', 'Fruits', 5)]);
    expect(s.map((x) => x.name)).toEqual(['Sabzi-wala', 'Kirana store']);
    expect(s[0].subtotal).toBe(25);
  });
});

describe('budgets said out loud', () => {
  it.each([
    ['1500', 1500],
    ['₹1,500', 1500],
    ['1,00,000', 100000],
    ['fifteen hundred', 1500],
    ['two thousand rupees', 2000],
    ['ek hazaar', 1000],
    ['ek hazaar paanch sau', 1500],
    ['dedh hazaar', 1500],
    ['दो हज़ार', 2000],
    ['hello', 0],
  ])('%s → %d', (text, value) => {
    expect(parseSpokenRupees(text)).toBe(value);
  });
});
