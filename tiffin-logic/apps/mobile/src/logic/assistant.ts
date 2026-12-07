/**
 * The device-side half of the assistant, and shopping-list extras.
 *
 * Pure and React-free — unit-tested in tests/assistant.test.ts. Nothing here
 * prices anything: extras arrive already priced by the engine (or unpriced),
 * and these helpers only merge, remove and copy them.
 */
import type { ExtraGroceryItem, GroceryItem, PlusFeature } from '../api';
import type { GrocerySection } from './plan';

/** Extras, as rows of the shopping list. */
export type ListItem = GroceryItem & { extra?: boolean; unpriced?: boolean };

export const EXTRAS_SECTION = 'Added by you';

/** Add or replace by id: saying "add 2 kg sugar" twice means 2 kg, not 4. */
export function mergeExtras(existing: ExtraGroceryItem[], incoming: ExtraGroceryItem[]): ExtraGroceryItem[] {
  const byId = new Map(existing.map((x) => [x.id, x]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()].slice(-100);
}

const singular = (w: string) => w.toLowerCase().trim().replace(/(es|s)$/, '');

/** Remove extras the person named ("sugar", "dish soap", "eggs"). */
export function removeExtrasByName(existing: ExtraGroceryItem[], names: string[]): { kept: ExtraGroceryItem[]; removed: ExtraGroceryItem[] } {
  const wanted = names.map(singular).filter((n) => n.length >= 2);
  const hit = (x: ExtraGroceryItem) => {
    const hay = singular(`${x.name} ${x.ingredient_id ?? ''}`.replace(/_/g, ' '));
    return wanted.some((n) => hay.includes(n) || n.includes(singular(x.name)));
  };
  return { kept: existing.filter((x) => !hit(x)), removed: existing.filter(hit) };
}

/** Extras as one list section, after the plan's own sections. */
export function extrasSection(extras: ExtraGroceryItem[]): GrocerySection | null {
  if (extras.length === 0) return null;
  const items: ListItem[] = extras.map((x) => ({
    ingredient_id: x.id,
    name: x.name,
    shop_section: EXTRAS_SECTION,
    qty_needed_g: x.qty_to_buy_g,
    qty_from_pantry_g: 0,
    qty_to_buy_g: x.qty_to_buy_g,
    packs: x.packs,
    pack_size_g: x.pack_size_g,
    cost_inr: x.cost_inr ?? 0,
    extra: true,
    unpriced: x.cost_inr === null,
  }));
  return { name: EXTRAS_SECTION, items, subtotal: Math.round(items.reduce((s, i) => s + i.cost_inr, 0)) };
}

/**
 * "I bought onions" → tick onion on the plan's list and any extra for it.
 * `all` ticks (or unticks) every key the list currently shows.
 */
export function applyBought(
  bought: Record<string, boolean>,
  ids: string[] | 'all',
  on: boolean,
  listKeys: string[],
): Record<string, boolean> {
  const keys = ids === 'all' ? listKeys : ids.flatMap((id) => [id, `x-${id}`]).filter((k) => listKeys.includes(k));
  const next = { ...bought };
  for (const k of keys) {
    if (on) next[k] = true;
    else delete next[k];
  }
  return next;
}

/** A 402 from the API, as the Plus feature it was about. */
export function lockedFeature(error: unknown): PlusFeature | null {
  const e = (error ?? {}) as { status?: number; feature?: string };
  if (e.status !== 402) return null;
  return (e.feature as PlusFeature | undefined) ?? 'ai_more';
}

/** What the assistant says out loud: rupee signs read as "rupees". */
export function speakable(text: string): string {
  return text.replace(/₹\s?([\d,]+)/g, (_, n: string) => `${n.replace(/,/g, '')} rupees`).replace(/\s+/g, ' ').trim();
}
