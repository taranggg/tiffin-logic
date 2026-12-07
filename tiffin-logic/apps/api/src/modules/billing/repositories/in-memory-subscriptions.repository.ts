import type { SubscriptionRecord } from '../billing.types.js';
import type { SubscriptionsRepository } from './subscriptions.repository.js';

export class InMemorySubscriptionsRepository implements SubscriptionsRepository {
  private readonly rows = new Map<string, SubscriptionRecord>();

  async get(userId: string): Promise<SubscriptionRecord | null> {
    const row = this.rows.get(userId);
    return row ? { ...row } : null;
  }

  async upsert(record: SubscriptionRecord): Promise<SubscriptionRecord> {
    this.rows.set(record.user_id, { ...record });
    return { ...record };
  }
}
