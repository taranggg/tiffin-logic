import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, RequireAuthGuard, type AuthUser } from '../auth/index.js';
import { InviteDto } from './dto/invite.dto.js';
import { HouseholdsService } from './households.service.js';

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

  /** The owner withdraws an invite, or the invitee declines it. */
  @Delete('invites/:id')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    await this.households.revokeInvite(user, id);
  }

  @Delete('members/:userId')
  @HttpCode(204)
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param('userId', new ParseUUIDPipe()) memberId: string,
  ): Promise<void> {
    await this.households.removeMember(user, memberId);
  }
}
