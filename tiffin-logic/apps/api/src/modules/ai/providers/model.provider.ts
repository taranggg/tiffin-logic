import { Logger } from '@nestjs/common';
import type { AiContext, AiIntent, AiProposal, AiProvider } from './ai.types.js';
import { RulesProvider } from './rules.provider.js';

/**
 * Model-backed intent parser (OpenAI-compatible chat completions).
 *
 * Two hard rules, both enforced in code rather than trusted from the prompt:
 *  1. **The model may only pick recipe ids from the shortlist we hand it.** We
 *     re-validate every id against that same shortlist after parsing; anything
 *     outside it is refused, so a confident-sounding invention cannot reach a plan.
 *  2. **The model may not state numbers.** Its reply is stripped of ₹ / kcal
 *     figures before it is shown, and the service appends figures the engine
 *     computed. Prices and nutrition are engine output, always.
 *
 * Any transport error, timeout, or malformed JSON falls back to RulesProvider —
 * the user gets an answer either way, and never a half-parsed intent.
 */
export interface ModelProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs?: number;
}

const SYSTEM_PROMPT = `You convert a home cook's request into ONE structured intent for a meal planner.

Output JSON only, of the shape:
{"reply": "...", "intent": {...}}

Allowed intents:
1. {"kind":"swap_meal","day":<int>,"slot":"breakfast|lunch|evening_snack|dinner","recipe_id":"<id from SHORTLIST>"}
2. {"kind":"rebuild","changes":{ ...subset of: budget_inr, duration_days, slots, adults, children, appliances, diet, goal, max_time_weekday_min, pantry, dislikes }}
3. {"kind":"none","reason":"..."}

Rules you must follow:
- recipe_id MUST appear in the SHORTLIST for that slot. Never invent a dish or an id.
- Never write prices, rupee amounts, calories, grams or nutrition numbers anywhere in "reply". The app adds real figures itself.
- "reply" is one short, warm sentence (max 20 words), no lists, no markdown.
- appliances are ids: stove, pressure_cooker, microwave, airfryer, oven, mixer, toaster, kettle.
- diet is one of: veg, egg, nonveg, jain, vegan. Users saying "no onion/garlic" mean jain.
- If the request cannot be expressed safely, use kind "none" and say what you can change instead.`;

interface ModelJson {
  reply?: unknown;
  intent?: unknown;
}

export class ModelProvider implements AiProvider {
  readonly name: string;
  private readonly logger = new Logger('AiModelProvider');
  private readonly fallback = new RulesProvider();

  constructor(private readonly config: ModelProviderConfig) {
    this.name = `model:${config.model}`;
  }

  async propose(ctx: AiContext): Promise<AiProposal> {
    try {
      const intent = await this.callModel(ctx);
      if (!intent) return this.fallback.propose(ctx);
      return intent;
    } catch (error) {
      this.logger.warn(`model call failed, using rules: ${(error as Error).message}`);
      return this.fallback.propose(ctx);
    }
  }

  private async callModel(ctx: AiContext): Promise<AiProposal | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 12_000);
    try {
      const res = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: this.buildUserPrompt(ctx) },
          ],
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) throw new Error('empty completion');

      const parsed = JSON.parse(content) as ModelJson;
      return this.toProposal(parsed, ctx);
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Compact, factual context: engine numbers in, dish ids out. */
  private buildUserPrompt(ctx: AiContext): string {
    const shortlist = Object.entries(ctx.shortlist)
      .map(
        ([slot, entries]) =>
          `${slot}: ${entries
            .slice(0, 12)
            .map((e) => `${e.recipe_id} (${e.name}, ${e.protein_g}g protein, ${e.time_min} min)`)
            .join('; ')}`,
      )
      .join('\n');

    const week = ctx.plan.meals.map((m) => `day ${m.day} ${m.slot}: ${m.recipe_id}`).join('\n');

    return [
      `CURRENT INPUT: ${JSON.stringify({
        budget_inr: ctx.plan.input.budget_inr,
        duration_days: ctx.plan.input.duration_days,
        slots: ctx.plan.input.slots,
        adults: ctx.plan.input.adults,
        children: ctx.plan.input.children,
        appliances: ctx.plan.input.appliances,
        diet: ctx.plan.input.diet,
        goal: ctx.plan.input.goal,
      })}`,
      `CURRENT WEEK:\n${week}`,
      `SHORTLIST:\n${shortlist}`,
      `REQUEST: ${ctx.message}`,
    ].join('\n\n');
  }

  private toProposal(parsed: ModelJson, ctx: AiContext): AiProposal | null {
    const intent = this.sanitiseIntent(parsed.intent, ctx);
    if (!intent) return null;
    const reply = typeof parsed.reply === 'string' ? sanitiseReply(parsed.reply) : '';
    return { reply: reply || 'Here is the change.', intent, source: 'model' };
  }

  /** Shape-check what came back. Anything odd → null → rules fallback. */
  private sanitiseIntent(raw: unknown, ctx: AiContext): AiIntent | null {
    if (!raw || typeof raw !== 'object') return null;
    const intent = raw as Record<string, unknown>;

    if (intent.kind === 'swap_meal') {
      const day = Number(intent.day);
      const slot = String(intent.slot);
      const recipe_id = String(intent.recipe_id);
      if (!Number.isInteger(day) || day < 1 || day > ctx.plan.input.duration_days) return null;
      if (!ctx.plan.input.slots.includes(slot as never)) return null;
      const allowed = (ctx.shortlist[slot] ?? []).some((entry) => entry.recipe_id === recipe_id);
      if (!allowed) return null; // invented or out-of-shortlist dish — refuse
      return { kind: 'swap_meal', day, slot: slot as never, recipe_id };
    }

    if (intent.kind === 'rebuild') {
      const rawChanges = (intent.changes ?? {}) as Record<string, unknown>;
      const changes: Record<string, unknown> = {};
      const numeric = ['budget_inr', 'duration_days', 'adults', 'children', 'max_time_weekday_min'] as const;
      for (const key of numeric) {
        const value = Number(rawChanges[key]);
        if (Number.isFinite(value) && value > 0) changes[key] = value;
      }
      if (typeof rawChanges.diet === 'string') changes.diet = rawChanges.diet;
      if (typeof rawChanges.goal === 'string') changes.goal = rawChanges.goal;
      if (Array.isArray(rawChanges.appliances)) changes.appliances = rawChanges.appliances;
      if (Array.isArray(rawChanges.slots)) changes.slots = rawChanges.slots;
      if (rawChanges.pantry && typeof rawChanges.pantry === 'object') changes.pantry = rawChanges.pantry;
      if (Object.keys(changes).length === 0) return null;
      return { kind: 'rebuild', changes: changes as never };
    }

    if (intent.kind === 'none') {
      return { kind: 'none', reason: typeof intent.reason === 'string' ? intent.reason : 'No change.' };
    }

    return null;
  }
}

/**
 * Strip money/calorie figures from model prose. If a sentence was mostly a
 * number, it is dropped; the service always appends engine-computed facts, so
 * the user still sees the real cost.
 */
export function sanitiseReply(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !/(₹|rs\.?\s?\d|\d+\s*(?:rupees|kcal|calories|cal\b))/i.test(sentence))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}
