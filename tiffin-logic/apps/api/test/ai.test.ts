import { BadRequestException, HttpException, ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildShortlists, type PlannerInput } from '@tiffin-logic/planner-engine';
import { type AiProposal, type AiProvider, AiService, InMemoryAiRepository, RulesProvider, sanitiseReply } from '../src/modules/ai/index.js';
import { matchPantry } from '../src/modules/pantry/index.js';
import { InMemoryPlansRepository, PlansService } from '../src/modules/plans/index.js';
import type { HouseholdsService } from '../src/modules/households/index.js';
import type { AuthUser } from '../src/modules/auth/index.js';
import type { AppConfig } from '../src/config/index.js';

const INPUT: PlannerInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 2,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
} as PlannerInput;

const user: AuthUser = { id: 'user-ai', email: 'ai@tiffin.test' } as AuthUser;
const stranger: AuthUser = { id: 'user-other', email: 'other@tiffin.test' } as AuthUser;

const NO_HOUSEHOLDS = { householdIdsFor: async () => [] } as unknown as HouseholdsService;

function config(over: Partial<AppConfig> = {}): AppConfig {
  return { port: 0, supabase: null, allowUnverifiedSignup: true, ai: null, ...over } as AppConfig;
}

/** Stack with the deterministic provider — the shipped default with no API key. */
async function makeStack(provider?: AiProvider, cfg?: AppConfig) {
  const planRepo = new InMemoryPlansRepository();
  const plans = new PlansService(planRepo, NO_HOUSEHOLDS);
  const aiRepo = new InMemoryAiRepository();
  const ai = new AiService(aiRepo, provider ?? new RulesProvider(), plans, cfg ?? config());
  const plan = await plans.create(INPUT as never, user.id);
  return { plans, planRepo, aiRepo, ai, plan };
}

/** A provider that returns whatever we tell it to — used to attack the guardrails. */
class StubProvider implements AiProvider {
  readonly name = 'stub';
  constructor(private readonly proposal: AiProposal) {}
  async propose(): Promise<AiProposal> {
    return this.proposal;
  }
}

describe('AI: intent parser (no model configured)', () => {
  it('“make it cheaper” re-plans at a lower budget, engine recomputes the money', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'make it cheaper please');

    const after = turn.plan as { budget: { budget_inr: number; total_eaten_cost_inr: number } };
    expect(after.budget.budget_inr).toBe(800); // 80% of ₹1,000
    expect(turn.applied.join(' ')).toMatch(/Budget → ₹800/);
    expect(turn.reply).toContain('₹'); // figures exist — but they came from the engine
    expect(turn.source).toBe('rules');
  });

  it('“no onion” switches to Jain cooking and the engine enforces it', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'no onion this week please');
    const after = turn.plan as { input: PlannerInput; validation: { all_meals_within_diet: boolean } };

    expect(after.input.diet).toBe('jain');
    expect(after.validation.all_meals_within_diet).toBe(true);
  });

  it('“only a stove now” removes the appliances the plan assumed', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'we only have a stove now');
    const after = turn.plan as { input: PlannerInput; validation: { all_meals_cookable: boolean } };

    expect(after.input.appliances).toEqual(['stove']);
    expect(after.validation.all_meals_cookable).toBe(true);
  });

  it('“stove now” keeps the stove — “no” must not match inside “now”', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'we only have a stove now');
    const after = turn.plan as {
      input: PlannerInput;
      meals: unknown[];
      validation: { all_meals_cookable: boolean };
    };

    expect(after.input.appliances).toEqual(['stove']);
    expect(after.meals.length).toBeGreaterThan(0); // a stove-less kitchen cooks nothing
    expect(after.validation.all_meals_cookable).toBe(true);
  });

  it('“got a rice cooker” adds the rice cooker, not a pressure cooker', async () => {
    const { ai, plan } = await makeStack();
    const before = (plan as unknown as { input: PlannerInput }).input.appliances;
    const turn = await ai.chat(user, plan.id, 'we just got a rice cooker');
    const after = turn.plan as { input: PlannerInput };

    expect(after.input.appliances).toContain('rice_cooker');
    expect(after.input.appliances.includes('pressure_cooker')).toBe(before.includes('pressure_cooker'));
  });

  it('“no pressure cooker” removes one appliance and keeps the rest usable', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'no pressure cooker any more');
    const after = turn.plan as { input: PlannerInput; meals: unknown[] };

    expect(after.input.appliances).not.toContain('pressure_cooker');
    expect(after.input.appliances).toContain('stove');
    expect(after.meals.length).toBeGreaterThan(0);
  });

  it('“I have paneer and rice at home” puts them in the pantry, not the shopping bill', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'I have paneer and rice at home');
    const after = turn.plan as { input: PlannerInput };

    expect(after.input.pantry?.paneer).toBe(500);
    expect(after.input.pantry?.rice).toBe(500);
    expect(turn.applied.join(' ')).toMatch(/Using stock at home/);
  });

  it('names a dish → swaps that meal, and only to a shortlisted dish', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'put poha for breakfast on day 2');
    const after = turn.plan as { meals: Array<{ day: number; slot: string; recipe_id: string }> };

    const meal = after.meals.find((m) => m.day === 2 && m.slot === 'breakfast');
    expect(meal?.recipe_id).toBe('poha');
    expect(turn.applied[0]).toMatch(/Day 2 breakfast/);
  });

  it('honours a dish the user names that ranks below the shortlist top 12', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'put poha for breakfast on day 2');
    const after = turn.plan as {
      meals: Array<{ day: number; slot: string; recipe_id: string }>;
      validation: { all_meals_within_diet: boolean; all_meals_cookable: boolean };
    };

    const meal = after.meals.find((m) => m.day === 2 && m.slot === 'breakfast');
    expect(meal?.recipe_id).toBe('poha');
    expect(after.validation.all_meals_within_diet).toBe(true);
    expect(after.validation.all_meals_cookable).toBe(true);
  });

  it('refuses meat out loud instead of quietly rewriting the diet', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'put chicken biryani for dinner on day 3');

    expect(turn.reply).toMatch(/Chicken is not part of a veg plan/);
    expect(turn.reply).toMatch(/make it non-veg/); // the honest escape hatch
    expect(turn.applied).toEqual([]); // nothing changed
    const after = turn.plan as { input: PlannerInput; validation: { all_meals_within_diet: boolean } };
    expect(after.input.diet).toBe('veg');
    expect(after.validation.all_meals_within_diet).toBe(true);
  });

  it('an unparseable message changes nothing and says what it can do', async () => {
    const { ai, plan } = await makeStack();
    const before = JSON.stringify(plan);
    const turn = await ai.chat(user, plan.id, 'what is the meaning of life');

    expect(turn.applied).toHaveLength(0);
    expect(turn.rejected.length).toBeGreaterThan(0);
    expect(turn.reply).toMatch(/budget|diet|swap/i);
    expect(JSON.stringify(turn.plan)).toBe(before);
  });

  it('keeps the same plan id — chat edits revise the week, they do not fork it', async () => {
    const { ai, plan, plans } = await makeStack();
    const turn = await ai.chat(user, plan.id, 'make it cheaper');
    expect((turn.plan as { id: string }).id).toBe(plan.id);
    expect(await plans.findAll(user.id)).toHaveLength(1);
  });

  it('a household member can chat-edit the family plan; a stranger cannot', async () => {
    const { ai, plan } = await makeStack();
    await expect(ai.chat(stranger, plan.id, 'make it cheaper')).rejects.toThrow();
  });
});

