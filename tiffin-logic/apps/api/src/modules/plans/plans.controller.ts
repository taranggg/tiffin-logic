import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, OptionalAuthGuard, RequireAuthGuard, type AuthUser } from '../auth/index.js';
import { ClaimPlansDto, CreatePlanDto, SwapMealDto } from './dto/index.js';
import { PlansService } from './plans.service.js';

@Controller('plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  /**
   * Build a plan. Signing in is optional (guest mode is a spec requirement) —
   * when a token is present the plan is saved to that account and shows up in
   * their history.
   */
  @Post()
  @UseGuards(OptionalAuthGuard)
  // Building a plan is the most CPU-heavy route; keep one client from hogging it.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  create(@Body() dto: CreatePlanDto, @CurrentUser() user?: AuthUser) {
    return this.plansService.create(dto, user?.id ?? null);
  }

  /**
   * Keep the week you built as a guest. The app calls this right after sign-in
   * with the ids it remembered; plans owned by anyone else are left alone.
   */
  @Post('claim')
  @HttpCode(200)
  @UseGuards(RequireAuthGuard)
  claim(@Body() dto: ClaimPlansDto, @CurrentUser() user: AuthUser) {
    return this.plansService.claim(dto, user.id);
  }

  /** Your plan history. Requires an account — a guest has nothing to list. */
  @Get()
  @UseGuards(RequireAuthGuard)
  findAll(@CurrentUser() user: AuthUser) {
    return this.plansService.findAll(user.id);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  findOne(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.plansService.findOne(id, user?.id ?? null);
  }

  /** Swap one meal — cost and nutrition update instantly. */
  @Post(':id/swap')
  @HttpCode(200)
  @UseGuards(OptionalAuthGuard)
  swap(@Param('id') id: string, @Body() dto: SwapMealDto, @CurrentUser() user?: AuthUser) {
    return this.plansService.swap(id, dto, user?.id ?? null);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(OptionalAuthGuard)
  async remove(@Param('id') id: string, @CurrentUser() user?: AuthUser): Promise<void> {
    await this.plansService.remove(id, user?.id ?? null);
  }
}
