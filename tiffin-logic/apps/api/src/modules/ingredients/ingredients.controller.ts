import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { INGREDIENT_MAP, INGREDIENTS } from '@tiffin-logic/planner-engine';

@Controller('ingredients')
export class IngredientsController {
  /** Price + IFCT table (Ranchi seed). Admin updates monthly; user corrections after review. */
  @Get()
  findAll() {
    return INGREDIENTS;
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const ingredient = INGREDIENT_MAP[id];
    if (!ingredient) throw new NotFoundException(`Ingredient not found: ${id}`);
    return ingredient;
  }
}
