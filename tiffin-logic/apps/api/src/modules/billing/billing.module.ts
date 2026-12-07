import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { SUPABASE_CLIENT } from '../../config/index.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import {
  InMemorySubscriptionsRepository,
  SUBSCRIPTIONS_REPOSITORY,
  SupabaseSubscriptionsRepository,
} from './repositories/index.js';

@Module({
  controllers: [BillingController],
  providers: [
    BillingService,
    {
      provide: SUBSCRIPTIONS_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabaseSubscriptionsRepository(client) : new InMemorySubscriptionsRepository(),
    },
  ],
  exports: [BillingService],
})
export class BillingModule {}
