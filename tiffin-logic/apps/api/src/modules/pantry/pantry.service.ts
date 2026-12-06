import { BadRequestException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { INGREDIENT_MAP } from '@tiffin-logic/planner-engine';
import type { ReplacePantryDto } from './dto/pantry.dto.js';
import { matchPantry } from './pantry-matcher.js';
import { PANTRY_REPOSITORY, type PantryItem, type PantryRepository } from './repositories/pantry.repository.js';

/** What the app renders: the raw grams plus the names it needs to label a row. */
export interface PantryRow {
  ingredient_id: string;
  name: string;
  shop_section: string;
  qty_g: number;
  updated_at: string;
}

@Injectable()
export class PantryService {
  private readonly logger = new Logger(PantryService.name);

  constructor(@Inject(PANTRY_REPOSITORY) private readonly repo: PantryRepository) {}

  async list(userId: string): Promise<PantryRow[]> {
    try {
      const items = await this.repo.list(userId);
      return items.map((item) => this.decorate(item)).filter((row): row is PantryRow => row !== null);
    } catch (error) {
      // The cause goes to the log; the client gets a sentence, not our database's error text.
      this.logger.error(`pantry read failed for ${userId}: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Could not read your pantry right now. Please try again.');
    }
  }

  async replace(userId: string, dto: ReplacePantryDto): Promise<PantryRow[]> {
    const cleaned = new Map<string, number>();
    for (const item of dto.items) {
      if (!INGREDIENT_MAP[item.ingredient_id]) {
        throw new BadRequestException(`Unknown ingredient: ${item.ingredient_id}`);
      }
      if (item.qty_g > 0) cleaned.set(item.ingredient_id, Math.round(item.qty_g));
    }
    const items = [...cleaned.entries()].map(([ingredient_id, qty_g]) => ({ ingredient_id, qty_g }));
    try {
      await this.repo.replace(userId, items);
    } catch (error) {
      this.logger.error(`pantry save failed for ${userId}: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Could not save your pantry right now. Please try again.');
    }
    return this.list(userId);
  }

  async remove(userId: string, ingredientId: string): Promise<void> {
    if (!INGREDIENT_MAP[ingredientId]) throw new BadRequestException(`Unknown ingredient: ${ingredientId}`);
    const removed = await this.repo.remove(userId, ingredientId);
    if (!removed) throw new BadRequestException('That item is not in your pantry.');
  }

  /**
   * Free text → ingredient ids, using the same matcher the assistant uses for
   * "I have paneer and rice at home". Unmatched words come back so the UI can
   * say what it did not understand instead of silently dropping it.
   */
  parse(text: string): { matched: Array<{ ingredient_id: string; name: string; qty_g: number }>; unmatched: string[] } {
    const ingredients = Object.values(INGREDIENT_MAP);
    const grams = matchPantry(text, ingredients);
    const matched = Object.entries(grams).map(([id, qty]) => ({
      ingredient_id: id,
      name: INGREDIENT_MAP[id]?.name ?? id,
      qty_g: qty,
    }));
    const words = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const haystack = matched.map((m) => `${m.name} ${m.ingredient_id}`.toLowerCase()).join(' ');
    const unmatched = [...new Set(words)].filter((w) => !haystack.includes(w));
    return { matched, unmatched };
  }

  private decorate(item: PantryItem): PantryRow | null {
    const ingredient = INGREDIENT_MAP[item.ingredient_id];
    if (!ingredient) return null; // ingredient retired from the price table
    return {
      ingredient_id: item.ingredient_id,
      name: ingredient.name,
      shop_section: ingredient.shop_section,
      qty_g: item.qty_g,
      updated_at: item.updated_at,
    };
  }
}
