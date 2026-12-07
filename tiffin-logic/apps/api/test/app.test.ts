import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const specExample = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
};

describe('Tiffin Logic API', () => {
  let app: INestApplication;
  let planId: string;
  // When the suite runs against a real Supabase project (SUPABASE_URL set),
  // every plan it creates must be removed again — tests must never leave rows
  // in a shared database.
  const createdPlanIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    for (const id of new Set(createdPlanIds)) {
      await request(app.getHttpServer()).delete(`/plans/${id}`);
    }
    await app.close();
  });

  it('GET /health → ok', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('POST /plans → spec example: 14 meals, fits ₹1000, grocery list present', async () => {
    const res = await request(app.getHttpServer()).post('/plans').send(specExample);
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
    expect(res.body.meals).toHaveLength(14);
    expect(res.body.budget.fits_budget).toBe(true);
    expect(res.body.budget.total_eaten_cost_inr).toBeLessThanOrEqual(1000);
    expect(res.body.grocery_list.length).toBeGreaterThan(0);
    expect(res.body.validation.errors).toEqual([]);
    planId = res.body.id;
    createdPlanIds.push(planId);
  });

  it('POST /plans → a 14-day plan as a guest is 402 with the Plus feature named', async () => {
    const res = await request(app.getHttpServer()).post('/plans').send({ ...specExample, duration_days: 14 });
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: 'PlusRequired', feature: 'long_plans' });
  });

  it('GET /billing/plans → prices and the Plus feature list, signed out', async () => {
    const res = await request(app.getHttpServer()).get('/billing/plans');
    expect(res.status).toBe(200);
    expect(res.body.prices.monthly.price_inr).toBeGreaterThan(0);
    expect(res.body.features.map((f: { id: string }) => f.id)).toContain('household');
  });

  it('POST /grocery/quote → engine-priced extras, unknown items unpriced', async () => {
    const res = await request(app.getHttpServer()).post('/grocery/quote').send({ text: '1 kg sugar, dish soap' });
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ ingredient_id: 'sugar', qty_to_buy_g: 1000 });
    expect(res.body.items[0].cost_inr).toBeGreaterThan(0);
    expect(res.body.items[1]).toMatchObject({ ingredient_id: null, cost_inr: null });
  });

  it('GET /plans/:id → same plan back', async () => {
    const res = await request(app.getHttpServer()).get(`/plans/${planId}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(planId);
  });

  it('GET /plans/unknown → 404', async () => {
    const res = await request(app.getHttpServer()).get('/plans/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('POST /plans/:id/swap → meal replaced, cost recalculated', async () => {
    const before = await request(app.getHttpServer()).get(`/plans/${planId}`);
    const current = before.body.meals.find((m: { day: number; slot: string }) => m.day === 1 && m.slot === 'breakfast');
    const replacement = current.recipe_id === 'poha' ? 'upma' : 'poha';
    const res = await request(app.getHttpServer())
      .post(`/plans/${planId}/swap`)
      .send({ day: 1, slot: 'breakfast', recipe_id: replacement });
    expect(res.status).toBe(200);
    const swapped = res.body.meals.find((m: { day: number; slot: string }) => m.day === 1 && m.slot === 'breakfast');
    expect(swapped.recipe_id).toBe(replacement);
    expect(res.body.budget.total_eaten_cost_inr).not.toBe(before.body.budget.total_eaten_cost_inr);
  });

  it('POST /plans/:id/swap with unknown recipe → 400', async () => {
    const res = await request(app.getHttpServer())
      .post(`/plans/${planId}/swap`)
      .send({ day: 1, slot: 'breakfast', recipe_id: 'nope' });
    expect(res.status).toBe(400);
  });

  it('POST /plans with invalid input → 400 (no appliances, bad diet)', async () => {
    const res = await request(app.getHttpServer())
      .post('/plans')
      .send({ ...specExample, appliances: [], diet: 'keto' });
    expect(res.status).toBe(400);
  });

  it('POST /plans with own market prices → bill uses them; nonsense prices → 400', async () => {
    const ok = await request(app.getHttpServer())
      .post('/plans')
      .send({ ...specExample, price_overrides: { onion: 55 } });
    expect(ok.status).toBe(201);
    createdPlanIds.push(ok.body.id);
    const onion = ok.body.grocery_list.find((g: { ingredient_id: string }) => g.ingredient_id === 'onion');
    if (onion) {
      expect(onion.price_per_kg_inr).toBe(55);
      expect(onion.own_price).toBe(true);
    }

    for (const bad of [{ onion: 0 }, { onion: -3 }, { onion: '55' }, { 'Onion!': 55 }, []]) {
      const res = await request(app.getHttpServer()).post('/plans').send({ ...specExample, price_overrides: bad });
      expect(res.status).toBe(400);
    }
  });

  it('POST /plans with several diets → 201 inside the union; bad diets → 400', async () => {
    const ok = await request(app.getHttpServer())
      .post('/plans')
      .send({ ...specExample, diet: 'egg', diets: ['veg', 'egg'] });
    expect(ok.status).toBe(201);
    createdPlanIds.push(ok.body.id);
    expect(ok.body.validation.all_meals_within_diet).toBe(true);

    for (const bad of [[], ['veg', 'keto'], ['veg', 'veg'], 'veg']) {
      const res = await request(app.getHttpServer()).post('/plans').send({ ...specExample, diets: bad });
      expect(res.status).toBe(400);
    }
  });

  it('GET /recipes?diet=veg&slot=breakfast → only veg breakfast recipes', async () => {
    const res = await request(app.getHttpServer()).get('/recipes?diet=veg&slot=breakfast');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const r of res.body) {
      expect(r.diet).toBe('veg');
      expect(r.meal_type).toContain('breakfast');
    }
  });

  it('GET /recipes/soya_bhurji → cost + nutrition per serving', async () => {
    const res = await request(app.getHttpServer()).get('/recipes/soya_bhurji');
    expect(res.status).toBe(200);
    expect(res.body.cost_per_person_inr).toBeGreaterThan(0);
    expect(res.body.nutrition_per_serving.protein_g).toBeGreaterThan(15);
  });

  it('GET /ingredients → Ranchi price table', async () => {
    const res = await request(app.getHttpServer()).get('/ingredients');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(40);
    const atta = res.body.find((i: { id: string }) => i.id === 'atta');
    expect(atta.price_per_kg_inr).toBeGreaterThan(0);
  });
});
