import { Logger } from '@nestjs/common';
import { isUuid, SupabaseRestClient, type FetchLike, type SupabaseConfig } from '../../../common/supabase/index.js';
import type { AiFeature } from '../ai.types.js';
import type { AiRepository, ChatMessageRecord } from './ai.repository.js';

/** PostgREST implementation of chat transcripts + AI metering. */
export class SupabaseAiRepository implements AiRepository {
  private readonly logger = new Logger(SupabaseAiRepository.name);
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db = clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  /** Logging must never break a user's chat turn — a failure is a warning, not a 500. */
  async logMessage(input: { planId: string; role: 'user' | 'assistant'; text: string; actions?: unknown }): Promise<void> {
    try {
      await this.db.rest('chat_messages', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify([
          { plan_id: input.planId, role: input.role, text: input.text, actions: input.actions ?? null },
        ]),
      });
    } catch (error) {
      this.logger.warn(`could not log chat message: ${(error as Error).message}`);
    }
  }

  async listMessages(planId: string, limit = 40): Promise<ChatMessageRecord[]> {
    if (!isUuid(planId)) return [];
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const data = await this.db.rest<ChatMessageRecord[]>(
      `chat_messages?plan_id=eq.${encodeURIComponent(planId)}&select=id,plan_id,role,text,actions,created_at&order=created_at.desc&limit=${safeLimit}`,
    );
    return (data ?? []).reverse();
  }

  /**
   * Metering is a cost control, so a failed write is logged loudly. It does not
   * fail the user's request: the quota check reads the same table, and an
   * outage there already fails closed (see countUsageToday).
   */
  async logUsage(userId: string, feature: AiFeature): Promise<void> {
    try {
      await this.db.rest('ai_usage', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify([{ user_id: userId, feature }]),
      });
    } catch (error) {
      this.logger.error(`could not log AI usage for ${userId}: ${(error as Error).message}`);
    }
  }

  async countUsageToday(userId: string, feature?: AiFeature): Promise<number> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const featureFilter = feature ? `&feature=eq.${encodeURIComponent(feature)}` : '';
    const { headers } = await this.db.restWithHeaders<unknown>(
      `ai_usage?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(since.toISOString())}${featureFilter}&select=id`,
      { headers: { Prefer: 'count=exact', Range: '0-0' } },
    );
    const range = headers?.get('content-range') ?? '';
    const total = Number(range.split('/')[1]);
    return Number.isFinite(total) ? total : 0;
  }
}
