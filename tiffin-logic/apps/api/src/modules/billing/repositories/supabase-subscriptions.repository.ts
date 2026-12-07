import { isUuid, SupabaseRestClient, type FetchLike, type SupabaseConfig } from '../../../common/supabase/index.js';
import type { SubscriptionRecord } from '../billing.types.js';
import type { SubscriptionsRepository } from './subscriptions.repository.js';

/** PostgREST implementation over `subscriptions` (user_id is the primary key). */
export class SupabaseSubscriptionsRepository implements SubscriptionsRepository {
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db =
      clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  async get(userId: string): Promise<SubscriptionRecord | null> {
    if (!isUuid(userId)) return null;
    const rows = await this.db.rest<SubscriptionRecord[]>(
      `subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=user_id,plan,status,renews_at,store&limit=1`,
    );
    return rows?.[0] ?? null;
  }

  async upsert(record: SubscriptionRecord): Promise<SubscriptionRecord> {
    const rows = await this.db.rest<SubscriptionRecord[]>('subscriptions?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([record]),
    });
    return rows?.[0] ?? record;
  }
}
