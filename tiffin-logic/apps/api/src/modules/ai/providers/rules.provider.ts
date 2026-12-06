import {
  appliancesAllowRecipe,
  dietAllowsRecipe,
  recipeBreaksDiet,
  RECIPES,
  type Appliance,
  type Diet,
  type Goal,
  type MealSlot,
  type PlannerInput,
} from '@tiffin-logic/planner-engine';
import { matchPantry } from '../../pantry/pantry-matcher.js';
import type { AiContext, AiIntent, AiProposal, AiProvider, RebuildChanges } from '../ai.types.js';

/**
 * Deterministic intent parser.
 *
 * This is not a fallback in the "sorry, broken" sense: it is the honest floor of
 * the product. It understands the phrasings that cover most real requests
 * ("make it cheaper", "no onion", "only a stove now", "I have paneer and rice at
 * home", "swap dinner to poha"), works with zero external calls, costs nothing,
 * and cannot hallucinate — because it never writes a number or invents a dish.
 * The model provider (when a key is configured) handles the long tail of free
 * phrasing on top of the same validated intent format.
 */

/** Food words that a diet may exclude, and which diets exclude them. */
const MEAT_WORDS = ['chicken', 'mutton', 'fish', 'prawns', 'prawn', 'keema', 'egg'];

function dietAllowsWord(diet: Diet, word: string): boolean {
  if (word === 'egg') return diet === 'egg' || diet === 'nonveg';
  return diet === 'nonveg';
}

/**
 * Specific names come first: "rice cooker" and "wet grinder" contain the
 * generic "cooker" and "grinder", and are claimed before those are checked.
 */
const APPLIANCE_WORDS: Array<{ appliance: Appliance; words: string[] }> = [
  { appliance: 'rice_cooker', words: ['rice cooker', 'electric cooker'] },
  { appliance: 'wet_grinder', words: ['wet grinder', 'idli grinder', 'dosa grinder'] },
  { appliance: 'idli_steamer', words: ['idli steamer', 'idli maker', 'idli stand', 'steamer'] },
  { appliance: 'sandwich_maker', words: ['sandwich maker', 'sandwich toaster', 'grill sandwich', 'griller'] },
  { appliance: 'stove', words: ['stove', 'gas', 'chulha', 'flame'] },
  { appliance: 'pressure_cooker', words: ['pressure cooker', 'cooker'] },
  { appliance: 'microwave', words: ['microwave', 'oven ka'] },
  { appliance: 'airfryer', words: ['air fryer', 'airfryer', 'air-fryer'] },
  { appliance: 'oven', words: ['oven', 'otg', 'bake'] },
  { appliance: 'mixer', words: ['mixer', 'grinder', 'mixie', 'blender'] },
  { appliance: 'toaster', words: ['toaster'] },
  { appliance: 'kettle', words: ['kettle', 'electric kettle'] },
];

const SLOT_WORDS: Array<{ slot: MealSlot; words: string[] }> = [
  { slot: 'breakfast', words: ['breakfast', 'nashta', 'nasta', 'morning'] },
  { slot: 'lunch', words: ['lunch', 'dopahar', 'tiffin'] },
  { slot: 'evening_snack', words: ['snack', 'evening', 'shaam'] },
  { slot: 'dinner', words: ['dinner', 'raat', 'night'] },
];

/** Tokens too generic to identify a dish on their own. */
const GENERIC_TOKENS = new Set(['with', 'and', 'rice', 'curry', 'bowl', 'the', 'plain', 'masala']);

/**
 * Significant words of a dish name, with bracketed notes removed — otherwise
 * "Jain poha (no onion/garlic)" would look like a request for onion.
 */
function nameTokens(name: string): string[] {
  return norm(name.split('(')[0] ?? name)
    .split(' ')
    .filter((t) => t.length >= 4 && !GENERIC_TOKENS.has(t));
}

const norm = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9₹.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

