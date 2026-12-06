import { IsIn, IsOptional } from 'class-validator';
import { ALL_APPLIANCES, type Appliance, type Diet, type MealSlot } from '@tiffin-logic/planner-engine';
import { DIETS, MEAL_SLOTS } from '../../plans/dto/plan-enums.js';

/** GET /recipes?diet=veg&slot=dinner&appliance=stove — every filter optional. */
export class ListRecipesQuery {
  @IsOptional()
  @IsIn(DIETS)
  diet?: Diet;

  @IsOptional()
  @IsIn(MEAL_SLOTS)
  slot?: MealSlot;

  @IsOptional()
  @IsIn(ALL_APPLIANCES)
  appliance?: Appliance;
}
