import { RECIPES, type MealSlot, type PlannerInput } from '@tiffin-logic/planner-engine';
import {
  matchPantry,
  matchPantryWithQuantities,
  splitItemList,
  type PantryIngredient,
} from '../../pantry/pantry-matcher.js';
import type { AssistantAction, NavTarget } from '../ai.types.js';

/**
 * The app-wide half of the assistant: everything a person can do by tapping,
 * said in words instead — "add 2 kg rice to my pantry", "I bought the onions",
 * "mark today's dinner cooked", "open my shopping list", "switch to Hindi".
 *
 * Deterministic on purpose, like the rules provider: it costs nothing, works
 * offline from any model, and cannot invent an ingredient or a dish — every id
 * it emits comes from the engine's own tables. Requests about the *plan*
 * ("make it cheaper", "swap dinner to poha") are left alone and go on to the
 * plan provider; a message can mix both ("add rice to my pantry, then make it
 * cheaper") and each clause goes where it belongs.
 */

export interface AssistantParseContext {
  message: string;
  plan: {
    input: PlannerInput;
    meals: Array<{ day: number; slot: MealSlot; recipe_id: string; recipe_name: string }>;
  } | null;
  /** Which plan day "today" is, from the phone. */
  todayDay?: number;
  ingredients: PantryIngredient[];
}

export interface AssistantParse {
  actions: AssistantAction[];
  /** Questions back to the person when a clause was understood but incomplete. */
  asks: string[];
  /** Clauses this parser did not claim: they go to the plan provider. */
  unhandled: string[];
}

const SLOT_WORDS: Array<{ slot: MealSlot; words: RegExp }> = [
  { slot: 'breakfast', words: /\b(breakfast|nashta|nasta|morning)\b/ },
  { slot: 'lunch', words: /\b(lunch|dopahar|tiffin)\b/ },
  { slot: 'evening_snack', words: /\b(snacks?|evening|shaam)\b/ },
  { slot: 'dinner', words: /\b(dinner|raat|night|supper)\b/ },
];

const GENERIC = new Set(['with', 'and', 'rice', 'curry', 'bowl', 'the', 'plain', 'masala', 'style', 'quick']);

