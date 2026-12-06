import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  type ValidationOptions,
} from 'class-validator';
import type { Appliance, Cuisine, Diet, Goal, MealSlot, Skill } from '@tiffin-logic/planner-engine';
import { APPLIANCES, CUISINES, DIETS, GOALS, MEAL_SLOTS, PLAN_BOUNDS, SKILLS, SPICE_LEVELS } from './plan-enums.js';

/**
 * `{ ingredient_id: grams }` with sane keys and bounded values. Unknown
 * ingredient ids are harmless to the engine (they are never matched), but the
 * shape and size must be bounded so the body cannot be used to bloat storage.
 */
function IsPantryMap(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isPantryMap',
      target: object.constructor,
      propertyName,
      options: {
        message: `pantry must map up to ${PLAN_BOUNDS.maxPantryItems} ingredient ids to grams between 0 and ${PLAN_BOUNDS.maxPantryGrams}`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const entries = Object.entries(value as Record<string, unknown>);
          if (entries.length > PLAN_BOUNDS.maxPantryItems) return false;
          return entries.every(
            ([key, grams]) =>
              /^[a-z0-9_]{1,64}$/.test(key) &&
              typeof grams === 'number' &&
              Number.isFinite(grams) &&
              grams >= 0 &&
              grams <= PLAN_BOUNDS.maxPantryGrams,
          );
        },
      },
    });
}

/** `{ ingredient_id: ₹ per kg }`: the user's own market prices, bounded like the pantry. */
function IsPriceMap(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isPriceMap',
      target: object.constructor,
      propertyName,
      options: {
        message: `price_overrides must map up to ${PLAN_BOUNDS.maxPriceItems} ingredient ids to a price per kg between ₹1 and ₹${PLAN_BOUNDS.maxPricePerKg}`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const entries = Object.entries(value as Record<string, unknown>);
          if (entries.length > PLAN_BOUNDS.maxPriceItems) return false;
          return entries.every(
            ([key, price]) =>
              /^[a-z0-9_]{1,64}$/.test(key) &&
              typeof price === 'number' &&
              Number.isFinite(price) &&
              price >= 1 &&
              price <= PLAN_BOUNDS.maxPricePerKg,
          );
        },
      },
    });
}

/**
 * Planner form input (spec: 10 questions; first 7 required).
 * Mirrors PlannerInput from @tiffin-logic/planner-engine — the engine
 * fills defaults (goal=balanced, child portion=0.6, max repeats=2, city=Ranchi).
 */
export class CreatePlanDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(PLAN_BOUNDS.minBudget)
  @Max(PLAN_BOUNDS.maxBudget)
  budget_inr!: number;

  @IsInt()
  @Min(1)
  @Max(PLAN_BOUNDS.maxDays)
  duration_days!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(MEAL_SLOTS, { each: true })
  slots!: MealSlot[];

  @IsInt()
  @Min(1)
  @Max(PLAN_BOUNDS.maxAdults)
  adults!: number;

  @IsInt()
  @Min(0)
  @Max(PLAN_BOUNDS.maxChildren)
  children!: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1)
  @Max(1)
  child_portion_factor?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(APPLIANCES, { each: true })
  appliances!: Appliance[];

  @IsIn(DIETS)
  diet!: Diet;

  /** Several diets at one table; a dish is allowed when it fits any of them. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(DIETS, { each: true })
  diets?: Diet[];

  @IsOptional()
  @IsIn(GOALS)
  goal?: Goal;

  @IsOptional()
  @IsPantryMap()
  pantry?: Record<string, number>;

  @IsOptional()
  @IsPriceMap()
  price_overrides?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(CUISINES, { each: true })
  cuisines?: Cuisine[];

  @IsOptional()
  @IsIn(SPICE_LEVELS)
  spice_level?: (typeof SPICE_LEVELS)[number];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PLAN_BOUNDS.maxListItems)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  dislikes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PLAN_BOUNDS.maxListItems)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  allergies?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  max_time_weekday_min?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  max_time_weekend_min?: number;

  @IsOptional()
  @IsIn(SKILLS)
  skill?: Skill;

  @IsOptional()
  @IsBoolean()
  packed_lunch?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  max_repeats_per_recipe?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  city?: string;

  /** Share this plan with your household. */
  @IsOptional()
  @IsUUID()
  household_id?: string;

  /** 1-based day numbers that count as weekend. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PLAN_BOUNDS.maxDays)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(PLAN_BOUNDS.maxDays, { each: true })
  weekend_days?: number[];
}
