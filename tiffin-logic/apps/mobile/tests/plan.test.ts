import { describe, expect, it } from 'vitest';
import type { GroceryItem, Meal, Plan } from '../src/api';
import { gramsWeight, rupees } from '../src/format';
import {
  BUILD_STAGES,
  MIN_BUILD_MS,
  STAGE_MS,
  budgetUsedPercent,
  buildStage,
  dailyAverages,
  groceryShareText,
  grocerySections,
  groceryTotal,
  groupByDay,
  mealKey,
  nextMeal,
  startWeekday,
} from '../src/logic/plan';

const meal = (day: number, slot: Meal['slot'], cost: number, id = `${day}-${slot}`) =>
  ({ day, slot, cost_inr: cost, recipe_id: id, recipe_name: id }) as unknown as Meal;

const item = (name: string, section: string, qty: number, cost: number) =>
  ({ item: name.toLowerCase(), name, shop_section: section, qty_to_buy_g: qty, cost_inr: cost }) as unknown as GroceryItem;

describe('days of the plan', () => {
  // 2026-12-06 is a Sunday.
  const created = '2026-12-06T09:00:00Z';

  it('finds the Monday-based weekday of the first day', () => {
    expect(startWeekday('2026-12-07T09:00:00Z')).toBe(0);
    expect(startWeekday(created)).toBe(6);
    expect(startWeekday('not a date')).toBe(0);
  });

  it('groups meals by day in slot order and totals each day', () => {
    const days = groupByDay({
      created_at: created,
      meals: [meal(2, 'dinner', 40), meal(1, 'dinner', 53.4), meal(1, 'breakfast', 35), meal(1, 'lunch', 45), meal(2, 'breakfast', 20)],
    });
    expect(days.map((d) => d.day)).toEqual([1, 2]);
    expect(days[0].meals.map((m) => m.slot)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(days[0].cost).toBe(133);
    expect(days[0].weekdayLong).toBe('Sunday');
    expect(days[1].weekday).toBe('Mon');
  });

  it('points at the first meal not yet cooked', () => {
    const days = groupByDay({ created_at: created, meals: [meal(1, 'breakfast', 1), meal(1, 'lunch', 1), meal(2, 'breakfast', 1)] });
    expect(nextMeal(days, {})?.slot).toBe('breakfast');
    expect(nextMeal(days, { '1:breakfast': true })?.slot).toBe('lunch');
    expect(nextMeal(days, { '1:breakfast': true, '1:lunch': true })?.day).toBe(2);
    expect(nextMeal(days, { '1:breakfast': true, '1:lunch': true, '2:breakfast': true })).toBeNull();
    expect(mealKey({ day: 3, slot: 'dinner' })).toBe('3:dinner');
  });
});

describe('averages and budget bar', () => {
  it('averages per person per day', () => {
    const plan = {
      input: { duration_days: 2, adults: 1, children: 1 },
      daily_nutrition: [
        { protein_g: 100, kcal: 3000 },
        { protein_g: 120, kcal: 3200 },
      ],
    } as unknown as Plan;
    expect(dailyAverages(plan)).toEqual({ protein: 55, kcal: 1550 });
  });

  it('keeps the bar visible but never past full', () => {
    expect(budgetUsedPercent(822, 1000)).toBe(82);
    expect(budgetUsedPercent(1, 1000)).toBe(2);
    expect(budgetUsedPercent(1500, 1000)).toBe(100);
    expect(budgetUsedPercent(10, 0)).toBe(0);
  });
});

describe('grocery list', () => {
  const list = [
    item('Tomato', 'Vegetables', 1000, 40),
    item('Paneer', 'Dairy & Eggs', 1200, 528),
    item('Carrot', 'Vegetables', 500, 24.4),
    item('Salt', 'Spices & Masalas', 0, 0), // already in the pantry
    item('Mystery', 'Other', 100, 10),
  ];
  const sections = grocerySections(list);

  it('orders aisles like a shop and skips what you already have', () => {
    expect(sections.map((s) => s.name)).toEqual(['Vegetables', 'Dairy & Eggs', 'Other']);
    expect(sections[0].items.map((i) => i.name)).toEqual(['Carrot', 'Tomato']);
  });

  it('only sums engine prices', () => {
    expect(sections[0].subtotal).toBe(64);
    expect(groceryTotal(sections)).toBe(64 + 528 + 10);
  });

  it('shares as plain text with no emoji', () => {
    const text = groceryShareText(sections, 7, gramsWeight, rupees);
    expect(text.split('\n')[0]).toBe('Tiffin Logic grocery list (7 days)');
    expect(text).toContain('- Tomato, 1 kg, ₹40');
    expect(text).toContain('Total (estimated): ₹602');
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(groceryShareText([], 1, gramsWeight, rupees)).toContain('(1 day)');
  });
});

describe('building loader', () => {
  it('walks through each stage at its own pace', () => {
    expect(buildStage(0, false)).toEqual({ index: 0, complete: false });
    expect(buildStage(STAGE_MS, false).index).toBe(1);
    expect(buildStage(-50, false).index).toBe(0);
  });

  it('holds on the last stage while the server is still working', () => {
    expect(buildStage(60_000, false)).toEqual({ index: BUILD_STAGES.length - 1, complete: false });
  });

  it('does not flash: a fast answer still waits for every stage', () => {
    expect(buildStage(200, true).complete).toBe(false);
    expect(buildStage(MIN_BUILD_MS, true)).toEqual({ index: BUILD_STAGES.length, complete: true });
  });
});