/** Lower-case, punctuation to spaces, padded — Devanagari letters and marks kept. */
export function normAssistant(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{M}\p{N}₹.\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** "add rice to pantry. then make it cheaper" → two clauses. Item lists keep their commas. */
export function splitClauses(message: string): string[] {
  return message
    .split(/(?:\.\s+|;|\n|\s+(?:and then|then|also|phir|uske baad)\s+)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

function slotIn(msg: string, plan: AssistantParseContext['plan']): MealSlot | null {
  for (const { slot, words } of SLOT_WORDS) {
    if (words.test(msg) && (!plan || plan.input.slots.includes(slot))) return slot;
  }
  return null;
}

function dayIn(msg: string, ctx: AssistantParseContext): number | null {
  const days = ctx.plan?.input.duration_days ?? 30;
  const inRange = (d: number) => (d >= 1 && d <= days ? d : null);
  const m = msg.match(/\bday\s*(\d{1,2})\b/);
  if (m) return inRange(Number(m[1]));
  const today = ctx.todayDay ?? 1;
  if (/\b(today|todays|aaj)\b/.test(msg)) return inRange(today);
  if (/\b(tomorrow|tomorrows|kal)\b/.test(msg)) return inRange(today + 1);
  if (/\byesterday\b/.test(msg)) return inRange(today - 1);
  return null;
}

function nameTokens(name: string): string[] {
  return normAssistant(name.split('(')[0] ?? name)
    .trim()
    .split(' ')
    .filter((t) => t.length >= 4 && !GENERIC.has(t));
}

/** A dish named in the message: plan meals first, then the whole recipe table. */
export function findRecipe(msg: string, ctx: AssistantParseContext): string | null {
  const inPlan = new Set(ctx.plan?.meals.map((m) => m.recipe_id) ?? []);
  let best: { id: string; score: number; inPlan: boolean; len: number } | null = null;
  for (const recipe of RECIPES) {
    const tokens = nameTokens(recipe.name);
    let score = 0;
    for (const t of tokens) if (msg.includes(` ${t} `) || msg.includes(` ${t}s `)) score += t.length;
    if (score === 0) continue;
    const candidate = { id: recipe.id, score, inPlan: inPlan.has(recipe.id), len: recipe.name.length };
    if (
      !best ||
      candidate.score > best.score ||
      (candidate.score === best.score && candidate.inPlan && !best.inPlan) ||
      (candidate.score === best.score && candidate.inPlan === best.inPlan && candidate.len < best.len)
    ) {
      best = candidate;
    }
  }
  if (best) return best.id;
  // "today's dinner" with no dish name: the meal in that spot.
  const slot = slotIn(msg, ctx.plan);
  const day = dayIn(msg, ctx);
  if (ctx.plan && slot) {
    const meal = ctx.plan.meals.find((m) => m.slot === slot && m.day === (day ?? ctx.todayDay ?? 1));
    if (meal) return meal.recipe_id;
  }
  return null;
}

/** Strip the command so only the items remain: "add 2 kg rice to my pantry" → "2 kg rice". */
function itemsText(clause: string, extra: RegExp): string {
  return clause
    .replace(extra, ' ')
    .replace(
      /\b(please|pls|can you|could you|i|we|have|has|just|my|our|the|to|from|in|into|on|of|some|also|add|put|remove|delete|take|out|off|mark|as|it|is|are|all|me|kar|do|karo|de|dena)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const NAV_WORDS: Array<{ to: NavTarget; re: RegExp }> = [
  { to: 'plus', re: /\b(plus|upgrade|premium|subscription|subscribe|pro plan)\b/ },
  { to: 'household', re: /\b(household|family|parivar)\b/ },
  { to: 'favourites', re: /\b(favourites|favorites|saved recipes|saved dishes)\b/ },
  { to: 'profile', re: /\b(profile|account|settings|history|past weeks|past plans)\b/ },
  { to: 'pantry', re: /\b(pantry|stock)\b/ },
  { to: 'grocery', re: /\b(grocery|groceries|shopping|list)\b/ },
  { to: 'planner', re: /\b(planner|plan form)\b/ },
  { to: 'week', re: /\b(plan|week|menu|meals|home)\b/ },
];

const CHANGE_VERBS =
  /\b(swap|change|replace|instead|make it|set|increase|decrease|raise|lower|reduce|cheaper|costlier|more|less|add|put|no|without|only)\b/;

/** One clause → zero or more actions (or a question back). */
function parseClause(clause: string, ctx: AssistantParseContext, out: AssistantParse): boolean {
  const msg = normAssistant(clause);
  const push = (a: AssistantAction) => out.actions.push(a);
  const needPlan = (what: string) => {
    if (ctx.plan) return true;
    out.asks.push(`You do not have a plan yet, so I cannot ${what}. Say "make me a plan" to start one.`);
    return false;
  };

  // ---- help ---------------------------------------------------------------
  if (/\b(what can you do|help me|how does this work|what do you do|madad)\b/.test(msg) || msg.trim() === 'help') {
    push({ type: 'answer', topic: 'help' });
    return true;
  }

  // ---- settings: reminders, language ---------------------------------------
  if (/\b(reminders?|notifications?|alerts?)\b/.test(msg)) {
    const off = /\b(off|stop|disable|band|mute|no more|dont|do not)\b/.test(msg);
    push({ type: 'settings', reminders: !off });
    return true;
  }
  const langVerb = /\b(switch|change|language|bhasha|speak|talk|use|in)\b/;
  if (/(\bhindi\b|हिंदी|हिन्दी)/.test(msg) && langVerb.test(msg)) {
    push({ type: 'settings', lang: 'hi' });
    return true;
  }
  if (/\benglish\b/.test(msg) && langVerb.test(msg)) {
    push({ type: 'settings', lang: 'en' });
    return true;
  }

  // ---- a whole new plan -----------------------------------------------------
  // "make me a veg plan for ₹1000", "build a new weekly menu". Only "a/an/new": "make my week cheaper" is an edit.
  const askForPlan =
    /\b(make|create|build|start|give|banao|bana do)( me| us)? (a|an|new)\b[^.]{0,40}\b(plan|week|menu)\b/.test(msg);
  if (
    askForPlan ||
    /\b((new|fresh|another) (plan|week|menu|meal plan)|start over|start again|plan (a|my|the) (new )?(week|month)|plan my meals|naya plan)\b/.test(
      msg,
    )
  ) {
    push({ type: 'create_plan', changes: {} });
    return true;
  }

  // ---- share the shopping list ---------------------------------------------
  if (/\b(share|send|whatsapp|forward)\b/.test(msg) && /\b(list|grocery|groceries|shopping)\b/.test(msg)) {
    push({ type: 'share_grocery', via: /\bwhatsapp\b/.test(msg) ? 'whatsapp' : 'share' });
    return true;
  }

  // ---- pantry --------------------------------------------------------------
  const pantryWord = /\b(pantry|stock|kitchen shelf)\b/.test(msg);
  const ranOut = /\b(ran out of|run out of|out of|used up|khatam)\b/.test(msg);
  if (pantryWord || (ranOut && !/\b(time|budget|money)\b/.test(msg))) {
    if (/\b(clear|empty|reset|wipe)\b/.test(msg)) {
      push({ type: 'pantry_clear' });
      return true;
    }
    const removing = ranOut || /\b(remove|delete|take out|hata|nikal|no more)\b/.test(msg);
    const text = itemsText(
      clause,
      /\b(pantry|stock|kitchen shelf|ran out of|run out of|out of|used up|khatam|hatao|hata|nikalo|nikal)\b/gi,
    );
    if (removing) {
      const ids = Object.keys(matchPantry(text, ctx.ingredients));
      if (ids.length === 0)
        out.asks.push('Which items should I take out of your pantry? Try "remove paneer from my pantry".');
      else push({ type: 'pantry_remove', ingredient_ids: ids });
      return true;
    }
    const adding = /\b(add|put|bought|got|have)\b/.test(msg);
    if (/\b(open|go to|goto|take me|dikhao|kholo|navigate)\b/.test(msg) && !adding) {
      push({ type: 'navigate', to: 'pantry' });
      return true;
    }
    const asking = /\b(what|whats|show|list|kya|see|view|check)\b/.test(msg) && !adding;
    if (asking) {
      push({ type: 'answer', topic: 'pantry' });
      return true;
    }
    const items = matchPantryWithQuantities(text, ctx.ingredients);
    if (Object.keys(items).length === 0) {
      out.asks.push('I did not recognise those items. Try "add 2 kg rice and 500 g paneer to my pantry".');
    } else {
      push({ type: 'pantry_add', items });
    }
    return true;
  }

  // ---- shopping list -------------------------------------------------------
  const listWord = /\b(grocery|groceries|shopping|list|basket|cart)\b/.test(msg);
  const untick = /\b(untick|uncheck|unmark|clear (the |all |my )?ticks|reset ticks|not bought)\b/.test(msg);
  // "got" only counts with the list in view: "we got a rice cooker" is about the kitchen, not shopping.
  const bought =
    /\b(bought|purchased|picked up|le liya|kharid liya|kharida)\b/.test(msg) ||
    (/\b(got|tick|check off)\b/.test(msg) && listWord);
  if (untick || bought) {
    const all = /\b(all|everything|sab|sabkuch|whole list)\b/.test(msg);
    const text = itemsText(
      clause,
      /\b(bought|got|purchased|picked up|le liya|kharid liya|kharida|untick|uncheck|unmark|tick|check|clear|ticks|reset|not|grocery|groceries|shopping|list|basket|cart|already|everything|whole)\b/gi,
    );
    const ids = all ? 'all' : Object.keys(matchPantry(text, ctx.ingredients));
    if (ids !== 'all' && ids.length === 0) {
      if (untick) push({ type: 'grocery_mark', ingredient_ids: 'all', bought: false });
      // "We bought an air fryer" is about the kitchen: let the plan provider have it.
      else return false;
    } else {
      push({ type: 'grocery_mark', ingredient_ids: ids, bought: !untick });
    }
    return true;
  }
  // Bare "need" is not enough: "I need more protein" is a plan request, not a shopping item.
  const buyVerb = /\b(buy|need to buy|kharidna|lana hai)\b/.test(msg);
  if (listWord || buyVerb) {
    if (/\b(how much|total|cost|kitna|bill|spend)\b/.test(msg)) {
      push({ type: 'answer', topic: 'grocery' });
      return true;
    }
    if (listWord && /\b(clear|empty|wipe)\b/.test(msg)) {
      push({ type: 'grocery_clear_extras' });
      return true;
    }
    const text = itemsText(
      clause,
      /\b(grocery|groceries|shopping|list|basket|cart|need to buy|buy|need|lana|lena|kharidna|items?)\b/gi,
    );
    if (/\b(remove|delete|hata|take off|cross off|strike)\b/.test(msg)) {
      const names = splitItemList(text);
      if (names.length === 0) out.asks.push('Which item should I take off the list?');
      else push({ type: 'grocery_remove', names });
      return true;
    }
    if (/\b(add|put|include|write|buy|need|lana|lena|kharidna)\b/.test(msg)) {
      if (!text) out.asks.push('What should I add to the shopping list?');
      else push({ type: 'grocery_add', text });
      return true;
    }
    if (listWord) {
      push({ type: 'navigate', to: 'grocery' });
      return true;
    }
  }

  // ---- cooked --------------------------------------------------------------
  if (
    /\b(cooked|made|have made|bana liya|banaya|bana diya|done cooking|finished cooking|ate|kha liya|eaten)\b/.test(msg)
  ) {
    if (!needPlan('mark a meal cooked')) return true;
    const cooked = !/\b(not|didnt|did not|havent|have not|undo|nahi|unmark)\b/.test(msg);
    const day = dayIn(msg, ctx) ?? ctx.todayDay ?? 1;
    let slot = slotIn(msg, ctx.plan);
    if (!slot) {
      const recipe = findRecipe(msg, ctx);
      slot = ctx.plan!.meals.find((m) => m.day === day && m.recipe_id === recipe)?.slot ?? null;
    }
    if (!slot)
      out.asks.push(
        `Which meal on day ${day} did you cook: ${ctx.plan!.input.slots.map((s) => s.replace('_', ' ')).join(', ')}?`,
      );
    else push({ type: 'mark_cooked', day, slot, cooked });
    return true;
  }

  // ---- favourites ----------------------------------------------------------
  if (
    /\b(favourite|favorite|favourites|favorites|bookmark|heart|unfavourite|unfavorite)\b/.test(msg) &&
    !/\b(open|show|go to|see|view)\b/.test(msg)
  ) {
    const on = !/\b(remove|unfavourite|unfavorite|delete|unheart|un heart|not)\b/.test(msg);
    const recipe = findRecipe(msg, ctx);
    if (!recipe) out.asks.push('Which dish? Try "save poha to my favourites".');
    else push({ type: 'favourite', recipe_id: recipe, on });
    return true;
  }

  // ---- recipes and cook mode ------------------------------------------------
  const cookMode = /\b(start cooking|cook mode|cooking mode|lets cook|let us cook|cook now)\b/.test(msg);
  const recipeAsk =
    /\b(how (do i|to|can i) (make|cook|prepare)|recipe|kaise banate|kaise banaye|kaise banau|method for)\b/.test(msg);
  if (cookMode || recipeAsk) {
    const recipe = findRecipe(msg, ctx);
    if (!recipe) {
      out.asks.push('Which dish? Try "how do I make poha".');
      return true;
    }
    const day = dayIn(msg, ctx) ?? undefined;
    const slot = slotIn(msg, ctx.plan) ?? undefined;
    push({ type: 'navigate', to: cookMode ? 'cook' : 'recipe', recipe_id: recipe, day, slot });
    return true;
  }

  // ---- questions about the plan ---------------------------------------------
  const question = /\b(what|whats|which|kya|tell me|show me)\b/.test(msg);
  if (
    question &&
    /\b(breakfast|lunch|dinner|snacks?|eat|eating|menu|cook|cooking|khana|today|tomorrow|day \d{1,2}|meals?)\b/.test(
      msg,
    ) &&
    !CHANGE_VERBS.test(msg)
  ) {
    if (!needPlan('tell you the menu')) return true;
    push({
      type: 'answer',
      topic: 'meals',
      day: dayIn(msg, ctx) ?? ctx.todayDay ?? 1,
      slot: slotIn(msg, ctx.plan) ?? undefined,
    });
    return true;
  }
  if (
    /\b(how much|cost|costs|spend|spent|budget left|money left|kitna|kharcha)\b/.test(msg) &&
    !CHANGE_VERBS.test(msg) &&
    !/\d/.test(msg)
  ) {
    if (!needPlan('price it')) return true;
    push({ type: 'answer', topic: 'budget' });
    return true;
  }

  // ---- open a screen ---------------------------------------------------------
  if (
    /\b(open|show|go to|goto|take me|see|view|dikhao|kholo|jao|navigate)\b/.test(msg) ||
    /\b(upgrade|subscribe)\b/.test(msg)
  ) {
    const target = NAV_WORDS.find((n) => n.re.test(msg));
    if (target) {
      push({ type: 'navigate', to: target.to });
      return true;
    }
  }

  return false;
}

/**
 * Null when nothing in the message is an app action — the plan provider takes
 * it from there, exactly as before this parser existed.
 */
export function parseAssistant(ctx: AssistantParseContext): AssistantParse | null {
  const out: AssistantParse = { actions: [], asks: [], unhandled: [] };
  for (const clause of splitClauses(ctx.message)) {
    if (!parseClause(clause, ctx, out)) out.unhandled.push(clause);
  }
  if (out.actions.length === 0 && out.asks.length === 0) return null;
  return out;
}
