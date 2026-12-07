import { HttpException, HttpStatus, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/index.js';
import {
  PLUS_FEATURE_COPY,
  PLUS_FEATURES,
  PLUS_PRICES,
  type BillingPeriod,
  type Entitlements,
  type PlusFeature,
  type SubscriptionRecord,
} from './billing.types.js';
import { SUBSCRIPTIONS_REPOSITORY, type SubscriptionsRepository } from './repositories/subscriptions.repository.js';

/**
 * 402 Payment Required, with the feature that is locked. The app reads
 * `error: 'PlusRequired'` and `feature` to open the upgrade screen on the
 * right feature instead of showing a generic error.
 */
export class PlusRequiredException extends HttpException {
  constructor(feature: PlusFeature, message?: string) {
    super(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        error: 'PlusRequired',
        feature,
        message: message ?? `${PLUS_FEATURE_COPY[feature].title} is part of Tiffin Logic Plus.`,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}

/**
 * Who is on Plus, and what that unlocks.
 *
 * The one place that answers "may this account do X?". Feature modules call
 * `assert(userId, feature)` or read `entitlements(userId).limits`; nothing
 * else looks at the subscriptions table.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @Inject(SUBSCRIPTIONS_REPOSITORY) private readonly repo: SubscriptionsRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private get limits() {
    // Tests build a bare config; fall back to the shipped defaults.
    return (
      this.config.billing ?? {
        freeAiDailyLimit: 10,
        plusAiDailyLimit: 100,
        freeSavedPlans: 3,
        freeMaxDays: 7,
        testPayments: true,
      }
    );
  }

  /** A row counts as Plus while it is active and not past its renewal date. */
  private isActivePlus(row: SubscriptionRecord | null, now = new Date()): boolean {
    if (!row || row.plan !== 'plus' || row.status !== 'active') return false;
    return !row.renews_at || Date.parse(row.renews_at) > now.getTime();
  }

  async entitlements(userId: string | null | undefined): Promise<Entitlements> {
    let row: SubscriptionRecord | null = null;
    if (userId) {
      try {
        row = await this.repo.get(userId);
      } catch (error) {
        // Fail to the free tier, never to Plus: a database blip must not unlock paid features.
        this.logger.error(`subscription read failed for ${userId}: ${(error as Error).message}`);
      }
    }
    const plus = this.isActivePlus(row);
    const l = this.limits;
    const features = Object.fromEntries(PLUS_FEATURES.map((f) => [f, plus])) as Record<PlusFeature, boolean>;
    return {
      tier: plus ? 'plus' : 'free',
      status: row?.status ?? 'active',
      renews_at: plus ? (row?.renews_at ?? null) : null,
      store: plus ? (row?.store ?? null) : null,
      features,
      limits: {
        ai_daily: plus ? l.plusAiDailyLimit : l.freeAiDailyLimit,
        saved_plans: plus ? null : l.freeSavedPlans,
        max_days: plus ? 30 : l.freeMaxDays,
      },
      test_payments: l.testPayments,
    };
  }

  async isPlus(userId: string | null | undefined): Promise<boolean> {
    return (await this.entitlements(userId)).tier === 'plus';
  }

  /** Throws 402 unless the account has the feature. */
  async assert(userId: string | null | undefined, feature: PlusFeature, message?: string): Promise<void> {
    const ent = await this.entitlements(userId);
    if (!ent.features[feature]) throw new PlusRequiredException(feature, message);
  }

  catalog() {
    return {
      prices: PLUS_PRICES,
      features: PLUS_FEATURES.map((id) => ({ id, ...PLUS_FEATURE_COPY[id] })),
      test_payments: this.limits.testPayments,
    };
  }

  /**
   * Start Plus. With test payments on, this activates immediately and records
   * the store as "test"; with them off it refuses, because no real payment
   * provider is wired yet and Plus must never be granted for free in production.
   */
  async checkout(userId: string, period: BillingPeriod): Promise<Entitlements> {
    if (!this.limits.testPayments) {
      throw new ServiceUnavailableException('Payments are not live yet. Plus will be available to buy soon.');
    }
    const price = PLUS_PRICES[period];
    const renews = new Date(Date.now() + price.days * 24 * 3600_000).toISOString();
    await this.repo.upsert({ user_id: userId, plan: 'plus', status: 'active', renews_at: renews, store: 'test' });
    this.logger.log(`TEST checkout: ${userId} → Plus (${period})`);
    return this.entitlements(userId);
  }

  /** Back to free. Ends Plus now (test store) — a real store would end it at renewal. */
  async cancel(userId: string): Promise<Entitlements> {
    const row = await this.repo.get(userId);
    if (row) await this.repo.upsert({ ...row, plan: 'free', status: 'canceled', renews_at: null });
    return this.entitlements(userId);
  }
}
