import { Logger } from '@nestjs/common';
import type { AiFeature } from './ai.types.js';
import type { AiRepository, ChatMessageRecord } from './ai.repository.js';

interface SupabaseConfig {
  url: string;
  key: string;
}

type FetchLike = typeof fetch;

/** PostgREST implementation of chat transcripts + AI metering. */
export class SupabaseAiRepository implements AiRepository {
  private readonly logger = new Logger(SupabaseAiRepository.name);

  constructor(
    private readonly config: SupabaseConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.config.key,
      Authorization: `Bearer ${this.config.key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<{ data: T; headers: Headers }> {
    const res = await this.fetchImpl(`${this.config.url.replace(/\/$/, '')}/rest/v1/${path}`, {
      ...init,
      headers: this.headers((init.headers as Record<string, string>) ?? {}),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase ${init.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const text = res.status === 204 ? '' : await res.text();
    return { data: (text ? JSON.parse(text) : undefined) as T, headers: res.headers };
  }

  /** Logging must never break a user's chat turn — a failure is a warning, not a 500. */
  async logMessage(input: {
    planId: string;
    role: 'user' | 'assistant';
    text: string;
    actions?: unknown;
  }): Promise<void> {
    try {
      await this.request('chat_messages', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify([
          {
            plan_id: input.planId,
            role: input.role,
            text: input.text,
            actions: input.actions ?? null,
          },
        ]),
      });
    } catch (error) {
      this.logger.warn(`could not log chat message: ${(error as Error).message}`);
    }
  }

  async listMessages(planId: string, limit = 40): Promise<ChatMessageRecord[]> {
    const { data } = await this.request<ChatMessageRecord[]>(
      `chat_messages?plan_id=eq.${encodeURIComponent(planId)}&select=id,plan_id,role,text,actions,created_at&order=created_at.desc&limit=${limit}`,
    );
    return data.reverse();
  }

  async logUsage(userId: string, feature: AiFeature): Promise<void> {
    try {
      await this.request('ai_usage', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify([{ user_id: userId, feature }]),
      });
    } catch (error) {
      this.logger.warn(`could not log AI usage: ${(error as Error).message}`);
    }
  }

  async countUsageToday(userId: string, feature?: AiFeature): Promise<number> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const featureFilter = feature ? `&feature=eq.${feature}` : '';
    const { headers } = await this.request<unknown>(
      `ai_usage?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${since.toISOString()}${featureFilter}&select=id`,
      { headers: { Prefer: 'count=exact', Range: '0-0' } },
    );
    const range = headers.get('content-range') ?? '';
    const total = Number(range.split('/')[1]);
    return Number.isFinite(total) ? total : 0;
  }
}
