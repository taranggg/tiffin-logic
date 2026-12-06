import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { SUPABASE_CLIENT } from '../../config/index.js';
import { PantryController } from './pantry.controller.js';
import { PantryService } from './pantry.service.js';
import { InMemoryPantryRepository, PANTRY_REPOSITORY, SupabasePantryRepository } from './repositories/index.js';

@Module({
  controllers: [PantryController],
  providers: [
    PantryService,
    {
      provide: PANTRY_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabasePantryRepository(client) : new InMemoryPantryRepository(),
    },
  ],
  exports: [PantryService],
})
export class PantryModule {}
