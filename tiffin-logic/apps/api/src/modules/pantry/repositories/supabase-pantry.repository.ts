import { SupabaseRestClient, type FetchLike, type SupabaseConfig } from '../../../common/supabase/index.js';
import type { PantryItem, PantryRepository } from './pantry.repository.js';

/** PostgREST implementation of the pantry (`(user_id, ingredient_id)` is the primary key). */
export class SupabasePantryRepository implements PantryRepository {
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db = clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  async list(userId: string): Promise<PantryItem[]> {
    return (
      (await this.db.rest<PantryItem[]>(
        `pantry?user_id=eq.${encodeURIComponent(userId)}&select=ingredient_id,qty_g,updated_at&order=ingredient_id`,
      )) ?? []
    );
  }

  /**
   * Make the stored pantry equal `items`.
   *
   * Upsert first, then delete what is no longer listed. If the second call
   * fails the user is left with a few stale rows they can remove — never with
   * an empty pantry, which is what delete-then-insert risked on a failed insert.
   */
  async replace(userId: string, items: Array<{ ingredient_id: string; qty_g: number }>): Promise<PantryItem[]> {
    const user = encodeURIComponent(userId);
    if (items.length > 0) {
      const now = new Date().toISOString();
      await this.db.rest<void>('pantry?on_conflict=user_id,ingredient_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(
          items.map((item) => ({ user_id: userId, ingredient_id: item.ingredient_id, qty_g: item.qty_g, updated_at: now })),
        ),
      });
    }
    // Ingredient ids are validated against the engine table before they get
    // here, so they are safe to list inside a PostgREST filter.
    const keep = items.map((i) => i.ingredient_id).join(',');
    const staleFilter = items.length > 0 ? `&ingredient_id=not.in.(${keep})` : '';
    await this.db.rest<void>(`pantry?user_id=eq.${user}${staleFilter}`, { method: 'DELETE' });
    return this.list(userId);
  }

  async remove(userId: string, ingredientId: string): Promise<boolean> {
    return (
      (await this.db.deleteReturningCount(
        `pantry?user_id=eq.${encodeURIComponent(userId)}&ingredient_id=eq.${encodeURIComponent(ingredientId)}`,
      )) > 0
    );
  }
}
