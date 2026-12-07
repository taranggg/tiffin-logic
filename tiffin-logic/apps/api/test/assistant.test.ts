import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { quoteIngredient, type PlannerInput } from '@tiffin-logic/planner-engine';
import { AiService, InMemoryAiRepository, RulesProvider, type ClientAction } from '../src/modules/ai/index.js';
import { BillingService, InMemorySubscriptionsRepository } from '../src/modules/billing/index.js';
import { HouseholdsService, InMemoryHouseholdsRepository } from '../src/modules/households/index.js';
import { InMemoryPantryRepository, PantryService, matchPantryWithQuantities } from '../src/modules/pantry/index.js';
import { InMemoryPlansRepository, PlansService } from '../src/modules/plans/index.js';
import { INGREDIENTS } from '@tiffin-logic/planner-engine';
import type { AuthUser } from '../src/modules/auth/index.js';
import type { AppConfig } from '../src/config/index.js';

const INPUT: PlannerInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove', 'pressure_cooker'],
  diet: 'veg',
  goal: 'balanced',
} as PlannerInput;

const user: AuthUser = { id: 'user-assistant', email: 'a@tiffin.test' } as AuthUser;

function config(billing: Partial<AppConfig['billing']> = {}): AppConfig {
  return {
    port: 0,
    supabase: null,
    allowUnverifiedSignup: true,
    ai: null,
    billing: {
      freeAiDailyLimit: 50,
      plusAiDailyLimit: 100,
      freeSavedPlans: 3,
      freeMaxDays: 7,
      testPayments: true,
      ...billing,
    },
  } as AppConfig;
}

async function stack(opts: { plus?: boolean; billing?: Partial<AppConfig['billing']> } = {}) {
  const cfg = config(opts.billing);
  const subs = new InMemorySubscriptionsRepository();
  const billing = new BillingService(subs, cfg);
  const households = new HouseholdsService(new InMemoryHouseholdsRepository(), billing);
  const pantry = new PantryService(new InMemoryPantryRepository());
  const plans = new PlansService(new InMemoryPlansRepository(), households, billing);
  const ai = new AiService(new InMemoryAiRepository(), new RulesProvider(), plans, cfg, billing, pantry);
  if (opts.plus) await billing.checkout(user.id, 'monthly');
  const plan = await plans.create(INPUT as never, user.id);
  return { ai, plans, pantry, billing, households, plan };
}

const find = <T extends ClientAction['type']>(actions: ClientAction[], type: T) =>
  actions.find((a) => a.type === type) as Extract<ClientAction, { type: T }> | undefined;

describe('quantities in spoken lists', () => {
  it('reads kg, g, litres, half and counts, each for its own item', () => {
    expect(matchPantryWithQuantities('2 kg rice, half kg paneer, 6 eggs and 1 litre milk', INGREDIENTS)).toEqual({
      rice: 2000,
      paneer: 500,
      egg: 300,
      milk: 1000,
    });
  });

  it('does not read a unit out of the middle of a word ("dal" is not one litre)', () => {
    const grams = matchPantryWithQuantities('dal', INGREDIENTS);
    expect(Object.values(grams)).toEqual([500]);
  });
});

