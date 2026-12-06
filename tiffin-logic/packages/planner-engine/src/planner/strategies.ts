import { MAX_REPAIR_ROUNDS } from '../constants/index.js';
import { effectivePeople, recipeCostInr, slotTargetsInr } from '../core/cost.js';
import { filterRecipesForSlot } from '../core/filter.js';
import { scoreRecipes } from '../core/scoring.js';
import { RECIPES } from '../data/recipes.js';
import type { MealSlot, PlannedMeal, PlannerInput } from '../types/index.js';
import { isWeekend } from './defaults.js';
import { countRepeats, effectiveRepeatCap, makeMeal, totalNetCost } from './meals.js';

/**
 * Plan-building strategies (spec steps 5–6): the greedy builder, the repair
 * loop that brings an over-budget plan back under, and the upgrade pass that
 * spends an unused budget on better food.
 */

/** Greedy builder (spec step 5 fallback): fill slots by best score. */
export function buildGreedy(input: PlannerInput): PlannedMeal[] {
  const people = effectivePeople(input);
  const targets = slotTargetsInr(input);
  const meals: PlannedMeal[] = [];
  const pickedIngredients = new Set<string>();

  for (let day = 1; day <= input.duration_days; day++) {
    const weekend = isWeekend(input, day);
    const yesterdayBySlot = new Map<MealSlot, string>();
    for (const m of meals.filter((x) => x.day === day - 1)) yesterdayBySlot.set(m.slot, m.recipe_id);
    const todayIds = new Set<string>();

    for (const slot of input.slots) {
      const filtered = filterRecipesForSlot(RECIPES, input, slot, weekend);
      const targetPP = people > 0 ? targets[slot] / people : 0;
      const scored = scoreRecipes(filtered, input, slot, targetPP, pickedIngredients)
        .map((s) => {
          // Variety penalties: same dish yesterday (same slot) or twice today.
          let penalty = 0;
          if (yesterdayBySlot.get(slot) === s.recipe.id) penalty += 25;
          if (todayIds.has(s.recipe.id)) penalty += 20;
          return { ...s, score: s.score - penalty };
        })
        .sort((a, b) => b.score - a.score);

      // Pick best-scoring recipe that still respects the variety limit.
      // If every recipe is at the limit (small pool), pick the least-repeated
      // one so unavoidable repeats spread evenly — validation will flag it.
      const slotCap = effectiveRepeatCap(input, slot, weekend);
      let pick = scored.find((s) => countRepeats(meals, s.recipe.id, slot) < slotCap);
      if (!pick && scored.length > 0) {
        pick = [...scored].sort(
          (a, b) =>
            countRepeats(meals, a.recipe.id, slot) - countRepeats(meals, b.recipe.id, slot) || b.score - a.score,
        )[0];
      }
      if (!pick) continue; // no cookable recipe for this slot — validation will flag it

      meals.push(makeMeal(day, slot, pick.recipe, input));
      todayIds.add(pick.recipe.id);
      for (const ri of pick.recipe.ingredients) pickedIngredients.add(ri.item);
    }
  }
  return meals;
}

/** Alternatives for one meal that keep the slot's variety cap intact. */
function alternativesFor(meal: PlannedMeal, current: PlannedMeal[], input: PlannerInput) {
  const weekend = isWeekend(input, meal.day);
  const others = current.filter((m) => m !== meal);
  const cap = effectiveRepeatCap(input, meal.slot, weekend);
  return filterRecipesForSlot(RECIPES, input, meal.slot, weekend)
    .filter((r) => r.id !== meal.recipe_id)
    .filter((r) => countRepeats(others, r.id, meal.slot) < cap);
}

/**
 * Budget-utilisation upgrade (companion to the repair loop): if the plan
 * comes in far under budget, swap the cheapest meals for better-scoring
 * alternatives that still fit, so the budget buys better food instead of
 * sitting unused. Target: use up to ~90% of the budget.
 */
export function upgradePlan(meals: PlannedMeal[], input: PlannerInput): PlannedMeal[] {
  const people = effectivePeople(input);
  const targets = slotTargetsInr(input);
  let current = [...meals];

  for (let round = 0; round < MAX_REPAIR_ROUNDS; round++) {
    const total = totalNetCost(current, input);
    if (total >= input.budget_inr * 0.9) break;

    const cheapestFirst = [...current].sort((a, b) => a.cost_inr - b.cost_inr);
    let upgraded = false;

    for (const meal of cheapestFirst) {
      const filtered = alternativesFor(meal, current, input);
      if (filtered.length === 0) continue;

      const targetPP = people > 0 ? targets[meal.slot] / people : 0;
      const scored = scoreRecipes(filtered, input, meal.slot, targetPP, new Set());
      // Best-scoring alternative that is pricier than current but keeps us in budget.
      const candidate = scored.find((s) => {
        const newCost = recipeCostInr(s.recipe, people, input.price_overrides);
        return newCost > meal.cost_inr && total - meal.cost_inr + newCost <= input.budget_inr;
      });
      if (!candidate) continue;

      current = current.map((m) => (m === meal ? makeMeal(meal.day, meal.slot, candidate.recipe, input) : m));
      upgraded = true;
      break; // one upgrade per round, then re-check total
    }
    if (!upgraded) break;
  }
  return current;
}

/**
 * Repair loop (spec step 6): if over budget, swap the most expensive meals
 * for cheaper alternatives, up to MAX_REPAIR_ROUNDS rounds.
 */
export function repairPlan(meals: PlannedMeal[], input: PlannerInput): PlannedMeal[] {
  const people = effectivePeople(input);
  let current = [...meals];

  for (let round = 0; round < MAX_REPAIR_ROUNDS; round++) {
    if (totalNetCost(current, input) <= input.budget_inr) break;

    const mostExpensiveFirst = [...current].sort((a, b) => b.cost_inr - a.cost_inr);
    let swapped = false;

    for (const meal of mostExpensiveFirst) {
      const filtered = alternativesFor(meal, current, input);
      if (filtered.length === 0) continue;

      const cost = (r: typeof filtered[number]) => recipeCostInr(r, people, input.price_overrides);
      const cheapest = filtered.sort((a, b) => cost(a) - cost(b))[0];
      if (cost(cheapest) >= meal.cost_inr) continue; // no saving available here

      current = current.map((m) => (m === meal ? makeMeal(meal.day, meal.slot, cheapest, input) : m));
      swapped = true;
      break; // one swap per round, then re-check total
    }
    if (!swapped) break;
  }
  return current;
}
