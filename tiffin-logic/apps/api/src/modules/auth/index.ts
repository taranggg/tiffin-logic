export { AuthModule } from './auth.module.js';
export { AUTH_SERVICE, type AuthUser, type AuthSession, type AuthedRequest, type VerificationRequired } from './auth.types.js';
export { SupabaseAuthService, type SupabaseAuthOptions } from './supabase-auth.service.js';
export { OptionalAuthGuard, RequireAuthGuard, bearerToken } from './guards/auth.guards.js';
export { SendOtpDto, VerifyOtpDto } from './dto/auth.dto.js';
export { CurrentUser } from './decorators/current-user.decorator.js';
