import { Injectable } from '@nestjs/common';
import type { AiFeature } from '../ai.types.js';
import type { AiRepository, ChatMessageRecord } from './ai.repository.js';

/** Same contract as Postgres, for dev/tests/offline. */
@Injectable()
export class InMemoryAiRepository implements AiRepository {
  private messages: ChatMessageRecord[] = [];
  private usage: Array<{ user_id: string; feature: AiFeature; created_at: string }> = [];

  async logMessage(input: {
    planId: string;
    role: 'user' | 'assistant';
    text: string;
    actions?: unknown;
  }): Promise<void> {
    this.messages.push({
      id: crypto.randomUUID(),
      plan_id: input.planId,
      role: input.role,
      text: input.text,
      actions: input.actions,
      created_at: new Date().toISOString(),
    });
  }

  async listMessages(planId: string, limit = 40): Promise<ChatMessageRecord[]> {
    return this.messages.filter((m) => m.plan_id === planId).slice(-limit);
  }

  async logUsage(userId: string, feature: AiFeature): Promise<void> {
    this.usage.push({ user_id: userId, feature, created_at: new Date().toISOString() });
  }

  async countUsageToday(userId: string, feature?: AiFeature): Promise<number> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    return this.usage.filter(
      (u) =>
        u.user_id === userId &&
        u.created_at >= since.toISOString() &&
        (feature ? u.feature === feature : true),
    ).length;
  }
}