function has(msg: string, ...words: string[]): boolean {
  // msg is already padded with spaces by norm(), so requiring both boundaries
  // is exact. The old prefix/suffix variants matched "no" inside "now", which
  // turned "we only have a stove now" into "remove the stove".
  return words.some((w) => msg.includes(` ${w} `));
}

function detectAppliances(msg: string, current: Appliance[]): { next: Appliance[]; note: string } | null {
  // Each phrase is consumed once matched, so "rice cooker" doesn't also read as "cooker".
  let rest = msg;
  const named: typeof APPLIANCE_WORDS = [];
  for (const entry of APPLIANCE_WORDS) {
    const hit = entry.words.find((w) => rest.includes(w));
    if (!hit) continue;
    named.push(entry);
    rest = rest.split(hit).join(' ');
  }
  if (named.length === 0) return null;

  // "only a stove" / "sirf gas" — replace the kitchen with just that.
  const onlyMatch = /(?:only|sirf|just|bas)\s+(?:a\s+|an\s+|ek\s+|one\s+)?/.test(msg);
  const negative = has(msg, 'no', 'without', 'bina', 'dont', 'not', 'nahi');

  if (onlyMatch && !negative) {
    const keep = named.find((n) => current.includes(n.appliance)) ?? named[0];
    if (keep && keep.appliance !== 'stove') {
      const next: Appliance[] = [...new Set<Appliance>(['stove', keep.appliance])];
      return { next, note: `kitchen limited to ${keep.appliance.replace(/_/g, ' ')}` };
    }
    return { next: ['stove'], note: 'kitchen limited to a stove' };
  }

  if (negative && named.length === 1) {
    const drop = named[0].appliance;
    if (current.includes(drop)) {
      const next = current.filter((a) => a !== drop);
      // A kitchen with nothing — or with no stove — can cook exactly nothing,
      // and "0 meals" is not a useful answer. Keep the stove.
      if (next.length === 0 || !next.includes('stove')) return null;
      return { next, note: `no ${drop.replace(/_/g, ' ')}` };
    }
    return null;
  }

  // "we got an airfryer" / "have a microwave now" — add it.
  const added = named.map((n) => n.appliance).filter((a) => !current.includes(a));
  if (added.length > 0 && has(msg, 'have', 'got', 'bought', 'new', 'now', 'mil', 'aa')) {
    return {
      next: [...current, ...added],
      note: `added ${added.map((a) => a.replace(/_/g, ' ')).join(', ')}`,
    };
  }
  return null;
}

function detectDiet(msg: string, current: Diet): { next: Diet; note: string } | null {
  if (current === 'jain') return null;
  if (msg.includes('jain')) return { next: 'jain', note: 'Jain cooking (no onion, garlic or root vegetables)' };
  if (msg.includes('vegan')) return { next: 'vegan', note: 'vegan' };
  if (has(msg, 'no onion', 'without onion', 'onion nahi', 'no garlic', 'without garlic', 'no pyaz', 'pyaz nahi')) {
    return { next: 'jain', note: 'no onion or garlic (Jain-style)' };
  }
  if (has(msg, 'no egg', 'eggless', 'without egg')) return { next: current === 'nonveg' ? 'veg' : current, note: 'eggs left out' };
  if (has(msg, 'non veg', 'nonveg', 'non-veg', 'add chicken', 'chicken bhi', 'with chicken', 'allow chicken', 'mutton', 'fish')) {
    return { next: 'nonveg', note: 'non-vegetarian dishes allowed' };
  }
  if (has(msg, 'veg only', 'vegetarian', 'pure veg', 'sirf veg')) return { next: 'veg', note: 'vegetarian only' };
  return null;
}

