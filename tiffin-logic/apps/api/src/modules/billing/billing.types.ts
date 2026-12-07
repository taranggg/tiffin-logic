/**
 * Tiffin Logic Plus.
 *
 * Every Plus feature is named here, once. The API enforces them (a locked
 * request answers 402 with the feature's id); the app reads the same list from
 * GET /billing/me to draw locks and the upgrade screen.
 */
export type Tier = 'free' | 'plus';

export const PLUS_FEATURES = [
  'ai_more',
  'fridge_replan',
  'long_plans',
  'unlimited_history',
  'household',
  'voice_replies',
] as const;

export type PlusFeature = (typeof PLUS_FEATURES)[number];

/** Shown on the upgrade screen and in 402 messages. */
export const PLUS_FEATURE_COPY: Record<PlusFeature, { title: string; body: string }> = {
  ai_more: {
    title: 'More AI help every day',
    body: 'Ten times the daily assistant requests: re-plan, add to lists, ask anything.',
  },
  fridge_replan: {
    title: 'Cook what you already have',
    body: 'Re-plan this week around what is in your fridge, so less goes to waste.',
  },
  long_plans: { title: '2-week and monthly plans', body: 'Plan 14 or 30 days at once, with one shopping list.' },
  unlimited_history: { title: 'Keep every week', body: 'Save as many past plans as you like and repeat any of them.' },
  household: { title: 'Family sharing', body: 'Share one plan and one shopping list with your household.' },
  voice_replies: { title: 'Spoken replies', body: 'Tiffin Buddy reads its answers out loud, for hands-free cooking.' },
};

export type BillingPeriod = 'monthly' | 'yearly';

/** The Plus price list. Product prices, not food figures. */
export const PLUS_PRICES: Record<BillingPeriod, { price_inr: number; label: string; days: number }> = {
  monthly: { price_inr: 99, label: '₹99 a month', days: 30 },
  yearly: { price_inr: 799, label: '₹799 a year', days: 365 },
};

export interface SubscriptionRecord {
  user_id: string;
  plan: Tier;
  /** active | canceled | expired */
  status: string;
  renews_at: string | null;
  /** test | razorpay | revenuecat */
  store: string | null;
}

export interface Entitlements {
  tier: Tier;
  status: string;
  renews_at: string | null;
  store: string | null;
  /** Feature id → unlocked for this account. */
  features: Record<PlusFeature, boolean>;
  limits: {
    ai_daily: number;
    /** Null = unlimited. */
    saved_plans: number | null;
    max_days: number;
  };
  /** True when checkout grants Plus without taking money (development). */
  test_payments: boolean;
}