describe('assistant: the whole app by chat', () => {
  let s: Awaited<ReturnType<typeof stack>>;
  beforeEach(async () => {
    s = await stack();
  });

  it('adds to the pantry with the amounts said, and leaves the plan alone', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'add 2 kg rice and 500 g paneer to my pantry');
    const rows = await s.pantry.list(user.id);
    expect(rows.map((r) => [r.ingredient_id, r.qty_g])).toEqual(
      expect.arrayContaining([
        ['rice', 2000],
        ['paneer', 500],
      ]),
    );
    expect(turn.pantry).toHaveLength(2);
    expect((turn.plan as { budget: unknown }).budget).toEqual(s.plan.budget);
    expect(turn.reply).toMatch(/pantry/i);
  });

  it('"ran out of paneer" takes it out of the pantry; "what\'s in my pantry" lists it', async () => {
    await s.pantry.addItems(user.id, { paneer: 500, rice: 1000 });
    await s.ai.chat(user, s.plan.id, 'we ran out of paneer');
    expect((await s.pantry.list(user.id)).map((r) => r.ingredient_id)).toEqual(['rice']);
    const turn = await s.ai.chat(user, s.plan.id, "what's in my pantry?");
    expect(turn.reply).toMatch(/Rice[^,]*\(1 kg\)/);
  });

  it('adds shopping-list extras priced by the engine, and never prices what it does not know', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'add 2 kg sugar and dish soap to my shopping list');
    const add = find(turn.client_actions, 'grocery_add');
    const sugar = add?.items.find((i) => i.ingredient_id === 'sugar');
    const soap = add?.items.find((i) => i.ingredient_id === null);
    expect(sugar?.cost_inr).toBe(quoteIngredient('sugar', 2000)?.cost_inr);
    expect(soap).toMatchObject({ name: 'Dish Soap', cost_inr: null });
    // "sugar" alone used to read as a diabetic-friendly goal: the list request must not re-plan.
    expect((turn.plan as { input: PlannerInput }).input.goal).toBe('balanced');
  });

  it('ticks off what was bought', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'I bought onions and tomatoes');
    const mark = find(turn.client_actions, 'grocery_mark');
    expect(mark?.bought).toBe(true);
    expect(mark?.ingredient_ids).toEqual(expect.arrayContaining(['onion', 'tomato']));
  });

  it('"we bought an air fryer" is a kitchen change, not a shopping tick', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'we bought an air fryer');
    expect(find(turn.client_actions, 'grocery_mark')).toBeUndefined();
    expect((turn.plan as { input: PlannerInput }).input.appliances).toContain('airfryer');
  });

  it("marks today's dinner cooked using the phone's day, and answers \"what's for dinner tomorrow\"", async () => {
    const cooked = await s.ai.chat(user, s.plan.id, "I cooked today's dinner", { today_day: 2 });
    expect(find(cooked.client_actions, 'mark_cooked')).toEqual({
      type: 'mark_cooked',
      day: 2,
      slot: 'dinner',
      cooked: true,
    });

    const ask = await s.ai.chat(user, s.plan.id, "what's for dinner tomorrow?", { today_day: 2 });
    const dinner = s.plan.meals.find((m) => m.day === 3 && m.slot === 'dinner');
    expect(ask.reply).toContain(`Day 3: dinner is ${dinner?.recipe_name}`);
  });

  it('answers the budget with engine figures', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'how much does this plan cost?');
    expect(turn.reply).toContain(`₹${Math.round(s.plan.budget.total_eaten_cost_inr).toLocaleString('en-IN')}`);
    expect(turn.applied).toEqual([]);
  });

  it('opens screens, saves favourites and changes settings', async () => {
    const nav = await s.ai.chat(user, s.plan.id, 'open my shopping list');
    expect(find(nav.client_actions, 'navigate')).toEqual({ type: 'navigate', to: 'grocery' });
    const pantryNav = await s.ai.chat(user, s.plan.id, 'open my pantry');
    expect(find(pantryNav.client_actions, 'navigate')).toEqual({ type: 'navigate', to: 'pantry' });

    const meal = s.plan.meals[0];
    const fav = await s.ai.chat(user, s.plan.id, `save ${meal.recipe_name.split('(')[0]} to my favourites`);
    expect(find(fav.client_actions, 'favourite')).toEqual({ type: 'favourite', recipe_id: meal.recipe_id, on: true });

    const hindi = await s.ai.chat(user, s.plan.id, 'switch the app to hindi');
    expect(find(hindi.client_actions, 'settings')).toEqual({ type: 'settings', lang: 'hi' });

    const quiet = await s.ai.chat(user, s.plan.id, 'turn off reminders');
    expect(find(quiet.client_actions, 'settings')).toEqual({ type: 'settings', reminders: false });
  });

  it('does an app action and a plan change in one message', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'add rice to my pantry, then make it cheaper');
    expect(turn.applied.join(' ')).toMatch(/Pantry: added Rice/);
    expect(turn.applied.join(' ')).toMatch(/Budget → ₹800/);
  });

  it('works with no plan: builds one from words, and keeps pantry requests working', async () => {
    const pantryTurn = await s.ai.chat(user, null, 'add 1 kg atta to my pantry');
    expect(pantryTurn.plan).toBeNull();
    expect((await s.pantry.list(user.id))[0]).toMatchObject({ ingredient_id: 'atta', qty_g: 1000 });

    const turn = await s.ai.chat(user, null, 'make me a veg plan for ₹1500');
    const plan = turn.plan as { id: string; input: PlannerInput };
    expect(plan.input.budget_inr).toBe(1500);
    expect(plan.input.pantry).toMatchObject({ atta: 1000 }); // the saved pantry is folded in
    expect(find(turn.client_actions, 'navigate')).toEqual({ type: 'navigate', to: 'week' });
  });

  it('"make me a veg plan for ₹1000" builds a plan even when every answer matches the defaults', async () => {
    const turn = await s.ai.chat(user, null, 'make me a veg plan for ₹1000');
    expect((turn.plan as { input: PlannerInput } | null)?.input.budget_inr).toBe(1000);
  });

  it('"make my week cheaper" is an edit of this plan, not a new one', async () => {
    const turn = await s.ai.chat(user, s.plan.id, 'make my week cheaper');
    expect((turn.plan as { id: string }).id).toBe(s.plan.id);
  });

  it('with no plan and nothing actionable, says how to start one', async () => {
    const turn = await s.ai.chat(user, null, 'make it cheaper');
    expect(turn.plan).toBeNull();
    expect(turn.reply).toMatch(/do not have a plan/);
  });
});

