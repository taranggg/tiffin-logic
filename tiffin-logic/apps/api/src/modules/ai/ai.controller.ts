import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MinLength } from 'class-validator';
import { CurrentUser, RequireAuthGuard } from '../auth/auth.guard.js';
import type { AuthUser } from '../auth/supabase-auth.service.js';
import { AiService } from './ai.service.js';

export class ChatDto {
  @IsString()
  plan_id!: string;

  @IsString()
  @MinLength(1, { message: 'Say what you would like changed.' })
  message!: string;
}

export class FridgeDto {
  @IsString()
  plan_id!: string;

  @IsOptional()
  @IsString()
  text?: string;

  /** Accepted so the app can send one; a vision model is required to read it. */
  @IsOptional()
  @IsString()
  image_base64?: string;
}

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

  /** Chat edit: change the week in words. */
  @Post('chat')
  @HttpCode(200)
  chat(@CurrentUser() user: AuthUser, @Body() dto: ChatDto) {
    return this.ai.chat(user, dto.plan_id, dto.message);
  }

  /** Fridge/pantry: "paneer, rice, dal" — those get used before buying more. */
  @Post('fridge')
  @HttpCode(200)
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
