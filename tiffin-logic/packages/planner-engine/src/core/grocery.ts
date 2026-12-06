import { INGREDIENT_MAP } from '../data/ingredients.js';
import type { GroceryItem, PlannedMeal, PlannerInput } from '../types/index.js';
import { RECIPE_MAP } from '../data/recipes.js';
import { pricePerKgInr } from './cost.js';

/**
 * Grocery list (spec): one combined list for the whole plan, grouped by shop
 * section, rounded UP to real pack sizes. Shopping cost can be slightly
 * higher than the sum of recipe costs — the plan shows both numbers:
 * "Cost of food eaten ₹910, shopping bill ₹975, ₹65 of staples left over."
 * Pantry items count as ₹0 until used up.
 */

export function buildGroceryList(meals: PlannedMeal[], input: PlannerInput): GroceryItem[] {
  const needed = new Map<string, number>(); // ingredient id -> grams eaten

  for (const meal of meals) {
    const recipe = RECIPE_MAP[meal.recipe_id];
    if (!recipe) continue;
    for (const ri of recipe.ingredients) {
      needed.set(ri.item, (needed.get(ri.item) ?? 0) + ri.grams * meal.servings);
    }
  }

  const items: GroceryItem[] = [];
  for (const [ingredientId, qtyNeeded] of needed.entries()) {
    const ing = INGREDIENT_MAP[ingredientId];
    if (!ing) continue;

    const fromPantry = Math.min(qtyNeeded, input.pantry?.[ingredientId] ?? 0);
    const toBuy = qtyNeeded - fromPantry;

    // Greedy pack fill: repeatedly take the largest pack that still fits the
    // remaining need; if none fits, take the smallest pack (round up).
    // This minimises leftover while never buying less than needed.
    // Pack sizes must be positive: a 0 g "pack" would never reduce the need and
    // loop forever. An ingredient with no usable pack size is bought loose.
    const packsDesc = ing.pack_sizes_g.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => b - a);
    if (packsDesc.length === 0) packsDesc.push(Math.max(1, Math.ceil(toBuy)));
    const smallest = packsDesc[packsDesc.length - 1];
    let remaining = toBuy;
    let packs = 0;
    let bought = 0;
    let largestPack = smallest;
    while (remaining > 0) {
      const fitting = packsDesc.find((p) => p <= remaining);
      const pack = fitting ?? smallest;
      packs += 1;
      bought += pack;
      remaining -= pack;
      largestPack = Math.max(largestPack, pack);
    }

    items.push({
      ingredient_id: ingredientId,
      name: ing.name,
      shop_section: ing.shop_section,
      qty_needed_g: Math.round(qtyNeeded),
      qty_from_pantry_g: Math.round(fromPantry),
      qty_to_buy_g: Math.round(bought),
      packs,
      pack_size_g: largestPack,
      cost_inr: Math.round((bought / 1000) * pricePerKgInr(ingredientId, input.price_overrides)),
      price_per_kg_inr: pricePerKgInr(ingredientId, input.price_overrides),
      own_price: pricePerKgInr(ingredientId, input.price_overrides) !== ing.price_per_kg_inr,
    });
  }

  // Group order for display: by shop section, then name.
  return items.sort((a, b) => a.shop_section.localeCompare(b.shop_section) || a.name.localeCompare(b.name));
}
