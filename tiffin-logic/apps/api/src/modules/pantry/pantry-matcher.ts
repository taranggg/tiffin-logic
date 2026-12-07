/**
 * "I have rice at home" → which ingredient is that, exactly?
 *
 * The table has near-collisions ("Rice" vs "Flattened rice (poha)"), so a plain
 * substring match would silently credit the wrong stock and understate the
 * shopping bill. We resolve each matched word to one ingredient, preferring an
 * exact id, then a name that starts with the word — deterministic, and it can
 * only pick ingredients that actually exist in the price table.
 */

export interface PantryIngredient {
  id: string;
  name: string;
  hindi_name?: string;
}

const STOPWORDS = new Set(['with', 'and', 'the', 'some', 'home', 'ghar', 'left', 'over', 'have', 'hai']);

const cleanName = (name: string): string => name.replace(/\(.*?\)/g, ' ').toLowerCase();

function tokens(name: string): string[] {
  return cleanName(name)
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

/** Tokens that can identify an ingredient in a free-text sentence. */
function keywords(ing: PantryIngredient): string[] {
  const inside = [...ing.name.matchAll(/\(([^)]*)\)/g)]
    .flatMap((m) => (m[1] ?? '').split(/[^a-z]+/))
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  // Hindi names are matched as whole phrases: they're how people actually say
  // "poha aur paneer hai", and Devanagari won't collide with English tokens.
  const hindi = ing.hindi_name ? [ing.hindi_name.toLowerCase().trim()] : [];
  return [
    ...new Set([...tokens(ing.name), ...inside, ...ing.id.split('_').filter((t) => t.length >= 3), ...hindi]),
  ];
}

export const DEFAULT_PANTRY_GRAMS = 500;

/**
 * Ingredient id → grams credited. Empty when nothing recognisable was said.
 * `grams` is deliberately flat: a fridge inventory UI comes later, and the
 * engine only needs a rough "already paid for" quantity.
 */
export function matchPantry(
  text: string,
  ingredients: PantryIngredient[],
  grams = DEFAULT_PANTRY_GRAMS,
): Record<string, number> {
  // Keep letters, digits, combining marks and spaces. \p{M} matters: Hindi
  // matras and anusvaras are marks, so stripping "non-letters" turned
  // "मूंग दाल" into "मूग दाल" and broke every Hindi keyword.
  const lower = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')} `;
  // Words, not substrings: "unicorn tears" must not credit corn flour. Hindi
  // names are matched as phrases because they contain spaces.
  const words = new Set(lower.split(/\s+/).filter(Boolean));
  // Plurals: "eggs", "tomatoes", "potatoes" should find egg, tomato, potato.
  for (const w of [...words]) {
    if (w.length > 3 && w.endsWith('es')) words.add(w.slice(0, -2));
    if (w.length > 3 && w.endsWith('s')) words.add(w.slice(0, -1));
  }
  const hits = new Map<string, string[]>(); // ingredient id → matched keywords

  for (const ing of ingredients) {
    for (const keyword of keywords(ing)) {
      const matched = keyword.includes(' ') ? lower.includes(keyword) : words.has(keyword);
      if (!matched) continue;
      hits.set(ing.id, [...(hits.get(ing.id) ?? []), keyword]);
    }
  }

  // Resolve each matched keyword to a single ingredient.
  const chosen = new Map<string, number>();
  for (const [id, matched] of hits) {
    const ing = ingredients.find((i) => i.id === id);
    if (!ing) continue;
    for (const keyword of matched) {
      const rivals = [...hits.keys()].filter(
        (other) => other !== id && (hits.get(other) ?? []).includes(keyword),
      );
      if (rivals.length === 0) {
        chosen.set(id, grams);
        continue;
      }
      const rank = (candidateId: string): number => {
        const candidate = ingredients.find((i) => i.id === candidateId);
        if (!candidate) return 0;
        if (candidate.id === keyword) return 3;
        if (cleanName(candidate.name).trim().startsWith(keyword)) return 2;
        return 1;
      };
      const best = [id, ...rivals].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b))[0];
      if (best === id) chosen.set(id, grams);
    }
  }

  return Object.fromEntries(chosen);
}

/** Rough weight of one countable item, for "6 eggs" / "a dozen bananas". */
const PIECE_GRAMS: Record<string, number> = { egg: 50, banana: 120, lemon: 50, onion: 120, potato: 150, tomato: 100, bread: 400 };

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, char: 4, five: 5, paanch: 5,
  six: 6, che: 6, seven: 7, eight: 8, nine: 9, ten: 10, dus: 10, half: 0.5, aadha: 0.5, adha: 0.5,
};