function detectBudget(msg: string, current: number): { next: number; note: string } | null {
  const explicit = msg.match(/(?:₹|rs\.?|rupees?)\s?(\d{3,5})|(?:budget|paisa|paisaa|kharcha)\D{0,12}(\d{3,5})/);
  if (explicit) {
    const value = Number(explicit[1] ?? explicit[2]);
    if (value >= 50 && value !== current) return { next: value, note: `budget set to ₹${value}` };
  }
  if (has(msg, 'cheaper', 'cheap', 'sasta', 'sasti', 'saste', 'kam', 'reduce', 'tight', 'less', 'cut', 'bachao')) {
    return { next: Math.max(50, Math.round(current * 0.8)), note: 'a tighter budget' };
  }
  if (has(msg, 'more budget', 'increase', 'zyada', 'spend more', 'relax', 'raise')) {
    return { next: Math.round(current * 1.25), note: 'a roomier budget' };
  }
  return null;
}

function detectPeople(msg: string): { changes: Partial<Record<'adults' | 'children', number>>; note: string } | null {
  const adults = msg.match(/(\d{1,2})\s*(?:adults?|people|log|members?|bandar|jana)/);
  const kids = msg.match(/(\d{1,2})\s*(?:kids?|children|bachche|bacche|child)/);
  const total = msg.match(/(\d{1,2})\s*(?:persons?|people|log)/);
  if (!adults && !kids && !total) return null;

  const changes: Partial<Record<'adults' | 'children', number>> = {};
  if (adults) changes.adults = Math.min(20, Number(adults[1]));
  else if (total) changes.adults = Math.min(20, Number(total[1]));
  if (kids) changes.children = Math.min(20, Number(kids[1]));
  if (Object.keys(changes).length === 0) return null;
  const parts: string[] = [];
  if (changes.adults) parts.push(`${changes.adults} adults`);
  if (changes.children) parts.push(`${changes.children} children`);
  return { changes, note: `cooking for ${parts.join(' and ')}` };
}

function detectDays(msg: string): { next: number; note: string } | null {
  const match = msg.match(/(\d{1,2})\s*(?:days?|din)/);
  if (!match) return null;
  const days = Number(match[1]);
  if (days < 1 || days > 30) return null;
  return { next: days, note: `${days}-day plan` };
}

function detectGoal(msg: string, current: Goal): { next: Goal; note: string } | null {
  if (has(msg, 'protein', 'protein rich', 'body')) return { next: 'high_protein', note: 'more protein' };
  if (has(msg, 'weight', 'fat lose', 'lose', 'patla', 'vajan')) return { next: 'weight_loss', note: 'weight loss' };
  if (has(msg, 'muscle', 'gym', 'bulk')) return { next: 'muscle_gain', note: 'muscle gain' };
  if (has(msg, 'diabet', 'sugar', 'sugar control')) return { next: 'diabetic_friendly', note: 'diabetic-friendly' };
  if (has(msg, 'balanced', 'normal', 'simple')) {
    return current === 'balanced' ? null : { next: 'balanced', note: 'balanced meals' };
  }
  return null;
}

function detectTime(msg: string): { next: number; note: string } | null {
  const minutes = msg.match(/(\d{1,3})\s*(?:min|minutes|mins)/);
  if (minutes) {
    const value = Number(minutes[1]);
    if (value >= 5 && value <= 120) return { next: value, note: `under ${value} minutes on weekdays` };
  }
  if (has(msg, 'quick', 'fast', 'jaldi', 'time nahi', 'busy')) {
    return { next: 20, note: 'quick weekday cooking' };
  }
  return null;
}

/** "I have paneer, rice and dal at home" → pantry grams the engine can spend. */
function detectPantry(msg: string, ctx: AiContext): { pantry: Record<string, number>; note: string } | null {
  const hasStockPhrase = has(msg, 'have', 'hai', 'home', 'ghar', 'fridge', 'leftover', 'bacha', 'stock', 'rakha');
  if (!hasStockPhrase) return null;

  const pantry = matchPantry(ctx.message, ctx.ingredients);
  const named = Object.keys(pantry)
    .map((id) => ctx.ingredients.find((i) => i.id === id)?.name ?? id)
    .slice(0, 4);
  if (named.length === 0) return null;
  return { pantry, note: `using up ${named.join(', ')}${Object.keys(pantry).length > 4 ? ' and more' : ''} already at home` };
}

