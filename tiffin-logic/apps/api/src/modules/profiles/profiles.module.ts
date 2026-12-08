import { Module } from '@nestjs/common';
import type { SupabaseRestClient } from '../../common/supabase/index.js';
import { SUPABASE_CLIENT } from '../../config/index.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';
import { InMemoryProfilesRepository, PROFILES_REPOSITORY, SupabaseProfilesRepository } from './repositories/index.js';

@Module({
  controllers: [ProfilesController],
  providers: [
    ProfilesService,
    {
      provide: PROFILES_REPOSITORY,
      inject: [SUPABASE_CLIENT],
      useFactory: (client: SupabaseRestClient | null) =>
        client ? new SupabaseProfilesRepository(client) : new InMemoryProfilesRepository(),
    },
  ],
  exports: [ProfilesService],
})
export class ProfilesModule {}