describe('assistant: Plus limits', () => {
  it('free: "I have paneer at home" saves to the pantry and offers Plus instead of re-planning', async () => {
    const s = await stack();
    const turn = await s.ai.chat(user, s.plan.id, 'I have paneer at home');
    expect(turn.plus_required).toBe('fridge_replan');
    expect((turn.plan as { input: PlannerInput }).input.pantry ?? {}).not.toHaveProperty('paneer');
    expect((await s.pantry.list(user.id)).map((r) => r.ingredient_id)).toContain('paneer');
  });

  it('Plus: the same message re-plans the week around it', async () => {
    const s = await stack({ plus: true });
    const turn = await s.ai.chat(user, s.plan.id, 'I have paneer at home');
    expect(turn.plus_required).toBeUndefined();
    expect((turn.plan as { input: PlannerInput }).input.pantry).toHaveProperty('paneer');
  });

  it('free: a 14-day plan by chat is refused with the Plus feature named', async () => {
    const s = await stack();
    const turn = await s.ai.chat(user, s.plan.id, 'make it a 14 day plan');
    expect(turn.plus_required).toBe('long_plans');
    expect((turn.plan as { input: PlannerInput }).input.duration_days).toBe(7);
    // Must not claim a re-plan that did not happen.
    expect(turn.reply).not.toMatch(/Re-planning/);
    expect(turn.reply).toMatch(/part of Plus/);
  });

  it('free: fridge endpoint answers 402', async () => {
    const s = await stack();
    await expect(s.ai.fridge(user, s.plan.id, { text: 'paneer' })).rejects.toMatchObject({ status: 402 });
  });

  it('the daily AI allowance follows the tier', async () => {
    const free = await stack({ billing: { freeAiDailyLimit: 1 } });
    await free.ai.chat(user, free.plan.id, 'make it cheaper');
    await expect(free.ai.chat(user, free.plan.id, 'make it cheaper')).rejects.toBeInstanceOf(HttpException);
    expect((await free.ai.usage(user)).limit).toBe(1);

    const plus = await stack({ plus: true, billing: { freeAiDailyLimit: 1 } });
    await plus.ai.chat(user, plus.plan.id, 'make it cheaper');
    await plus.ai.chat(user, plus.plan.id, 'make it cheaper');
    expect((await plus.ai.usage(user)).limit).toBe(100);
  });
});

describe('billing: Free vs Plus', () => {
  it('starts free; test checkout unlocks every feature; cancel goes back', async () => {
    const s = await stack();
    const free = await s.billing.entitlements(user.id);
    expect(free.tier).toBe('free');
    expect(Object.values(free.features).every((v) => v === false)).toBe(true);

    const plus = await s.billing.checkout(user.id, 'yearly');
    expect(plus.tier).toBe('plus');
    expect(plus.store).toBe('test');
    expect(Object.values(plus.features).every(Boolean)).toBe(true);
    expect(plus.limits.saved_plans).toBeNull();

    expect((await s.billing.cancel(user.id)).tier).toBe('free');
  });

  it('refuses checkout when test payments are off (no free Plus in production)', async () => {
    const s = await stack({ billing: { testPayments: false } });
    await expect(s.billing.checkout(user.id, 'monthly')).rejects.toMatchObject({ status: 503 });
  });

  it('an expired Plus row counts as free', async () => {
    const subs = new InMemorySubscriptionsRepository();
    const billing = new BillingService(subs, config());
    await subs.upsert({
      user_id: 'u',
      plan: 'plus',
      status: 'active',
      renews_at: '2000-01-01T00:00:00Z',
      store: 'test',
    });
    expect(await billing.isPlus('u')).toBe(false);
  });

  it('free keeps 3 saved plans; the 4th answers 402 naming the feature', async () => {
    const s = await stack(); // one plan already
    await s.plans.create(INPUT as never, user.id);
    await s.plans.create(INPUT as never, user.id);
    const error = await s.plans.create(INPUT as never, user.id).catch((e) => e);
    expect(error.status).toBe(402);
    expect(error.getResponse()).toMatchObject({ error: 'PlusRequired', feature: 'unlimited_history' });
  });

  it('plans longer than 7 days need Plus, for guests too', async () => {
    const s = await stack();
    await expect(s.plans.create({ ...INPUT, duration_days: 14 } as never, null)).rejects.toMatchObject({ status: 402 });
    await s.billing.checkout(user.id, 'monthly');
    const long = await s.plans.create({ ...INPUT, duration_days: 14 } as never, user.id);
    expect(long.input.duration_days).toBe(14);
  });

  it('starting a household needs Plus; Plus can', async () => {
    const s = await stack();
    await expect(s.households.createOrGet(user)).rejects.toMatchObject({ status: 402 });
    await s.billing.checkout(user.id, 'monthly');
    expect((await s.households.createOrGet(user)).is_owner).toBe(true);
  });
});
