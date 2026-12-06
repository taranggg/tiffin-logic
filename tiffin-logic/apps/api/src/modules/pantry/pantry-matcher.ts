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