/** Which slot is being talked about. */
function detectSlot(msg: string, planSlots: MealSlot[]): MealSlot | null {
  for (const { slot, words } of SLOT_WORDS) {
    if (words.some((w) => msg.includes(w)) && planSlots.includes(slot)) return slot;
  }
  return null;
}

function detectDay(msg: string, planDays: number): number | null {
  const match = msg.match(/day\s*(\d{1,2})/);
  if (match) {
    const day = Number(match[1]);
    return day >= 1 && day <= planDays ? day : null;
  }
  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const index = days.findIndex((d) => msg.includes(d));
  if (index >= 0 && index + 1 <= planDays) return index + 1;
  return null;
}

/**
 * A dish named in the message, resolved against the shortlist.
 * Ties are broken deterministically (id match first, then cheapest, then the
 * shorter name) so "poha" always means the same dish — important because the
 * same word appears in several recipes ("Peanut poha", "Jain poha").
 */
function detectRecipe(msg: string, ctx: AiContext): { recipe_id: string; slots: MealSlot[]; score: number } | null {
  const found = new Map<string, { recipe_id: string; slots: Set<MealSlot>; score: number; cost: number; nameLength: number; idMatch: boolean }>();

  // Match against the whole safe pool, so "poha" finds poha even when it is not
  // in the shortlist's top 12.
  for (const [slot, entries] of Object.entries(ctx.pool ?? ctx.shortlist)) {
    for (const entry of entries) {
      const tokens = nameTokens(entry.name);
      const idTokens = entry.recipe_id.split('_').filter((t) => t.length >= 4 && !GENERIC_TOKENS.has(t));

      let score = 0;
      let idMatch = false;
      for (const token of tokens) if (msg.includes(token)) score = Math.max(score, token.length);
      for (const token of idTokens) {
        if (msg.includes(token)) {
          score = Math.max(score, token.length);
          if (msg.includes(` ${entry.recipe_id.replace(/_/g, ' ')} `) || msg.includes(` ${entry.recipe_id} `)) {
            idMatch = true;
          }
        }
      }
      if (score === 0) continue;

      const existing = found.get(entry.recipe_id);
      if (existing) {
        existing.slots.add(slot as MealSlot);
        existing.idMatch = existing.idMatch || idMatch;
      } else {
        found.set(entry.recipe_id, {
          recipe_id: entry.recipe_id,
          slots: new Set([slot as MealSlot]),
          score,
          cost: entry.cost_per_person_inr,
          nameLength: entry.name.length,
          idMatch,
        });
      }
    }
  }

  const ranked = [...found.values()].sort(
    (a, b) =>
      Number(b.idMatch) - Number(a.idMatch) ||
      b.score - a.score ||
      a.cost - b.cost ||
      a.nameLength - b.nameLength ||
      a.recipe_id.localeCompare(b.recipe_id),
  );
  const best = ranked[0];
  return best ? { recipe_id: best.recipe_id, slots: [...best.slots], score: best.score } : null;
}

/**
 * A dish the user named that this plan cannot cook.
 *
 * Without this, "put chicken biryani on day 3" in a veg plan quietly became
 * vegetable biryani and the reply claimed it had done what was asked. The spec
 * says refusals must be explicit, so a blocked dish is detected and named.
 */