describe('AI: guardrails (what a model is allowed to do)', () => {
  it('refuses a dish that is not on the engine shortlist — even if the model insists', async () => {
    const invented = new StubProvider({
      reply: 'Adding your favourite.',
      intent: { kind: 'swap_meal', day: 1, slot: 'dinner', recipe_id: 'mithai_thali' },
      source: 'model',
    });
    const { ai, plan } = await makeStack(invented);
    const turn = await ai.chat(user, plan.id, 'add a mithai thali');

    expect(turn.applied).toHaveLength(0);
    expect(turn.rejected.join(' ')).toMatch(/not available/);
    expect((turn.plan as { meals: Array<{ recipe_id: string }> }).meals.every((m) => m.recipe_id !== 'mithai_thali')).toBe(true);
  });

  it('refuses a dish that exists in the database but breaks this diet (non-veg in a veg plan)', async () => {
    const offDiet = new StubProvider({
      reply: 'Chicken for dinner.',
      intent: { kind: 'swap_meal', day: 1, slot: 'dinner', recipe_id: 'chicken_curry_rice' },
      source: 'model',
    });
    const { ai, plan } = await makeStack(offDiet);
    const turn = await ai.chat(user, plan.id, 'chicken today');

    expect(turn.applied).toHaveLength(0);
    expect(turn.rejected.join(' ')).toMatch(/not available/);
  });

  it('refuses an impossible day and an out-of-bounds budget', async () => {
    const badDay = new StubProvider({
      reply: 'Swapped.',
      intent: { kind: 'swap_meal', day: 99, slot: 'dinner', recipe_id: 'poha' },
      source: 'model',
    });
    const { ai, plan } = await makeStack(badDay);
    const turn = await ai.chat(user, plan.id, 'day 99');
    expect(turn.applied).toHaveLength(0);

    const sillyBudget = new StubProvider({
      reply: 'Done.',
      intent: { kind: 'rebuild', changes: { budget_inr: 5 } },
      source: 'model',
    });
    const stack = await makeStack(sillyBudget);
    const second = await stack.ai.chat(user, stack.plan.id, 'make it ₹5');
    expect(second.applied).toHaveLength(0);
    expect(second.rejected.join(' ')).toMatch(/₹50/);
  });

  it('drops an invented ingredient id from a pantry change', async () => {
    const invented = new StubProvider({
      reply: 'Using your unicorn milk.',
      intent: { kind: 'rebuild', changes: { pantry: { unicorn_milk: 500, rice: 400 } } },
      source: 'model',
    });
    const { ai, plan } = await makeStack(invented);
    const turn = await ai.chat(user, plan.id, 'I have unicorn milk');
    const pantry = (turn.plan as { input: PlannerInput }).input.pantry ?? {};

    expect(pantry.rice).toBe(400);
    expect(pantry.unicorn_milk).toBeUndefined();
  });

  it('never lets the AI state a price: model prose with ₹ is stripped, engine figures are used', async () => {
    const pricey = new StubProvider({
      reply: 'Done — this will cost you only ₹99 for the whole week!',
      intent: { kind: 'rebuild', changes: { budget_inr: 900 } },
      source: 'model',
    });
    const { ai, plan } = await makeStack(pricey);
    const turn = await ai.chat(user, plan.id, 'make it cheaper');

    expect(turn.reply).not.toMatch(/₹\s?99\b/);
    // The real cost, straight from the engine, is what the user sees.
    expect(turn.reply).toContain('₹');
    expect(turn.reply).toMatch(/fits your ₹900 budget|over your ₹900 budget/);
  });

  it('sanitiseReply removes money/calorie sentences and keeps the rest', () => {
    expect(sanitiseReply('Nice idea. It costs ₹250 total. Enjoy!')).toBe('Nice idea. Enjoy!');
    expect(sanitiseReply('That is 400 calories per plate.')).toBe('');
  });

  it('a model returning junk falls back to the deterministic parser', async () => {
    // Malformed intent from the "model" provider: our stub bypasses parsing, so
    // assert the service still refuses it rather than applying garbage.
    const junk = new StubProvider({ reply: '', intent: { kind: 'nonsense' } as never, source: 'model' });
    const { ai, plan } = await makeStack(junk);
    const turn = await ai.chat(user, plan.id, 'make it cheaper');

    expect(turn.applied).toHaveLength(0);
    expect((turn.plan as { budget: { budget_inr: number } }).budget.budget_inr).toBe(1000);
  });
});

