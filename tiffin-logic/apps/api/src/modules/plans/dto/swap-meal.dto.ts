import { IsIn, IsInt, IsString, Max, MaxLength, Min } from 'class-validator';
import type { MealSlot } from '@tiffin-logic/planner-engine';
import { MEAL_SLOTS, PLAN_BOUNDS } from './plan-enums.js';

/** Swap one meal (spec: Swap a meal) — engine recalculates cost + nutrition. */
export class SwapMealDto {
  @IsInt()
  @Min(1)
  @Max(PLAN_BOUNDS.maxDays)
  day!: number;

  @IsIn(MEAL_SLOTS)
  slot!: MealSlot;

  @IsString()
  @MaxLength(80)
  recipe_id!: string;
}
