import type { PantryItem, PantryRepository } from './pantry.repository.js';

/** Used when the server runs without Supabase (tests, local demo). */
export class InMemoryPantryRepository implements PantryRepository {
  private readonly rows = new Map<string, Map<string, PantryItem>>();

  private bucket(userId: string): Map<string, PantryItem> {
    let b = this.rows.get(userId);
    if (!b) {
      b = new Map();
      this.rows.set(userId, b);
    }
    return b;
  }

  async list(userId: string): Promise<PantryItem[]> {
    return [...this.bucket(userId).values()].sort((a, b) => a.ingredient_id.localeCompare(b.ingredient_id));
  }

  async replace(userId: string, items: Array<{ ingredient_id: string; qty_g: number }>): Promise<PantryItem[]> {
    const bucket = this.bucket(userId);
    bucket.clear();
    const now = new Date().toISOString();
    for (const item of items) {
      bucket.set(item.ingredient_id, { ingredient_id: item.ingredient_id, qty_g: item.qty_g, updated_at: now });
    }
    return this.list(userId);
  }

  async remove(userId: string, ingredientId: string): Promise<boolean> {
    return this.bucket(userId).delete(ingredientId);
  }
}
