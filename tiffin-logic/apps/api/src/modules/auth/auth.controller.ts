import { Body, Controller, Get, Inject, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, RequireAuthGuard } from './auth.guard.js';
import { AUTH_SERVICE } from './auth.guard.js';
import { SupabaseAuthService, type AuthUser } from './supabase-auth.service.js';

export class SignUpDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters for your password.' })
  @MaxLength(72)
  password!: string;
}

export class SignInDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}

export class RefreshDto {
  @IsString()
  refresh_token!: string;
}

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
  signUp(@Body() dto: SignUpDto) {
    return this.service().signUp(dto.email.trim().toLowerCase(), dto.password);
  }

  @Post('signin')
  signIn(@Body() dto: SignInDto) {
    return this.service().signIn(dto.email.trim().toLowerCase(), dto.password);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.service().refresh(dto.refresh_token);
  }

  @Get('me')
  @UseGuards(RequireAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
