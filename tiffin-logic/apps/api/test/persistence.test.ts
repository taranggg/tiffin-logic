import { describe, expect, it, vi } from 'vitest';
import { buildPlan } from '@tiffin-logic/planner-engine';
import { InMemoryPlansRepository } from '../src/plans/in-memory-plans.repository.js';
import { SupabasePlansRepository } from '../src/plans/supabase-plans.repository.js';
import { loadConfig } from '../src/config/app-config.js';
import type { StoredPlan } from '../src/plans/plans.repository.js';

function makePlan(overrides: Partial<StoredPlan> = {}): StoredPlan {
  const result = buildPlan({
    budget_inr: 1000,
    duration_days: 3,
    slots: ['breakfast', 'dinner'],
    adults: 1,
    children: 0,
    appliances: ['stove'],
    diet: 'veg',
    goal: 'balanced',
  } as never);
  return {
    ...result,
    id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    created_at: '2026-12-06T00:00:00.000Z',
    user_id: null,
    ...overrides,
  };
}

describe('InMemoryPlansRepository', () => {
  it('saves, reads back and deletes a plan', async () => {
    const repo = new InMemoryPlansRepository();
    const plan = makePlan();
    await repo.save(plan);
    expect((await repo.findById(plan.id))?.id).toBe(plan.id);
    expect((await repo.findAll()).length).toBe(1);
    expect(await repo.delete(plan.id)).toBe(true);
    expect(await repo.findById(plan.id)).toBeNull();
    expect(await repo.delete('missing')).toBe(false);
  });

  it('filters by owner, keeping guest plans separate from a user', async () => {
    const repo = new InMemoryPlansRepository();
    await repo.save(makePlan({ id: 'guest', user_id: null }));
    await repo.save(makePlan({ id: 'alice', user_id: 'alice' }));
    expect((await repo.findAll()).length).toBe(2);
    expect((await repo.findAll(null)).map((p) => p.id)).toEqual(['guest']);
    expect((await repo.findAll('alice')).map((p) => p.id)).toEqual(['alice']);
  });
});

describe('SupabasePlansRepository', () => {
  function fakeFetch(handler: (url: string, init: RequestInit) => { status: number; body?: unknown }) {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const impl = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      const u = String(url);
      const result = handler(u, init);
      calls.push({ url: u, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
      return {
        ok: result.status >= 200 && result.status < 300,
        status: result.status,
        text: async () => (result.body === undefined ? '' : JSON.stringify(result.body)),
      } as unknown as Response;
    });
    return { impl: impl as unknown as typeof fetch, calls };
  }

  const repoWith = (handler: (url: string, init: RequestInit) => { status: number; body?: unknown }) => {
    const { impl, calls } = fakeFetch(handler);
    const repo = new SupabasePlansRepository({ url: 'https://demo.supabase.co', key: 'service-key' }, impl);
    return { repo, calls };
  };

  it('writes the engine output verbatim as the plan snapshot', async () => {
    const { repo, calls } = repoWith(() => ({ status: 201 }));
    const plan = makePlan();
    await repo.save(plan);

    const planWrite = calls.find((c) => c.method === 'POST' && c.url.includes('/rest/v1/plans'));
    expect(planWrite).toBeTruthy();
    const row = (planWrite!.body as Array<Record<string, unknown>>)[0];
    expect(row.snapshot).toMatchObject({ id: plan.id });
    expect(row.total_cost).toBe(Math.round(plan.budget.total_eaten_cost_inr));
    expect(row.inputs).toEqual(plan.input);
  });

  it('writes meal and grocery projection rows', async () => {
    const { repo, calls } = repoWith(() => ({ status: 201 }));
    await repo.save(makePlan());
    const mealWrite = calls.find((c) => c.method === 'POST' && c.url.endsWith('/plan_meals'));
    const groceryWrite = calls.find((c) => c.method === 'POST' && c.url.endsWith('/grocery_items'));
    expect((mealWrite!.body as unknown[]).length).toBe(6); // 3 days × 2 slots
    expect((groceryWrite!.body as unknown[]).length).toBeGreaterThan(0);
  });

  it('still succeeds when projections are rejected (reference data not seeded)', async () => {
    const { repo } = repoWith((url, init) =>
      init.method === 'POST' && !url.includes('/plans') ? { status: 409, body: { message: 'FK violation' } } : { status: 201 },
    );
    await expect(repo.save(makePlan())).resolves.toBeTruthy();
  });

  it('throws when the authoritative plan row is rejected', async () => {
    const { repo } = repoWith((url, init) =>
      init.method === 'POST' && url.includes('/plans?') ? { status: 401, body: { message: 'bad key' } } : { status: 201 },
    );
    await expect(repo.save(makePlan())).rejects.toThrow(/401/);
  });

  it('read path returns the snapshot, not recomputed numbers', async () => {
    const plan = makePlan();
    const { repo } = repoWith(() => ({
      status: 200,
      body: [{ id: plan.id, created_at: plan.created_at, user_id: null, snapshot: plan }],
    }));
    const found = await repo.findById(plan.id);
    expect(found?.budget.total_eaten_cost_inr).toBe(plan.budget.total_eaten_cost_inr);
    expect(found?.meals.length).toBe(plan.meals.length);
  });

  it('returns null for a missing plan and for a row with no snapshot', async () => {
    const { repo } = repoWith(() => ({ status: 200, body: [] }));
    expect(await repo.findById('nope')).toBeNull();

    const { repo: repo2 } = repoWith(() => ({
      status: 200,
      body: [{ id: 'x', created_at: 'now', user_id: null, snapshot: null }],
    }));
    expect(await repo2.findById('x')).toBeNull();
  });

  it('guest list query filters user_id is null', async () => {
    const { repo, calls } = repoWith(() => ({ status: 200, body: [] }));
    await repo.findAll(null);
    expect(calls[0].url).toContain('or=(user_id.is.null)');
  });
});

describe('loadConfig', () => {
  it('defaults to in-memory when no Supabase vars are set', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.supabase).toBeNull();
    expect(config.port).toBe(3001);
  });

  it('reads both Supabase vars when present', () => {
    const config = loadConfig({
      SUPABASE_URL: 'https://x.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'k',
      PORT: '4000',
    } as NodeJS.ProcessEnv);
    expect(config.supabase?.url).toBe('https://x.supabase.co');
    expect(config.port).toBe(4000);
  });

  it('refuses a half-configured Supabase instead of silently using memory', () => {
    expect(() => loadConfig({ SUPABASE_URL: 'https://x.supabase.co' } as NodeJS.ProcessEnv)).toThrow(
      /half-configured/,
    );
  });
});