/** One item of a spoken or typed list, e.g. "2 kg rice". */
export interface ParsedListItem {
  /** The segment as said, trimmed. */
  text: string;
  /** What is left once the quantity is taken out: "rice". Used to name unknown items. */
  label: string;
  /** Grams stated, or null when no quantity was given. */
  grams: number | null;
  /** Ingredient id → grams, as matchPantry resolved this segment. */
  matched: Record<string, number>;
}

/** "1 kg rice, paneer and 2 litre milk" → ["1 kg rice", "paneer", "2 litre milk"]. */
export function splitItemList(text: string): string[] {
  return text
    .split(/,|;|\n|\s+(?:and|aur|plus|&)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

// The quantity must start a word: without (?:^|\s), "dal" read as "a" + "l" (one litre).
const QTY_RE =
  /(?:^|\s)(\d+(?:\.\d+)?|a|an|one|ek|two|do|three|teen|four|char|five|paanch|six|che|seven|eight|nine|ten|dus|half|aadha|adha)?\s*(?:a\s+)?(kgs?|kilos?|kilograms?|grams?|gms?|g|litres?|liters?|ltrs?|l|ml|dozen|packets?|packs?|pieces?|pcs)\b/i;

/** Grams stated in a segment (kg, g, litres ≈ kg, ml ≈ g, dozen/pieces for countables). */
function gramsIn(segment: string, ingredientId?: string): { grams: number | null; rest: string } {
  const m = segment.match(QTY_RE);
  if (m) {
    const rawN = (m[1] ?? '1').toLowerCase();
    const n = Number.isFinite(Number(rawN)) ? Number(rawN) : (NUMBER_WORDS[rawN] ?? 1);
    const unit = m[2].toLowerCase();
    let grams: number | null = null;
    if (/^(kg|kilo|kilogram|l$|litre|liter|ltr)/.test(unit)) grams = n * 1000;
    else if (/^(g$|gm|gram|ml)/.test(unit)) grams = n;
    else if (unit.startsWith('dozen')) grams = n * 12 * (PIECE_GRAMS[ingredientId ?? ''] ?? 60);
    else if (/^(piece|pcs)/.test(unit)) grams = n * (PIECE_GRAMS[ingredientId ?? ''] ?? 100);
    else if (/^pack/.test(unit)) grams = null; // a packet is the shop's pack size: leave it to the caller
    return { grams: grams && grams > 0 ? Math.round(grams) : null, rest: segment.replace(m[0], ' ') };
  }
  // A bare count before a countable noun: "6 eggs", "two lemons".
  const count = segment.match(/^\s*(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|dozen)\s+/i);
  if (count && ingredientId && PIECE_GRAMS[ingredientId]) {
    const raw = count[1].toLowerCase();
    const n = raw === 'dozen' ? 12 : Number.isFinite(Number(raw)) ? Number(raw) : (NUMBER_WORDS[raw] ?? 1);
    return { grams: Math.round(n * PIECE_GRAMS[ingredientId]), rest: segment.replace(count[0], ' ') };
  }
  return { grams: null, rest: segment };
}

/**
 * A list with quantities: "2 kg rice, half kg paneer, 6 eggs, dal".
 * Each segment is matched on its own, so a quantity only applies to the item it
 * was said with. Items with no quantity get `defaultGrams`.
 */
export function parseItemList(
  text: string,
  ingredients: PantryIngredient[],
  defaultGrams = DEFAULT_PANTRY_GRAMS,
): ParsedListItem[] {
  return splitItemList(text).map((segment) => {
    const firstPass = matchPantry(segment, ingredients, 1);
    const firstId = Object.keys(firstPass)[0];
    const { grams, rest } = gramsIn(segment, firstId);
    const matched = matchPantry(segment, ingredients, grams ?? defaultGrams);
    const label = rest
      .replace(/\b(some|of|the|please|bhi|kuch)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { text: segment, label, grams, matched };
  });
}

/** Merged ingredient id → grams for a whole list (same item said twice adds up). */
export function matchPantryWithQuantities(
  text: string,
  ingredients: PantryIngredient[],
  defaultGrams = DEFAULT_PANTRY_GRAMS,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of parseItemList(text, ingredients, defaultGrams)) {
    for (const [id, g] of Object.entries(item.matched)) out[id] = (out[id] ?? 0) + g;
  }
  return out;
}
