import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { CurrentUser, RequireAuthGuard, type AuthUser } from '../auth/index.js';
import { SaveProfileDto } from './dto/profile.dto.js';
import { ProfilesService } from './profiles.service.js';

/**
 * The account's profile: name, household, diet, kitchen and tastes. Filled in
 * once at account setup; the planner starts every new week from it.
 */
@Controller('profile')
@UseGuards(RequireAuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  /** The saved profile, or defaults with `onboarded: false` when setup has not been done. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.profiles.get(user);
  }

  /** Save the whole profile (the app sends every field it shows). */
  @Put()
  save(@Body() dto: SaveProfileDto, @CurrentUser() user: AuthUser) {
    return this.profiles.save(user, dto);
  }
}