function detectBlockedDish(
  msg: string,
  input: PlannerInput,
): { name: string; reason: string } | null {
  // Only a whole-name match counts ("chicken biryani"), and only when the
  // sentence is about a dish (a slot, a day, or an action verb). Loose matching
  // here misfires badly: "I have paneer and rice at home" is a stock report, and
  // "put poha on day 2" is a dish that *is* allowed — neither should be refused.
  const dishish =
    /(day|din|breakfast|nashta|lunch|dinner|snack|khana|put|add|set|swap|replace|banao|make)/.test(msg);
  if (!dishish) return null;

  let best: { name: string; reason: string; matched: number } | null = null;
  for (const recipe of RECIPES) {
    const tokens = nameTokens(recipe.name).filter((token) => token.length >= 4);
    const matched = tokens.filter((token) => msg.includes(token)).length;
    if (matched < 2 || matched <= (best?.matched ?? 0)) continue;

    const blockedByDiet = !dietAllowsRecipe(input.diet, recipe) || recipeBreaksDiet(recipe, input.diet);
    const blockedByKitchen = !appliancesAllowRecipe(recipe, input.appliances);
    if (!blockedByDiet && !blockedByKitchen) continue;

    best = {
      name: recipe.name,
      reason: blockedByDiet
        ? `not part of a ${input.diet} plan`
        : 'needs an appliance this kitchen does not have',
      matched,
    };
  }
  return best ? { name: best.name, reason: best.reason } : null;
}

export class RulesProvider implements AiProvider {
  readonly name = 'rules';

