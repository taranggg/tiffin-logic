import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, RequireAuthGuard, type AuthUser } from '../auth/index.js';
import { AiService } from './ai.service.js';
import { ChatDto, FridgeDto } from './dto/ai.dto.js';

/** Burst protection on top of the per-user daily quota enforced in AiService. */
const AI_BURST_LIMIT = { default: { limit: 20, ttl: 60_000 } };

/**
 * Phase 2 AI surface. Every route requires an account: AI calls cost money and
 * are metered per user, so there is no guest tier.
 *
 * The AI only *chooses*; the engine computes. See ai.service.ts for the
 * validation that makes that true.
 */
@Controller('ai')
@UseGuards(RequireAuthGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** The assistant: change the week, or anything else in the app, in words. */
  @Post('chat')
  @HttpCode(200)
  @Throttle(AI_BURST_LIMIT)
  chat(@CurrentUser() user: AuthUser, @Body() dto: ChatDto) {
    return this.ai.chat(user, dto.plan_id ?? null, dto.message, dto.context ?? {});
  }

  /** Fridge/pantry: "paneer, rice, dal" — those get used before buying more. */
  @Post('fridge')
  @HttpCode(200)
  @Throttle(AI_BURST_LIMIT)
  fridge(@CurrentUser() user: AuthUser, @Body() dto: FridgeDto) {
    return this.ai.fridge(user, dto.plan_id, { text: dto.text, image_base64: dto.image_base64 });
  }

  @Get('usage')
  usage(@CurrentUser() user: AuthUser) {
    return this.ai.usage(user);
  }

  /** Transcript for a plan (owner or household member). */
  @Get('plans/:planId/messages')
  messages(@CurrentUser() user: AuthUser, @Param('planId') planId: string) {
    return this.ai.history(user, planId);
  }
}
