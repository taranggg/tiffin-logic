import type { AiFeature } from '../ai.types.js';

export interface ChatMessageRecord {
  id: string;
  plan_id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: unknown;
  created_at: string;
}

/**
 * Chat transcripts and AI metering. Both tables already exist in the schema
 * (`chat_messages`, `ai_usage`) with RLS on — the API writes them with the
 * service role.
 */
export interface AiRepository {
  logMessage(input: {
    planId: string;
    role: 'user' | 'assistant';
    text: string;
    actions?: unknown;
  }): Promise<void>;
  listMessages(planId: string, limit?: number): Promise<ChatMessageRecord[]>;
  logUsage(userId: string, feature: AiFeature): Promise<void>;
  /** Uses today, in the user's timezone-less server day (UTC) — close enough for a soft cap. */
  countUsageToday(userId: string, feature?: AiFeature): Promise<number>;
}

export const AI_REPOSITORY = Symbol('AI_REPOSITORY');
export const AI_PROVIDER = Symbol('AI_PROVIDER');
