import { SupabaseRestClient, type FetchLike, type SupabaseConfig } from '../../../common/supabase/index.js';
import type { ProfileFields, ProfileRecord, ProfilesRepository } from './profiles.repository.js';

const COLUMNS = [
  'user_id',
  'full_name',
  'phone',
  'city',
  'region',
  'language',
  'adults',
  'children',
  'diet',
  'diets',
  'allergies',
  'dislikes',
  'appliances',
  'cuisines',
  'spice_level',
  'skill',
  'goal',
  'slots',
  'weekly_budget_inr',
  'onboarded_at',
  'created_at',
  'updated_at',
].join(',');

/** PostgREST implementation of `profiles` (`user_id` is the primary key). */
export class SupabaseProfilesRepository implements ProfilesRepository {
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db =
      clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  async get(userId: string): Promise<ProfileRecord | null> {
    const rows = await this.db.rest<ProfileRecord[]>(
      `profiles?user_id=eq.${encodeURIComponent(userId)}&select=${COLUMNS}&limit=1`,
    );
    return rows?.[0] ?? null;
  }

  async upsert(userId: string, fields: ProfileFields): Promise<ProfileRecord> {
    // created_at is left to its column default, so a re-save keeps the first one.
    const rows = await this.db.rest<ProfileRecord[]>(`profiles?on_conflict=user_id&select=${COLUMNS}`, {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({ ...fields, user_id: userId, updated_at: new Date().toISOString() }),
    });
    const row = rows?.[0];
    if (!row) throw new Error('profile upsert returned no row');
    return row;
  }
}
