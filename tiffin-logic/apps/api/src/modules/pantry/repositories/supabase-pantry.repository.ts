import type { PantryItem, PantryRepository } from './pantry.repository.js';

interface SupabaseConfig {
  url: string;
  key: string;
}

type FetchLike = typeof fetch;

/** PostgREST implementation — one upsert per save, one delete per removal. */
export class SupabasePantryRepository implements PantryRepository {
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

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(`${this.config.url.replace(/\/$/, '')}/rest/v1/${path}`, {
      ...init,
      headers: this.headers((init.headers as Record<string, string>) ?? {}),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase ${init.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 300)}`);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  async list(userId: string): Promise<PantryItem[]> {
    return this.request<PantryItem[]>(
      `pantry?user_id=eq.${encodeURIComponent(userId)}&select=ingredient_id,qty_g,updated_at&order=ingredient_id`,
    );
  }

  async replace(userId: string, items: Array<{ ingredient_id: string; qty_g: number }>): Promise<PantryItem[]> {
    // A full replace is a delete-then-insert inside one transaction-ish sequence.
    // The app always sends what the screen shows, so this keeps the two in sync.
    await this.request<void>(`pantry?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' });
    if (items.length === 0) return [];
    const rows = items.map((item) => ({
      user_id: userId,
      ingredient_id: item.ingredient_id,
      qty_g: item.qty_g,
      updated_at: new Date().toISOString(),
    }));
    await this.request<void>('pantry', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    });
    return this.list(userId);
  }

  async remove(userId: string, ingredientId: string): Promise<boolean> {
    const rows = await this.request<Array<{ ingredient_id: string }>>(
      `pantry?user_id=eq.${encodeURIComponent(userId)}&ingredient_id=eq.${encodeURIComponent(ingredientId)}&select=ingredient_id`,
      { method: 'DELETE', headers: { Prefer: 'return=representation' } },
    );
    return Array.isArray(rows) && rows.length > 0;
  }
}
