import { Global, Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { APP_CONFIG, SUPABASE_CLIENT, type AppConfig } from '../../config/index.js';
import { AuthController } from './auth.controller.js';
import { AUTH_SERVICE } from './auth.types.js';
import { OptionalAuthGuard, RequireAuthGuard } from './guards/auth.guards.js';
import { SupabaseAuthService } from './supabase-auth.service.js';

/**
 * Accounts. Global, because every feature module guards its routes with
 * OptionalAuthGuard / RequireAuthGuard and those need AUTH_SERVICE in scope.
 */
@Global()
@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_SERVICE,
      inject: [APP_CONFIG, SUPABASE_CLIENT],
      useFactory: (config: AppConfig, client: SupabaseRestClient | null) =>
        client ? new SupabaseAuthService(client, { allowUnverifiedSignup: config.allowUnverifiedSignup }) : null,
    },
    OptionalAuthGuard,
    RequireAuthGuard,
  ],
  exports: [AUTH_SERVICE, OptionalAuthGuard, RequireAuthGuard],
})
export class AuthModule {}
