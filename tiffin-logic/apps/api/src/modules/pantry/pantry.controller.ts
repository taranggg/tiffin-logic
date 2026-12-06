import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import type { AuthUser } from '../auth/supabase-auth.service.js';
import { CurrentUser, RequireAuthGuard } from '../auth/auth.guard.js';
import { PantryService } from './pantry.service.js';
import { ParsePantryDto, ReplacePantryDto } from './dto/pantry.dto.js';

/**
 * The pantry belongs to a person, so every route needs an account. The planner
 * itself stays guest-friendly; guests keep their pantry in app memory until
 * they sign in, then it moves here.
 */
@Controller('pantry')
@UseGuards(RequireAuthGuard)
export class PantryController {
  constructor(private readonly pantry: PantryService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.pantry.list(user.id);
  }

  /** Save the whole pantry — the app sends exactly what the screen shows. */
  @Put()
  replace(@Body() dto: ReplacePantryDto, @CurrentUser() user: AuthUser) {
    return this.pantry.replace(user.id, dto);
  }

  /** "1 kg rice, paneer, dal" → matched ingredients, so voice entry needs no model. */
  @Post('parse')
  @HttpCode(200)
  parse(@Body() dto: ParsePantryDto) {
    return this.pantry.parse(dto.text);
  }

  @Delete(':ingredientId')
  @HttpCode(204)
  async remove(@Param('ingredientId') ingredientId: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.pantry.remove(user.id, ingredientId);
  }
}
