import { effectivePeople, isBudgetTight } from '../core/cost.js';
import { RECIPE_MAP } from '../data/recipes.js';
import type { BudgetFeedback, DailyNutrition, GroceryItem, PlannedMeal, PlannerInput } from '../types/index.js';
import { totalNetCost } from './meals.js';

/** Step 7–8 of the spec: report honestly — budget verdict, nutrition, prep tips. */

export function buildBudgetFeedback(meals: PlannedMeal[], input: PlannerInput, grocery: GroceryItem[]): BudgetFeedback {
  const net = totalNetCost(meals, input);
  const shopping = grocery.reduce((s, g) => s + g.cost_inr, 0);
  const gap = Math.max(0, net - input.budget_inr);
  const fits = gap === 0;
  const totalMeals = meals.length || 1;
  const people = effectivePeople(input) || 1;
  const tight = isBudgetTight(input);

  const warnings: string[] = [];
  const suggestions: string[] = [];

  if (tight) {
    warnings.push('This budget is very tight; the plan will repeat simple dishes.');
  }
  if (!fits) {
    warnings.push(`Plan is ₹${gap} over budget.`);
    suggestions.push(`Add ₹${gap} to fit this plan.`);
    if (input.slots.includes('evening_snack')) {
      const snackCost = meals.filter((m) => m.slot === 'evening_snack').reduce((s, m) => s + m.cost_inr, 0);
      suggestions.push(`Drop the evening snack (saves about ₹${Math.round(snackCost)}).`);
    }
    suggestions.push('Swap the most expensive meals for cheaper options.');
  } else if (input.budget_inr - net > 0) {
    suggestions.push(`₹${Math.round(input.budget_inr - net)} left over — you can upgrade a meal or two.`);
  }

  return {
    fits_budget: fits,
    total_eaten_cost_inr: Math.round(net),
    shopping_bill_inr: shopping,
    leftover_staples_inr: Math.max(0, shopping - Math.round(net)),
    budget_inr: input.budget_inr,
    gap_inr: Math.round(gap),
    cost_per_day_inr: Math.round(net / input.duration_days),
    cost_per_meal_inr: Math.round(net / totalMeals / people),
    money_left_inr: Math.round(input.budget_inr - net),
    is_tight: tight,
    warnings,
    suggestions,
  };
}

/** Per-person nutrition totals for one day of the plan. */
export function nutritionForDay(meals: PlannedMeal[], day: number): DailyNutrition {
  const dayMeals = meals.filter((m) => m.day === day);
  const sum = (pick: (m: PlannedMeal) => number) => Math.round(dayMeals.reduce((s, m) => s + pick(m), 0));
  return {
    day,
    kcal: sum((m) => m.nutrition.kcal),
    protein_g: sum((m) => m.nutrition.protein_g),
    carbs_g: sum((m) => m.nutrition.carbs_g),
    fat_g: sum((m) => m.nutrition.fat_g),
    fibre_g: sum((m) => m.nutrition.fibre_g),
    meals_count: dayMeals.length,
  };
}

export function buildDailyNutrition(meals: PlannedMeal[], durationDays: number): DailyNutrition[] {
  return Array.from({ length: durationDays }, (_, i) => nutritionForDay(meals, i + 1));
}

export function buildPrepTips(meals: PlannedMeal[]): string[] {
  const tips: string[] = [];
  const seen = new Set<string>();
  for (const meal of meals) {
    const recipe = RECIPE_MAP[meal.recipe_id];
    if (!recipe?.prep_ahead) continue;
    const key = `${recipe.id}-${meal.day}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tips.push(`Day ${meal.day}: ${recipe.prep_ahead} for ${recipe.name.toLowerCase()}.`);
  }
  // Leftover tip (spec: Leftover planning — phase 2 AI; simple rule here).
  if (meals.some((m) => m.recipe_id === 'dal_rice' || m.recipe_id === 'veg_khichdi')) {
    tips.push('Leftover rice tip: turn extra rice into lemon rice or curd rice tomorrow.');
  }
  return tips;
}
