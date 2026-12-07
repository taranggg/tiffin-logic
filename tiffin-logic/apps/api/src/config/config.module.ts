import { Global, Logger, Module } from '@nestjs/common';
import { SupabaseRestClient } from '../common/supabase/index.js';
import { APP_CONFIG, loadConfig, type AppConfig } from './app-config.js';

/** DI token for the shared Supabase client; `null` when the API runs in memory. */
export const SUPABASE_CLIENT = Symbol('SUPABASE_CLIENT');

/** Log once, at boot, which mode each subsystem is running in. */
export function describeConfig(config: AppConfig, logger = new Logger('Config')): void {
  if (config.supabase) {
    logger.log('Persistence: Supabase Postgres (plans survive restarts)');
    logger.log(
      `Auth: Supabase · signup ${config.allowUnverifiedSignup ? 'pre-confirmed (MVP — no SMTP needed)' : 'requires email verification'}`,
    );
  } else {
    logger.warn(
      'Persistence: in-memory (plans are lost on restart). Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env to persist.',
    );
    logger.warn('Auth: disabled (guest mode only) — accounts need a Supabase project.');
  }
  logger.log(
    config.ai
      ? `AI: ${config.ai.model} (${config.ai.dailyLimit} requests/user/day) — intents validated against engine shortlists`
      : 'AI: deterministic intent parser (no AI_API_KEY set) — same guardrails, no model calls',
  );
  logger.log(
    `Plus: free tier ${config.billing.freeAiDailyLimit} AI/day, ${config.billing.freeSavedPlans} saved plans, ${config.billing.freeMaxDays}-day plans · ` +
      (config.billing.testPayments ? 'TEST payments (checkout grants Plus, no money taken)' : 'payments not configured'),
  );
  if (config.env === 'production' && config.corsOrigins === true) {
    logger.warn('CORS: any origin is allowed. Set CORS_ORIGINS to your web app origin(s) in production.');
  }
}

/**
 * Global configuration: the validated AppConfig and, when Supabase is
 * configured, the one REST client every repository shares.
 */
@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    {
      provide: SUPABASE_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.supabase ? new SupabaseRestClient({ url: config.supabase.url, key: config.supabase.serviceRoleKey }) : null,
    },
  ],
  exports: [APP_CONFIG, SUPABASE_CLIENT],
})
export class ConfigModule {}
