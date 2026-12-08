import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Appliance, Cuisine, Diet, Goal, MealSlot, Skill } from '@tiffin-logic/planner-engine';
import {
  APPLIANCES,
  CUISINES,
  DIETS,
  GOALS,
  MEAL_SLOTS,
  PLAN_BOUNDS,
  SKILLS,
  SPICE_LEVELS,
} from '../../plans/index.js';

export const LANGUAGES = ['en', 'hi'] as const;

/** Trim, collapse inner whitespace; an empty string becomes undefined (= "not given"). */
const tidy = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const t = value.trim().replace(/\s+/g, ' ');
  return t === '' ? undefined : t;
};

/** Lower-case and de-duplicate a list of ingredient ids. */
const idList = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v)))] : value;

const INGREDIENT_ID = /^[a-z0-9_]{1,64}$/;

/**
 * The whole profile, sent by the account-setup screen (and by "Edit profile").
 * PUT semantics: what is sent is what is stored. Bounds match the planner's,
 * so anything saved here can be turned into a valid plan request.
 */
export class SaveProfileDto {
  @Transform(tidy)
  @IsString()
  @MinLength(1, { message: 'Tell us what to call you.' })
  @MaxLength(80, { message: 'Keep your name under 80 characters.' })
  full_name!: string;

  /** Optional. Digits with an optional leading +, spaces and dashes allowed. */
  @IsOptional()
  @Transform(tidy)
  @IsString()
  @Matches(/^\+?[0-9][0-9 -]{6,18}[0-9]$/, { message: 'Enter a phone number like +91 98765 43210.' })
  phone?: string;

  @Transform(tidy)
  @IsString()
  @MinLength(1, { message: 'Tell us your city.' })
  @MaxLength(60)
  city!: string;

  @IsOptional()
  @Transform(tidy)
  @IsString()
  @MaxLength(60)
  region?: string;

  @IsIn(LANGUAGES)
  language!: (typeof LANGUAGES)[number];

  @IsInt()
  @Min(1, { message: 'At least one adult eats these meals.' })
  @Max(PLAN_BOUNDS.maxAdults)
  adults!: number;

  @IsInt()
  @Min(0)
  @Max(PLAN_BOUNDS.maxChildren)
  children!: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'Pick at least one way you eat.' })
  @ArrayUnique()
  @IsIn(DIETS, { each: true })
  diets!: Diet[];

  /** Ingredient ids (e.g. "peanuts"); the planner leaves these out. */
  @Transform(idList)
  @IsArray()
  @ArrayMaxSize(PLAN_BOUNDS.maxListItems)
  @IsString({ each: true })
  @Matches(INGREDIENT_ID, { each: true, message: 'Allergies must be ingredient ids like "peanuts".' })
  allergies!: string[];

  /** Ingredient ids (e.g. "peanuts"); the planner leaves these out. */
  @Transform(idList)
  @IsArray()
  @ArrayMaxSize(PLAN_BOUNDS.maxListItems)
  @IsString({ each: true })
  @Matches(INGREDIENT_ID, { each: true, message: 'Dislikes must be ingredient ids like "peanuts".' })
  dislikes!: string[];

  @IsArray()
  @ArrayMinSize(1, { message: 'Pick at least one thing you cook with.' })
  @ArrayUnique()
  @IsIn(APPLIANCES, { each: true })
  appliances!: Appliance[];

  @IsArray()
  @ArrayUnique()
  @IsIn(CUISINES, { each: true })
  cuisines!: Cuisine[];

  @IsIn(SPICE_LEVELS)
  spice_level!: (typeof SPICE_LEVELS)[number];

  @IsIn(SKILLS)
  skill!: Skill;

  @IsIn(GOALS)
  goal!: Goal;

  @IsArray()
  @ArrayMinSize(1, { message: 'Pick at least one meal.' })
  @ArrayUnique()
  @IsIn(MEAL_SLOTS, { each: true })
  slots!: MealSlot[];

  /** Usual spend for a week; the planner starts from it. */
  @IsOptional()
  @IsInt()
  @Min(100, { message: 'The smallest weekly budget is ₹100.' })
  @Max(PLAN_BOUNDS.maxBudget)
  weekly_budget_inr?: number;
}
