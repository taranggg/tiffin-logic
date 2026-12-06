import { Injectable, NotFoundException } from '@nestjs/common';
import {
  INGREDIENT_MAP,
  RECIPES,
  RECIPE_MAP,
  recipeCostPerPersonInr,
  recipeNutritionPerServing,
  type Recipe,
} from '@tiffin-logic/planner-engine';
import type { ListRecipesQuery } from './dto/list-recipes.query.js';

/** List view: a recipe plus the numbers a picker needs (cost, protein). */
export interface RecipeSummary extends Recipe {
  cost_per_person_inr: number;
  nutrition_per_serving: ReturnType<typeof recipeNutritionPerServing>;
}

export interface RecipeDetail extends RecipeSummary {
  ingredient_details: Array<{
    item: string;
    name: string;
    grams: number;
    price_per_kg_inr: number;
  }>;
}

@Injectable()
export class RecipesService {
  private summarise(recipe: Recipe): RecipeSummary {
    return {
      ...recipe,
      cost_per_person_inr: Math.round(recipeCostPerPersonInr(recipe)),
      nutrition_per_serving: recipeNutritionPerServing(recipe),
    };
  }

  /**
   * GET /recipes — approved recipes, optionally filtered.
   * Used by the swap picker and browse lists, so every item carries its cost:
   * the app must never calculate a price itself (spec: engine owns the maths).
   */
  findAll(query: ListRecipesQuery = {}): RecipeSummary[] {
    return RECIPES.filter((r) => {
      if (r.status !== 'approved') return false;
      if (query.diet && r.diet !== query.diet) return false;
      if (query.slot && !r.meal_type.includes(query.slot)) return false;
      if (query.appliance && !r.appliances.includes(query.appliance)) return false;
      return true;
    }).map((r) => this.summarise(r));
  }

  /** GET /recipes/:id — recipe page data: ingredients with prices, cost, nutrition. */
  findOne(id: string): RecipeDetail {
    const recipe = RECIPE_MAP[id];
    // Drafts and hidden recipes are admin-only: they must not be reachable by id either.
    if (!recipe || recipe.status !== 'approved') throw new NotFoundException(`Recipe not found: ${id}`);
    return {
      ...this.summarise(recipe),
      ingredient_details: recipe.ingredients.map((ri) => ({
        item: ri.item,
        name: INGREDIENT_MAP[ri.item]?.name ?? ri.item,
        grams: ri.grams,
        price_per_kg_inr: INGREDIENT_MAP[ri.item]?.price_per_kg_inr ?? 0,
      })),
    };
  }
}
