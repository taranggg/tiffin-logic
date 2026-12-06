import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Planner form input (spec: 10 questions; first 7 required).
 * Mirrors PlannerInput from @tiffin-logic/planner-engine — the engine
 * fills defaults (goal=balanced, child portion=0.6, max repeats=2, city=Ranchi).
 */
export class CreatePlanDto {
  @IsNumber()
  @Min(1)
  budget_inr!: number;

  @IsInt()
  @Min(1)
  @Max(31)
  duration_days!: number;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(['breakfast', 'lunch', 'evening_snack', 'dinner'], { each: true })
  slots!: string[];

  @IsInt()
  @Min(1)
  adults!: number;

  @IsInt()
  @Min(0)
  children!: number;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(1)
  child_portion_factor?: number;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(
    ['stove', 'pressure_cooker', 'microwave', 'airfryer', 'oven', 'mixer', 'toaster', 'kettle'],
    { each: true },
  )
  appliances!: string[];

  @IsIn(['veg', 'egg', 'nonveg', 'jain', 'vegan'])
  diet!: string;

  @IsOptional()
  @IsIn(['balanced', 'high_protein', 'weight_loss', 'muscle_gain', 'diabetic_friendly'])
  goal?: string;

  @IsOptional()
  @IsObject()
  pantry?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @IsIn(
    ['north_indian', 'south_indian', 'bengali', 'gujarati', 'maharashtrian', 'punjabi', 'street_food', 'pan_indian'],
    { each: true },
  )
  cuisines?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dislikes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allergies?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  max_time_weekday_min?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  max_time_weekend_min?: number;

  @IsOptional()
  @IsIn(['easy', 'comfortable', 'expert'])
  skill?: string;

  @IsOptional()
  @IsIn([true, false])
  packed_lunch?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  max_repeats_per_recipe?: number;

  @IsOptional()
  @IsString()
  city?: string;

  /** Share this plan with your household (uuid). */
  @IsOptional()
  @IsString()
  household_id?: string;

  @IsOptional()
  @ValidateIf((o) => o.weekend_days !== undefined)
  @IsArray()
  @IsInt({ each: true })
  weekend_days?: number[];
}
