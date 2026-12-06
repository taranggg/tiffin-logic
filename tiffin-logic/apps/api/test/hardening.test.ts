import type { INestApplication } from '@nestjs/common';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PlannerInput } from '@tiffin-logic/planner-engine';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { SupabaseRequestError, SupabaseRestClient } from '../src/common/index.js';
import { ConfigError, loadConfig } from '../src/config/index.js';
import type { AuthUser } from '../src/modules/auth/index.js';
import { HouseholdsService, InMemoryHouseholdsRepository, MAX_HOUSEHOLD_SIZE } from '../src/modules/households/index.js';
import { SupabasePantryRepository } from '../src/modules/pantry/index.js';
import { InMemoryPlansRepository, PlansService } from '../src/modules/plans/index.js';

const VEG_INPUT = {
  budget_inr: 1000,
  duration_days: 3,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
};

describe('HTTP hardening (e2e, in-memory)', () => {
  let app: INestApplication;
  let planId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    const res = await request(app.getHttpServer()).post('/plans').send(VEG_INPUT);
    planId = res.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses to swap a meat dish into a veg plan (diet guardrail)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/plans/${planId}/swap`)
      .send({ day: 1, slot: 'dinner', recipe_id: 'chicken_curry_rice' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/veg diet/);
  });

  it('refuses a dish that needs an appliance the kitchen lacks', async () => {
    const res = await request(app.getHttpServer())
      .post(`/plans/${planId}/swap`)
      .send({ day: 1, slot: 'breakfast', recipe_id: 'idli_sambar' });
    expect(res.status).toBe(400);
  });

  it.each([
    ['an absurd budget', { budget_inr: 1e12 }],
    ['too many adults', { adults: 10_000 }],
    ['duplicate slots', { slots: ['dinner', 'dinner'] }],
    ['a non-uuid household id', { household_id: 'not-a-uuid' }],
    ['a pantry with a negative quantity', { pantry: { rice: -5 } }],
    ['a pantry with junk keys', { pantry: { 'rice; drop table': 100 } }],
    ['an unknown field', { is_admin: true }],
  ])('rejects %s with 400', async (_label, patch) => {
    const res = await request(app.getHttpServer())
      .post('/plans')
      .send({ ...VEG_INPUT, ...patch });
    expect(res.status).toBe(400);
  });

  it('accepts every engine cuisine, including ones the old DTO missed', async () => {
    const res = await request(app.getHttpServer())
      .post('/plans')
      .send({ ...VEG_INPUT, cuisines: ['rajasthani', 'bihari'] });
    expect(res.status).toBe(201);
  });

  it('validates recipe list filters', async () => {
    expect((await request(app.getHttpServer()).get('/recipes?diet=carnivore')).status).toBe(400);
    expect((await request(app.getHttpServer()).get('/recipes?diet=veg&slot=dinner')).status).toBe(200);
  });

  it('returns one error shape with a request id, echoed in X-Request-Id', async () => {
    const res = await request(app.getHttpServer()).get('/plans/does-not-exist').set('X-Request-Id', 'trace-123');
    expect(res.status).toBe(404);
    expect(res.headers['x-request-id']).toBe('trace-123');
    expect(res.body).toMatchObject({ statusCode: 404, error: 'Not Found', requestId: 'trace-123', path: '/plans/does-not-exist' });
    expect(typeof res.body.message).toBe('string');
  });

  it('ignores an unsafe caller-supplied request id', async () => {
    const res = await request(app.getHttpServer()).get('/health').set('X-Request-Id', 'bad id with spaces');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('health reports mode without touching storage', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', persistence: 'memory', ai: 'rules' });
  });

  it('household routes reject malformed ids before reaching storage', async () => {
    // No auth configured in memory mode → the guard answers first; the point is
    // that nothing here can produce a 500.
    const res = await request(app.getHttpServer()).delete('/households/members/not-a-uuid');
    expect(res.status).toBeLessThan(500);
  });
});

describe('households invite rules', () => {
  const owner: AuthUser = { id: 'owner', email: 'owner@tiffin.test' };

  function stack() {
    const households = new HouseholdsService(new InMemoryHouseholdsRepository());
    const plans = new PlansService(new InMemoryPlansRepository(), households);
    return { households, plans };
  }

  it('counts pending invites toward the household cap', async () => {
    const { households } = stack();
    await households.createOrGet(owner);
    for (let i = 1; i < MAX_HOUSEHOLD_SIZE; i++) await households.invite(owner, `p${i}@tiffin.test`);
    await expect(households.invite(owner, 'one-too-many@tiffin.test')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lets the invitee decline an invitation addressed to them', async () => {
    const { households } = stack();
    await households.createOrGet(owner);
    const view = await households.invite(owner, 'cousin@tiffin.test');
    const invite = view.pending_invites.find((i) => i.email === 'cousin@tiffin.test')!;
    const cousin: AuthUser = { id: 'cousin', email: 'cousin@tiffin.test' };
    await households.revokeInvite(cousin, invite.id);
    // Declined: signing in later must not join them to the household.
    expect(await households.mine(cousin)).toBeNull();
  });

  it('does not let a stranger withdraw someone else’s invite', async () => {
    const { households } = stack();
    await households.createOrGet(owner);
    const view = await households.invite(owner, 'aunt@tiffin.test');
    const stranger: AuthUser = { id: 'stranger', email: 'stranger@tiffin.test' };
    await expect(households.revokeInvite(stranger, view.pending_invites[0].id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not let a member withdraw invites', async () => {
    const { households } = stack();
    await households.createOrGet(owner);
    await households.invite(owner, 'member@tiffin.test');
    const member: AuthUser = { id: 'member', email: 'member@tiffin.test' };
    await households.mine(member); // accepts
    const view = await households.invite(owner, 'later@tiffin.test');
    const pending = view.pending_invites.find((i) => i.email === 'later@tiffin.test')!;
    await expect(households.revokeInvite(member, pending.id)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('turns an engine input error into a 400 on reapply', async () => {
    const { plans } = stack();
    const plan = await plans.create(VEG_INPUT as never, null);
    await expect(plans.reapply(plan.id, { duration_days: 0 } as Partial<PlannerInput>)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('SupabaseRestClient', () => {
  it('turns a hung request into a SupabaseRequestError after the timeout', async () => {
    const hang = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const client = new SupabaseRestClient({ url: 'https://x.supabase.co', key: 'k', timeoutMs: 20 }, hang as never);
    const error = await client.rest('plans').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SupabaseRequestError);
    expect((error as SupabaseRequestError).status).toBe(0);
    expect((error as Error).message).toMatch(/timed out/);
  });

  it('reports a non-JSON success body instead of crashing', async () => {
    const html = vi.fn(async () => ({ ok: true, status: 200, text: async () => '<html>proxy</html>' }) as unknown as Response);
    const client = new SupabaseRestClient({ url: 'https://x.supabase.co/', key: 'k' }, html as never);
    await expect(client.rest('plans')).rejects.toBeInstanceOf(SupabaseRequestError);
    expect((html.mock.calls[0] as unknown[])[0]).toBe('https://x.supabase.co/rest/v1/plans');
  });
});

describe('SupabasePantryRepository.replace', () => {
  it('upserts before deleting stale rows, so a failure can never empty the pantry', async () => {
    const calls: Array<{ method: string; url: string }> = [];
    const impl = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ method: init.method ?? 'GET', url });
      return { ok: true, status: 200, text: async () => '[]' } as unknown as Response;
    });
    const repo = new SupabasePantryRepository({ url: 'https://x.supabase.co', key: 'k' }, impl as never);
    await repo.replace('11111111-1111-4111-8111-111111111111', [
      { ingredient_id: 'rice', qty_g: 500 },
      { ingredient_id: 'toor_dal', qty_g: 250 },
    ]);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toContain('on_conflict=user_id,ingredient_id');
    expect(calls[1].method).toBe('DELETE');
    expect(calls[1].url).toContain('ingredient_id=not.in.(rice,toor_dal)');
  });
});

describe('loadConfig validation', () => {
  it('rejects a non-numeric PORT', () => {
    expect(() => loadConfig({ PORT: 'eighty' } as NodeJS.ProcessEnv)).toThrow(ConfigError);
  });

  it('rejects a plain-http Supabase URL outside localhost', () => {
    expect(() =>
      loadConfig({ SUPABASE_URL: 'http://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' } as NodeJS.ProcessEnv),
    ).toThrow(/https/);
  });

  it('parses a CORS allow-list and defaults to reflecting any origin', () => {
    expect(loadConfig({ CORS_ORIGINS: 'https://a.app, https://b.app' } as NodeJS.ProcessEnv).corsOrigins).toEqual([
      'https://a.app',
      'https://b.app',
    ]);
    expect(loadConfig({} as NodeJS.ProcessEnv).corsOrigins).toBe(true);
  });

  it('rejects a zero AI daily limit', () => {
    expect(() => loadConfig({ AI_API_KEY: 'k', AI_DAILY_LIMIT: '0' } as NodeJS.ProcessEnv)).toThrow(ConfigError);
  });
});
