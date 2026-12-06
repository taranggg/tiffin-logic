import { IsIn, IsInt, IsString, Min } from 'class-validator';

/** Swap one meal (spec: Swap a meal) — engine recalculates cost + nutrition. */
export class SwapMealDto {
  @IsInt()
  @Min(1)
  day!: number;

  @IsIn(['breakfast', 'lunch', 'evening_snack', 'dinner'])
  slot!: string;

  @IsString()
  recipe_id!: string;
}
