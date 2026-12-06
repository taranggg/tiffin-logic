import { Body, Controller, Get, HttpCode, Inject, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AUTH_SERVICE, type AuthUser } from './auth.types.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { RefreshDto, SignInDto, SignUpDto } from './dto/auth.dto.js';
import { RequireAuthGuard } from './guards/auth.guards.js';
import { SupabaseAuthService } from './supabase-auth.service.js';

/** Credential endpoints get a much tighter per-IP limit than the rest of the API. */
const CREDENTIAL_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(@Inject(AUTH_SERVICE) private readonly auth: SupabaseAuthService | null) {}

  private service(): SupabaseAuthService {
    if (!this.auth) {
      throw new ServiceUnavailableException(
        'Accounts are not configured on this server. You can still build plans as a guest.',
      );
    }
    return this.auth;
  }

  @Post('signup')
  @Throttle(CREDENTIAL_LIMIT)
  signUp(@Body() dto: SignUpDto) {
    return this.service().signUp(dto.email, dto.password);
  }

  @Post('signin')
  @HttpCode(200)
  @Throttle(CREDENTIAL_LIMIT)
  signIn(@Body() dto: SignInDto) {
    return this.service().signIn(dto.email, dto.password);
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle(CREDENTIAL_LIMIT)
  refresh(@Body() dto: RefreshDto) {
    return this.service().refresh(dto.refresh_token);
  }

  @Get('me')
  @UseGuards(RequireAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
