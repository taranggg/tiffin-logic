import type { ProfileFields, ProfileRecord, ProfilesRepository } from './profiles.repository.js';

/** Used when the server runs without Supabase (tests, local demo). */
export class InMemoryProfilesRepository implements ProfilesRepository {
  private readonly rows = new Map<string, ProfileRecord>();

  async get(userId: string): Promise<ProfileRecord | null> {
    const row = this.rows.get(userId);
    return row ? structuredClone(row) : null;
  }

  async upsert(userId: string, fields: ProfileFields): Promise<ProfileRecord> {
    const now = new Date().toISOString();
    const existing = this.rows.get(userId);
    const row: ProfileRecord = {
      ...structuredClone(fields),
      user_id: userId,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    this.rows.set(userId, row);
    return structuredClone(row);
  }
}
