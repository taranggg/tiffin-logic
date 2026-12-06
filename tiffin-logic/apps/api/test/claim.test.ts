import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { InMemoryPlansRepository } from '../src/plans/in-memory-plans.repository.js';
import { PlansService } from '../src/plans/plans.service.js';
import type { HouseholdsService } from '../src/households/households.service.js';

/**
 * Guest → account migration.
 *
 * The failure this guards against is not exotic: someone builds a week, hits
 * "sign in to save it", signs up, and the plan is gone. Or worse, a leaked
 * guest link gets claimed by a stranger. Both are tested here.
 */

const input = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 2,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
};

const householdsStub = {
  householdIdsFor: async () => [],
  assertMember: async () => undefined,
} as unknown as HouseholdsService;

describe('Plans: claiming a guest plan', () => {
  let repo: InMemoryPlansRepository;
  let service: PlansService;

  beforeEach(() => {
    repo = new InMemoryPlansRepository();
    service = new PlansService(repo, householdsStub);
  });

  it('a guest plan becomes yours, with every number untouched', async () => {
    const guest = await service.create(input as never, null);
    expect(guest.user_id).toBeNull();

    const result = await service.claim({ plan_ids: [guest.id] }, 'user-a');
    expect(result.claimed).toEqual([guest.id]);
    expect(result.skipped).toEqual([]);

    const mine = await service.findOne(guest.id, 'user-a');
    expect(mine.user_id).toBe('user-a');
    // The engine's output is what was claimed, not a rebuild.
    expect(mine.budget.total_eaten_cost_inr).toBe(guest.budget.total_eaten_cost_inr);
    expect(mine.meals.map((m) => m.recipe_id)).toEqual(guest.meals.map((m) => m.recipe_id));
  });

  it('a plan that already belongs to someone else is left alone', async () => {
    const theirs = await service.create(input as never, 'user-b');

    const result = await service.claim({ plan_ids: [theirs.id] }, 'user-a');
    expect(result.claimed).toEqual([]);
    expect(result.skipped).toEqual([{ id: theirs.id, reason: 'belongs to another account' }]);

    const stillTheirs = await repo.findById(theirs.id);
    expect(stillTheirs?.user_id).toBe('user-b');
  });

  it('claiming your own plan twice is reported, not repeated', async () => {
    const guest = await service.create(input as never, null);
    await service.claim({ plan_ids: [guest.id] }, 'user-a');

    const again = await service.claim({ plan_ids: [guest.id] }, 'user-a');
    expect(again.claimed).toEqual([]);
    expect(again.already_yours).toEqual([guest.id]);
  });

  it('unknown ids and duplicates are handled without drama', async () => {
    const guest = await service.create(input as never, null);
    const result = await service.claim(
      { plan_ids: [guest.id, guest.id, '00000000-0000-4000-8000-000000000000'] },
      'user-a',
    );

    expect(result.claimed).toEqual([guest.id]); // deduped
    expect(result.skipped).toEqual([
      { id: '00000000-0000-4000-8000-000000000000', reason: 'no such plan' },
    ]);
  });

  it('a claimed plan appears in that account’s history', async () => {
    const guest = await service.create(input as never, null);
    await service.claim({ plan_ids: [guest.id] }, 'user-a');

    const history = await service.findAll('user-a');
    expect(history.map((p) => p.id)).toContain(guest.id);
    expect(await service.findAll('user-b')).toEqual([]);
  });
});

describe('POST /plans/claim', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  it('requires an account — a guest has nothing to claim it to', async () => {
    const res = await request(app.getHttpServer())
      .post('/plans/claim')
      .send({ plan_ids: ['00000000-0000-4000-8000-000000000000'] });
    expect(res.status).toBe(401);
  });

  it('rejects an empty list rather than pretending it did something', async () => {
    const res = await request(app.getHttpServer()).post('/plans/claim').send({ plan_ids: [] });
    // 401 (no token) or 400 (validation) — never a silent 200.
    expect([400, 401]).toContain(res.status);
  });
});
