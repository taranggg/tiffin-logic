import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, RequireAuthGuard, type AuthUser } from '../auth/index.js';
import { BillingService } from './billing.service.js';
import { CheckoutDto } from './dto/checkout.dto.js';

const CHECKOUT_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Prices and the Plus feature list — public, so the upgrade screen works signed out. */
  @Get('plans')
  plans() {
    return this.billing.catalog();
  }

  /** This account's tier, unlocked features and limits. */
  @Get('me')
  @UseGuards(RequireAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.billing.entitlements(user.id);
  }

  @Post('checkout')
  @HttpCode(200)
  @UseGuards(RequireAuthGuard)
  @Throttle(CHECKOUT_LIMIT)
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CheckoutDto) {
    return this.billing.checkout(user.id, dto.period);
  }

  @Post('cancel')
  @HttpCode(200)
  @UseGuards(RequireAuthGuard)
  @Throttle(CHECKOUT_LIMIT)
  cancel(@CurrentUser() user: AuthUser) {
    return this.billing.cancel(user.id);
  }
}
