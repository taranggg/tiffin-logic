import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Load apps/api/.env before anything reads process.env.
 * Uses Node's built-in loadEnvFile (Node 20.12+): no dotenv dependency, and
 * real environment variables always win over the file.
 */
const envFile = resolve(process.cwd(), '.env');
if (existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFile);
}

/**
 * Environment config. Kept tiny on purpose: one place that decides whether the
 * API runs on in-memory storage or a real Supabase project.
 *
 * Rule: both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be present.
 * If only one is set we refuse to boot — a half-configured API that silently
 * falls back to memory would lose user plans, which is worse than not starting.
 */
/** DI token so services can take config without a module-level singleton. */
export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  port: number;
  supabase: { url: string; serviceRoleKey: string } | null;
  /**
   * MVP signup behaviour. When true, users are created pre-confirmed via the
   * Supabase Admin API (no SMTP needed). Flip to false once real email delivery
   * exists — see SupabaseAuthService.signUp().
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
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!!url !== !!key) {
    throw new Error(
      'Supabase is half-configured: set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither. ' +
        '(Without them the API uses in-memory storage and plans vanish on restart.)',
    );
  }

  const aiKey = env.AI_API_KEY?.trim();

  return {
    port: Number(env.PORT ?? 3001),
    supabase: url && key ? { url, serviceRoleKey: key } : null,
    allowUnverifiedSignup: (env.AUTH_ALLOW_UNVERIFIED_SIGNUP ?? 'true') !== 'false',
    ai: aiKey
      ? {
          apiKey: aiKey,
          baseUrl: (env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
          model: env.AI_MODEL ?? 'gpt-4o-mini',
          dailyLimit: Number(env.AI_DAILY_LIMIT ?? 40),
        }
      : null,
  };
}
