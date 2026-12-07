import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { SUPABASE_CLIENT } from '../../config/index.js';
import { BillingModule } from '../billing/billing.module.js';
import { HouseholdsController } from './households.controller.js';
import { HouseholdsService } from './households.service.js';
import {
  HOUSEHOLDS_REPOSITORY,
  InMemoryHouseholdsRepository,
  SupabaseHouseholdsRepository,
} from './repositories/index.js';

@Module({
  imports: [BillingModule],
  controllers: [HouseholdsController],
  providers: [
    HouseholdsService,
    {
      provide: HOUSEHOLDS_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabaseHouseholdsRepository(client) : new InMemoryHouseholdsRepository(),
    },
  ],
  exports: [HouseholdsService],
})
export class HouseholdsModule {}