  async propose(ctx: AiContext): Promise<AiProposal> {
    const msg = norm(ctx.message);
    const input = ctx.plan.input;
    const notes: string[] = [];
    const changes: RebuildChanges = {};

    // "I have paneer at home" names an ingredient, not a dinner request — the
    // stock reading wins over the dish reading.
    const stockFirst = detectPantry(msg, ctx) !== null;

    // ---- 0. The named dish cannot be cooked here: refuse out loud ---------
    // Runs before the diet branch on purpose. "Put chicken biryani on day 3" is
    // a request for a dish, not a request to turn a veg plan non-veg; matching
    // the bare word "chicken" as a diet change would silently widen the diet,
    // which is the one thing this product must never do.
    const blocked = detectBlockedDish(msg, ctx.plan.input);
    if (blocked && !has(msg, 'no', 'remove', 'hata')) {
      const slot = detectSlot(msg, input.slots) ?? input.slots[0];
      const day = detectDay(msg, input.duration_days) ?? 1;
      const fallback = (ctx.shortlist[slot] ?? ctx.pool?.[slot] ?? [])[0];
      if (fallback) {
        return {
          reply: `${blocked.name} is ${blocked.reason}. I did not use it — day ${day} ${slot.replace('_', ' ')} is ${fallback.name} instead, and nothing else about the week changed.`,
          intent: { kind: 'swap_meal', day, slot, recipe_id: fallback.recipe_id },
          source: 'rules',
        };
      }
      return {
        reply: `${blocked.name} is ${blocked.reason}, and I have no ${slot.replace('_', ' ')} dish that could take its place.`,
        intent: { kind: 'none', reason: blocked.reason },
        source: 'rules',
      };
    }

    // ---- 0b. Meat or egg named inside a plan that excludes it ------------
    // "Put chicken biryani on day 3" in a veg plan must not (a) invent a
    // non-veg dish, or (b) quietly switch the household to non-veg. It gets an
    // explicit refusal and the instruction for how to actually get it.
    const forbiddenWord = MEAT_WORDS.find((word) => msg.includes(word));
    if (forbiddenWord && !dietAllowsWord(input.diet, forbiddenWord)) {
      const dietName = input.diet === 'egg' ? 'egg' : input.diet;
      return {
        reply: `${forbiddenWord[0].toUpperCase()}${forbiddenWord.slice(1)} is not part of a ${dietName} plan, so I have not added it. Say "make it non-veg" if you want the whole week to include it.`,
        intent: { kind: 'none', reason: `not part of a ${dietName} plan` },
        source: 'rules',
      };
    }

    // ---- 1. A specific dish was named: swap that meal -----------------------
    const recipe = stockFirst ? null : detectRecipe(msg, ctx);
    if (recipe && !has(msg, 'no', 'remove', 'hata', 'replace')) {
      const slot = detectSlot(msg, input.slots) ?? recipe.slots[0] ?? input.slots[0];
      if (recipe.slots.includes(slot) || !recipe.slots.length) {
        const day =
          detectDay(msg, input.duration_days) ??
          ctx.plan.meals.find((m) => m.slot === slot && m.recipe_id !== recipe.recipe_id)?.day ??
          1;
        const intent: AiIntent = { kind: 'swap_meal', day, slot, recipe_id: recipe.recipe_id };
        const chosen = (ctx.pool?.[slot] ?? ctx.shortlist[slot] ?? []).find(
          (e) => e.recipe_id === recipe.recipe_id,
        );
        return {
          reply: `Fine — ${chosen?.name ?? 'that dish'} on day ${day} for ${slot.replace('_', ' ')}.`,
          intent,
          source: 'rules',
        };
      }
    }

    // ---- 2. "no poha" / "remove poha" → cheapest alternative in that slot ---
    if (recipe && has(msg, 'no', 'remove', 'hata', 'replace', 'repeat')) {
      const slot = detectSlot(msg, input.slots) ?? recipe.slots[0] ?? input.slots[0];
      const alternatives = (ctx.pool?.[slot] ?? ctx.shortlist[slot] ?? []).filter(
        (e) => e.recipe_id !== recipe.recipe_id,
      );
      const cheapest = [...alternatives].sort((a, b) => a.cost_per_person_inr - b.cost_per_person_inr)[0];
      if (cheapest) {
        const day =
          detectDay(msg, input.duration_days) ??
          ctx.plan.meals.find((m) => m.slot === slot && m.recipe_id === recipe.recipe_id)?.day ??
          1;
        return {
          reply: `Understood — that dish is out of ${slot.replace('_', ' ')} on day ${day}.`,
          intent: { kind: 'swap_meal', day, slot, recipe_id: cheapest.recipe_id },
          source: 'rules',
        };
      }
    }

    // ---- 3. Input changes: budget, diet, kitchen, people, days, goal -------
    const budget = detectBudget(msg, input.budget_inr);
    if (budget) {
      changes.budget_inr = budget.next;
      notes.push(budget.note);
    }

    const diet = detectDiet(msg, input.diet);
    if (diet) {
      changes.diet = diet.next;
      notes.push(diet.note);
    }

    const appliances = detectAppliances(msg, input.appliances);
    if (appliances) {
      changes.appliances = appliances.next;
      notes.push(appliances.note);
    }

    const people = detectPeople(msg);
    if (people) {
      Object.assign(changes, people.changes);
      notes.push(people.note);
    }

    const days = detectDays(msg);
    if (days) {
      changes.duration_days = days.next;
      notes.push(days.note);
    }

    const goal = detectGoal(msg, input.goal);
    if (goal) {
      changes.goal = goal.next;
      notes.push(goal.note);
    }

    const time = detectTime(msg);
    if (time) {
      changes.max_time_weekday_min = time.next;
      notes.push(time.note);
    }

    const pantry = detectPantry(msg, ctx);
    if (pantry) {
      changes.pantry = { ...(input.pantry ?? {}), ...pantry.pantry };
      notes.push(pantry.note);
    }

    if (Object.keys(changes).length > 0) {
      const summary = notes.length > 1 ? `${notes.slice(0, -1).join(', ')} and ${notes.at(-1)}` : notes[0];
      return { reply: `Re-planning with ${summary}.`, intent: { kind: 'rebuild', changes }, source: 'rules' };
    }

    // ---- 4. Nothing actionable -------------------------------------------
    return {
      reply: 'I can change the budget, the diet, your kitchen, the number of people, or swap a dish — try “make it cheaper” or “no onion this week”.',
      intent: {
        kind: 'none',
        reason: 'No actionable change found in that message.',
      },
      source: 'rules',
    };
  }
}