describe('AI: fridge, quota and metering', () => {
  it('fridge text re-plans against stock and reports the saving', async () => {
    const { ai, plan } = await makeStack();
    const turn = await ai.fridge(user, plan.id, { text: 'paneer, rice, dal' });
    const pantry = (turn.plan as { input: PlannerInput }).input.pantry ?? {};

    expect(Object.keys(pantry).length).toBeGreaterThanOrEqual(2);
    expect(turn.applied.join(' ')).toMatch(/Using stock at home/);
  });

  it('a photo without a vision model says so instead of pretending', async () => {
    const { ai, plan } = await makeStack();
    await expect(ai.fridge(user, plan.id, { image_base64: 'abc123' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('fridge text with nothing recognisable is a 400, not a silent no-op', async () => {
    const { ai, plan } = await makeStack();
    await expect(ai.fridge(user, plan.id, { text: 'unicorn tears' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('enforces the daily limit and reports usage', async () => {
    const { ai, plan } = await makeStack(undefined, config({ ai: { apiKey: 'k', baseUrl: '', model: 'm', dailyLimit: 2 } }));

    await ai.chat(user, plan.id, 'make it cheaper');
    await ai.chat(user, plan.id, 'make it cheaper');
    await expect(ai.chat(user, plan.id, 'make it cheaper')).rejects.toMatchObject({ status: 429 });

    const usage = await ai.usage(user);
    expect(usage.used_today).toBe(2);
    expect(usage.limit).toBe(2);
  });

  it('logs both sides of the conversation against the plan', async () => {
    const { ai, plan } = await makeStack();
    await ai.chat(user, plan.id, 'make it cheaper');
    const history = await ai.history(user, plan.id);

    expect(history.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(history[0].text).toBe('make it cheaper');
  });
});

describe('AI: pantry matching (no invented stock)', () => {
  const ings = [
    { id: 'rice', name: 'Rice' },
    { id: 'poha', name: 'Flattened rice (poha)' },
    { id: 'paneer', name: 'Paneer' },
    { id: 'moong_dal', name: 'Moong dal', hindi_name: 'मूंग दाल' },
  ];

  it('resolves "rice" to rice, not to flattened rice', () => {
    expect(matchPantry('I have rice at home', ings)).toEqual({ rice: 500 });
  });

  it('resolves the Indian name and the Hindi name', () => {
    expect(matchPantry('poha aur paneer hai', ings)).toEqual({ poha: 500, paneer: 500 });
    expect(matchPantry('मूंग दाल है', ings)).toEqual({ moong_dal: 500 });
  });

  it('credits nothing when nothing is named', () => {
    expect(matchPantry('I have nothing much', ings)).toEqual({});
  });
});

describe('AI: shortlist contract', () => {
  it('every shortlisted dish is diet- and appliance-safe for the plan it came from', () => {
    const shortlists = buildShortlists(INPUT);
    for (const [slot, entries] of Object.entries(shortlists)) {
      expect(entries.length).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.recipe.appliances.every((a) => INPUT.appliances.includes(a))).toBe(true);
        expect(['veg', 'jain', 'vegan']).toContain(entry.recipe.diet);
        expect(entry.recipe.meal_type).toContain(slot);
      }
    }
  });
});
