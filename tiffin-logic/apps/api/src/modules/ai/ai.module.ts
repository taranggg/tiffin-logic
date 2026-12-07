import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { APP_CONFIG, SUPABASE_CLIENT, type AppConfig } from '../../config/index.js';
import { BillingModule } from '../billing/billing.module.js';
import { PantryModule } from '../pantry/pantry.module.js';
import { PlansModule } from '../plans/plans.module.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { ModelProvider, RulesProvider } from './providers/index.js';
import { AI_PROVIDER, AI_REPOSITORY, InMemoryAiRepository, SupabaseAiRepository } from './repositories/index.js';

@Module({
  imports: [PlansModule, BillingModule, PantryModule],
  controllers: [AiController],
  providers: [
    AiService,
    {
      provide: AI_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabaseAiRepository(client) : new InMemoryAiRepository(),
    },
    {
      provide: AI_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.ai
          ? new ModelProvider({ apiKey: config.ai.apiKey, baseUrl: config.ai.baseUrl, model: config.ai.model })
          : new RulesProvider(),
    },
  ],
})
export class AiModule {}
