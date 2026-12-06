import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { IsEmail } from 'class-validator';
import { CurrentUser, RequireAuthGuard } from '../auth/auth.guard.js';
import type { AuthUser } from '../auth/supabase-auth.service.js';
import { HouseholdsService } from './households.service.js';

export class InviteDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  email!: string;
}

/**
 * Households: one family, one shared plan.
 * Every route requires an account — sharing is the whole point, so there is no
 * guest version of it.
 */
@Controller('households')
@UseGuards(RequireAuthGuard)
export class HouseholdsController {
  constructor(private readonly households: HouseholdsService) {}

  /** Mine, having accepted any pending invite addressed to my email. Null if none. */
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.households.mine(user);
  }

  @Post()
  create(@CurrentUser() user: AuthUser) {
    return this.households.createOrGet(user);
  }

  @Post('invites')
  invite(@CurrentUser() user: AuthUser, @Body() dto: InviteDto) {
    return this.households.invite(user, dto.email);
  }

  /** Leave the household; the owner dissolves it for everyone. */
  @Delete('mine')
  @HttpCode(204)
  async leave(@CurrentUser() user: AuthUser): Promise<void> {
    await this.households.leave(user);
  }

  @Delete('invites/:id')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.households.revokeInvite(user, id);
  }

  @Delete('members/:userId')
  @HttpCode(204)
  async removeMember(@CurrentUser() user: AuthUser, @Param('userId') memberId: string): Promise<void> {
    await this.households.removeMember(user, memberId);
  }
}
