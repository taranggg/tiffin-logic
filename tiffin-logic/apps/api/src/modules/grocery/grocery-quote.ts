import { INGREDIENT_MAP, INGREDIENTS, quoteIngredient } from '@tiffin-logic/planner-engine';
import { parseItemList } from '../pantry/pantry-matcher.js';

/**
 * An item added to the shopping list by hand or by the assistant, on top of
 * what the plan needs ("add 2 kg sugar", "add dish soap").
 *
 * Known ingredients are priced by the engine's own pack-size rule. Anything
 * the price table does not know is kept as a named, unpriced line — never
 * given a guessed price.
 */
export interface ExtraGroceryItem {
  /** Stable id: `x-<ingredient_id>` or `x-custom-<slug>`. */
  id: string;
  ingredient_id: string | null;
  name: string;
  shop_section: string;
  qty_to_buy_g: number;
  packs: number;
  pack_size_g: number;
  /** Null for items outside the price table. */
  cost_inr: number | null;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

const titleCase = (text: string) => text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/** Words that only carry the command, not the item: "add", "to my grocery list". */
const COMMAND_WORDS =
  /\b(please|add|put|also|buy|get|need|to|on|in|into|my|the|our|shopping|grocery|groceries|list|basket|cart|items?)\b/gi;

export function quoteGroceryText(
  text: string,
  priceOverrides?: Record<string, number>,
): { items: ExtraGroceryItem[]; unmatched: string[] } {
  const items: ExtraGroceryItem[] = [];
  const unmatched: string[] = [];
  const parsed = parseItemList(text, INGREDIENTS, 0);

  for (const entry of parsed) {
    const ids = Object.keys(entry.matched);
    if (ids.length > 0) {
      for (const id of ids) {
        const ing = INGREDIENT_MAP[id];
        // No quantity said → one of the shop's smallest packs.
        const smallest = Math.min(...(ing?.pack_sizes_g.filter((p) => p > 0) ?? [500]));
        const grams = entry.grams ?? (Number.isFinite(smallest) ? smallest : 500);
        const quote = quoteIngredient(id, grams, priceOverrides);
        if (!ing || !quote) continue;
        items.push({
          id: `x-${id}`,
          ingredient_id: id,
          name: ing.name,
          shop_section: ing.shop_section,
          qty_to_buy_g: quote.qty_to_buy_g,
          packs: quote.packs,
          pack_size_g: quote.pack_size_g,
          cost_inr: quote.cost_inr,
        });
      }
      continue;
    }
    const label = entry.label.replace(COMMAND_WORDS, ' ').replace(/\s+/g, ' ').trim();
    if (label.length < 2 || label.length > 60) continue;
    unmatched.push(label);
    items.push({
      id: `x-custom-${slug(label)}`,
      ingredient_id: null,
      name: titleCase(label),
      shop_section: 'Other',
      qty_to_buy_g: entry.grams ?? 0,
      packs: 1,
      pack_size_g: entry.grams ?? 0,
      cost_inr: null,
    });
  }
  return { items, unmatched };
}
