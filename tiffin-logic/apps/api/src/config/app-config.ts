import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Load apps/api/.env before anything reads process.env.
 * Uses Node's built-in loadEnvFile (Node 20.12+): no dotenv dependency, and
 * real environment variables always win over the file.
 *
 * Called from main.ts only — never at import time — so test suites that build
 * the AppModule directly stay hermetic and never pick up a developer's live
 * Supabase project or AI key (`npm run test:live` is the deliberate opt-in).
 * `TIFFIN_SKIP_DOTENV=1` disables it, e.g. in containers that inject env vars.
 */
export function loadDotEnv(cwd: string = process.cwd()): void {
  if (process.env.TIFFIN_SKIP_DOTENV === '1') return;
  const envFile = resolve(cwd, '.env');
  if (existsSync(envFile) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envFile);
  }
}

/** DI token so services can take config without a module-level singleton. */
export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  env: 'development' | 'production' | 'test';
  port: number;
  /** Allowed browser origins. `true` = reflect any origin (development only). */
  corsOrigins: string[] | true;
  /** Express JSON body limit. Large enough for a fridge photo, small enough to stop abuse. */
  bodyLimit: string;
  /** Global per-IP rate limit; auth and AI routes have stricter limits of their own. */
  rateLimit: { ttlMs: number; limit: number };
  supabase: { url: string; serviceRoleKey: string } | null;
  /**
   * Signup behaviour (AUTH_ALLOW_UNVERIFIED_SIGNUP, default false). false: new
   * accounts confirm their email with a code (needs SMTP in Supabase). true:
   * users are created pre-confirmed via the Admin API, for setups without email.
   */
  allowUnverifiedSignup: boolean;
  /**
   * Phase 2 AI. Optional by design: without a key the API still answers chat
   * edits through the deterministic intent parser, so the feature is testable
   * and never dead — it just isn't as flexible at understanding phrasing.
   */
  ai: {
    apiKey: string;
    baseUrl: string;
    model: string;
    /** Chat/phrase edits per user per day (spec: AI is metered). */
    dailyLimit: number;
  } | null;
  /**
   * Tiffin Logic Plus. Free and Plus differ in limits and locked features; the
   * numbers live here so they can be tuned without a deploy of the app.
   */
  billing: {
    /** AI requests per day on the free tier. */
    freeAiDailyLimit: number;
    /** AI requests per day on Plus. */
    plusAiDailyLimit: number;
    /** Saved plans a free account keeps (Plus is unlimited). */
    freeSavedPlans: number;
    /** Longest plan a free account can build, in days. */
    freeMaxDays: number;
    /**
     * Test payments: checkout activates Plus immediately with no money taken.
     * On by default outside production, off in production unless set, and
     * refused there unless BILLING_TEST_PAYMENTS is explicitly "true". Real
     * payments (Razorpay / RevenueCat) replace this path when they are wired.
     */
    testPayments: boolean;
  };
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(`Invalid configuration: ${message}`);
    this.name = 'ConfigError';
  }
}

function positiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new ConfigError(`${name} must be a positive integer (got "${raw}")`);
  return n;
}

function httpUrl(raw: string, name: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConfigError(`${name} is not a valid URL`);
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
    throw new ConfigError(`${name} must use https (http is only allowed for localhost)`);
  }
  return raw.replace(/\/+$/, '');
}

/**
 * Environment config. One place that decides how the API runs.
 *
 * Rule: both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be present, or
 * neither. If only one is set we refuse to boot — a half-configured API that
 * silently falls back to memory would lose user plans, which is worse than not
 * starting.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development';
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!!url !== !!key) {
    throw new Error(
      'Supabase is half-configured: set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither. ' +
        '(Without them the API uses in-memory storage and plans vanish on restart.)',
    );
  }

  const origins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const aiKey = env.AI_API_KEY?.trim();
  const testPaymentsRaw = env.BILLING_TEST_PAYMENTS?.trim().toLowerCase();
  const testPayments = testPaymentsRaw === undefined || testPaymentsRaw === '' ? nodeEnv !== 'production' : testPaymentsRaw === 'true';

  return {
    env: nodeEnv,
    port: positiveInt(env.PORT, 3001, 'PORT'),
    corsOrigins: origins.length > 0 ? origins : true,
    bodyLimit: env.BODY_LIMIT?.trim() || '2mb',
    rateLimit: {
      ttlMs: positiveInt(env.RATE_LIMIT_TTL_MS, 60_000, 'RATE_LIMIT_TTL_MS'),
      limit: positiveInt(env.RATE_LIMIT_MAX, 120, 'RATE_LIMIT_MAX'),
    },
    supabase: url && key ? { url: httpUrl(url, 'SUPABASE_URL'), serviceRoleKey: key } : null,
    allowUnverifiedSignup: (env.AUTH_ALLOW_UNVERIFIED_SIGNUP ?? 'false') === 'true',
    ai: aiKey
      ? {
          apiKey: aiKey,
          baseUrl: httpUrl(env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1', 'AI_BASE_URL'),
          model: env.AI_MODEL?.trim() || 'gpt-4o-mini',
          dailyLimit: positiveInt(env.AI_DAILY_LIMIT, 40, 'AI_DAILY_LIMIT'),
        }
      : null,
    billing: {
      freeAiDailyLimit: positiveInt(env.FREE_AI_DAILY_LIMIT, 10, 'FREE_AI_DAILY_LIMIT'),
      plusAiDailyLimit: positiveInt(env.PLUS_AI_DAILY_LIMIT, 100, 'PLUS_AI_DAILY_LIMIT'),
      freeSavedPlans: positiveInt(env.FREE_SAVED_PLANS, 3, 'FREE_SAVED_PLANS'),
      freeMaxDays: positiveInt(env.FREE_MAX_DAYS, 7, 'FREE_MAX_DAYS'),
      testPayments,
    },
  };
}
