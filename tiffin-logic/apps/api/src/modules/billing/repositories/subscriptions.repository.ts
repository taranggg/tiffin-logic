import type { SubscriptionRecord } from '../billing.types.js';

/** One row per account: which tier it is on and until when. */
export interface SubscriptionsRepository {
  get(userId: string): Promise<SubscriptionRecord | null>;
  upsert(record: SubscriptionRecord): Promise<SubscriptionRecord>;
}

export const SUBSCRIPTIONS_REPOSITORY = Symbol('SUBSCRIPTIONS_REPOSITORY');
