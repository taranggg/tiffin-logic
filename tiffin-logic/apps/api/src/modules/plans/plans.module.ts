import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { SUPABASE_CLIENT } from '../../config/index.js';
import { BillingModule } from '../billing/billing.module.js';
import { HouseholdsModule } from '../households/households.module.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';
import { InMemoryPlansRepository, PLANS_REPOSITORY, SupabasePlansRepository } from './repositories/index.js';

@Module({
  imports: [HouseholdsModule, BillingModule],
  controllers: [PlansController],
  providers: [
    PlansService,
    {
      provide: PLANS_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabasePlansRepository(client) : new InMemoryPlansRepository(),
    },
  ],
  exports: [PlansService],
})
export class PlansModule {}
