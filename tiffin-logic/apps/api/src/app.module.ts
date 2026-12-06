import { Logger, Module } from '@nestjs/common';
import { AiController } from './ai/ai.controller.js';
import { AI_PROVIDER, AI_REPOSITORY } from './ai/ai.repository.js';
import { AiService } from './ai/ai.service.js';
import { InMemoryAiRepository } from './ai/in-memory-ai.repository.js';
import { ModelProvider } from './ai/model.provider.js';
import { RulesProvider } from './ai/rules.provider.js';
import { SupabaseAiRepository } from './ai/supabase-ai.repository.js';
import { AuthController } from './auth/auth.controller.js';
import { AUTH_SERVICE, OptionalAuthGuard, RequireAuthGuard } from './auth/auth.guard.js';
import { SupabaseAuthService } from './auth/supabase-auth.service.js';
import { APP_CONFIG, loadConfig } from './config/app-config.js';
import { HouseholdsController } from './households/households.controller.js';
import { InMemoryHouseholdsRepository } from './households/in-memory-households.repository.js';
import { HOUSEHOLDS_REPOSITORY } from './households/households.repository.js';
import { HouseholdsService } from './households/households.service.js';
import { SupabaseHouseholdsRepository } from './households/supabase-households.repository.js';
import { HealthController } from './health/health.controller.js';
import { IngredientsController } from './ingredients/ingredients.controller.js';
import { InMemoryPantryRepository } from './pantry/in-memory-pantry.repository.js';
import { PantryController } from './pantry/pantry.controller.js';
import { PANTRY_REPOSITORY } from './pantry/pantry.repository.js';
import { PantryService } from './pantry/pantry.service.js';
import { SupabasePantryRepository } from './pantry/supabase-pantry.repository.js';
import { InMemoryPlansRepository } from './plans/in-memory-plans.repository.js';
import { PlansController } from './plans/plans.controller.js';
import { PLANS_REPOSITORY } from './plans/plans.repository.js';
import { PlansService } from './plans/plans.service.js';
import { SupabasePlansRepository } from './plans/supabase-plans.repository.js';
import { RecipesController } from './recipes/recipes.controller.js';
import { RecipesService } from './recipes/recipes.service.js';

const config = loadConfig();
const logger = new Logger('AppModule');

if (config.supabase) {
  logger.log('Persistence: Supabase Postgres (plans survive restarts)');
} else {
  logger.warn(
    'Persistence: in-memory (plans are lost on restart). ' +
      'Set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env to persist.',
  );
}

if (config.supabase) {
  logger.log(
    `Auth: Supabase · signup ${config.allowUnverifiedSignup ? 'pre-confirmed (MVP — no SMTP needed)' : 'requires email verification'}`,
  );
} else {
  logger.warn('Auth: disabled (guest mode only) — accounts need a Supabase project.');
}

logger.log(
  config.ai
    ? `AI: ${config.ai.model} (${config.ai.dailyLimit} requests/user/day) — intents validated against engine shortlists`
    : 'AI: deterministic intent parser (no AI_API_KEY set) — same guardrails, no model calls',
);

@Module({
  controllers: [
    HealthController,
    PlansController,
    RecipesController,
    IngredientsController,
    AuthController,
    HouseholdsController,
    AiController,
    PantryController,
  ],
  providers: [
    PlansService,
    RecipesService,
    HouseholdsService,
    AiService,
    PantryService,
    { provide: APP_CONFIG, useValue: config },
    {
      provide: AI_REPOSITORY,
      useFactory: () =>
        config.supabase
          ? new SupabaseAiRepository({ url: config.supabase.url, key: config.supabase.serviceRoleKey })
          : new InMemoryAiRepository(),
    },
    {
      provide: AI_PROVIDER,
      useFactory: () =>
        config.ai
          ? new ModelProvider({
              apiKey: config.ai.apiKey,
              baseUrl: config.ai.baseUrl,
              model: config.ai.model,
            })
          : new RulesProvider(),
    },
    {
      provide: HOUSEHOLDS_REPOSITORY,
      useFactory: () =>
        config.supabase
          ? new SupabaseHouseholdsRepository({
              url: config.supabase.url,
              key: config.supabase.serviceRoleKey,
            })
          : new InMemoryHouseholdsRepository(),
    },
    {
      provide: PANTRY_REPOSITORY,
      useFactory: () =>
        config.supabase
          ? new SupabasePantryRepository({ url: config.supabase.url, key: config.supabase.serviceRoleKey })
          : new InMemoryPantryRepository(),
    },
    OptionalAuthGuard,
    RequireAuthGuard,
    {
      provide: AUTH_SERVICE,
      useFactory: () =>
        config.supabase
          ? new SupabaseAuthService({
              url: config.supabase.url,
              serviceRoleKey: config.supabase.serviceRoleKey,
              allowUnverifiedSignup: config.allowUnverifiedSignup,
            })
          : null,
    },
    {
      provide: PLANS_REPOSITORY,
      useFactory: () =>
        config.supabase
          ? new SupabasePlansRepository({
              url: config.supabase.url,
              key: config.supabase.serviceRoleKey,
            })
          : new InMemoryPlansRepository(),
    },
  ],
})
export class AppModule {}
