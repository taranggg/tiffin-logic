import { describe, expect, it } from 'vitest';
import type { Meal } from '../src/api';
import { EVENING_HOUR, MORNING_HOUR, buildReminders } from '../src/logic/reminders';

const meal = (day: number, slot: Meal['slot'], name: string): Meal => ({
  day, slot, recipe_id: name, recipe_name: name, servings: 1, cost_inr: 30,
  nutrition: { kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1, fibre_g: 1 }, time_min: 20, is_weekend: false,
});
const plan = {
  created_at: new Date(2026, 11, 7, 19).toISOString(),
  input: { duration_days: 3 } as never,
  meals: [meal(1, 'lunch', 'Dal rice'), meal(2, 'lunch', 'Poha'), meal(2, 'dinner', 'Rajma chawal'), meal(3, 'lunch', 'Khichdi')],
  prep_tips: ['Day 2: soak rajma 8 hours for rajma chawal.'],
};

describe('reminders', () => {
  const list = buildReminders(plan, new Date(2026, 11, 7, 19, 30));
  it('skips times already past', () => {
    expect(list.every((r) => r.at.getTime() > new Date(2026, 11, 7, 19, 30).getTime())).toBe(true);
  });
  it('nudges the evening before a soak', () => {
    const evening = list.find((r) => r.at.getHours() === EVENING_HOUR);
    expect(evening?.at.getDate()).toBe(7);
    expect(evening?.body).toMatch(/^Soak rajma 8 hours/);
  });
  it('sends each remaining morning’s menu, in order', () => {
    const mornings = list.filter((r) => r.at.getHours() === MORNING_HOUR);
    expect(mornings.map((r) => r.at.getDate())).toEqual([8, 9]);
    expect(mornings[0].body).toMatch(/^Poha, then Rajma chawal/);
  });
  it('speaks Hindi when asked', () => {
    expect(buildReminders(plan, new Date(2026, 11, 7, 19, 30), 'hi')[0].title).toMatch(/टिफ़िन बडी/);
  });
});
