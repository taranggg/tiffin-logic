import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { buildPlan, type PlannerInput } from '@tiffin-logic/planner-engine';
import { InMemoryPlansRepository } from '../src/plans/in-memory-plans.repository.js';
import { PlansService } from '../src/plans/plans.service.js';
import { OptionalAuthGuard, RequireAuthGuard, type AuthedRequest } from '../src/auth/auth.guard.js';
import type { SupabaseAuthService } from '../src/auth/supabase-auth.service.js';
import type { HouseholdsService } from '../src/households/households.service.js';

/** Households stub: no one belongs to a household in these tests. */
const NO_HOUSEHOLDS = { householdIdsFor: async () => [] } as unknown as HouseholdsService;

const INPUT: PlannerInput = {
  budget_inr: 1000,
  duration_days: 3,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
} as PlannerInput;

function makeService() {
  const repo = new InMemoryPlansRepository();
  return { repo, service: new PlansService(repo, NO_HOUSEHOLDS) };
}

describe('plan ownership', () => {
  it('a guest plan is creatable without an account', async () => {
    const { service } = makeService();
    const plan = await service.create(INPUT as never, null);
    expect(plan.user_id).toBeNull();
    expect(plan.meals.length).toBe(6);
  });

  it('a signed-in plan belongs to that user', async () => {
    const { service } = makeService();
    const plan = await service.create(INPUT as never, 'user-a');
    expect(plan.user_id).toBe('user-a');
    expect((await service.findOne(plan.id, 'user-a')).id).toBe(plan.id);
  });

  it("another user cannot read someone else's plan (404, not 403)", async () => {
    const { service } = makeService();
    const plan = await service.create(INPUT as never, 'user-a');
    await expect(service.findOne(plan.id, 'user-b')).rejects.toBeInstanceOf(NotFoundException);
  });

  it("another user cannot swap or delete someone else's plan", async () => {
    const { service } = makeService();
    const plan = await service.create(INPUT as never, 'user-a');
    await expect(
      service.swap(plan.id, { day: 1, slot: 'breakfast', recipe_id: 'poha' } as never, 'user-b'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(plan.id, 'user-b')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('the owner can swap and delete their own plan', async () => {
    const { service } = makeService();
    const plan = await service.create(INPUT as never, 'user-a');
    const swapped = await service.swap(
      plan.id,
      { day: 1, slot: 'breakfast', recipe_id: 'poha' } as never,
      'user-a',
    );
    expect(swapped.meals.find((m) => m.day === 1 && m.slot === 'breakfast')?.recipe_id).toBe('poha');
    await service.remove(plan.id, 'user-a');
    await expect(service.findOne(plan.id, 'user-a')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('history requires an account and returns only that user’s plans', async () => {
    const { service } = makeService();
    await service.create(INPUT as never, 'user-a');
    await service.create(INPUT as never, 'user-a');
    await service.create(INPUT as never, 'user-b');

    await expect(service.findAll('')).rejects.toBeInstanceOf(ForbiddenException);
    expect((await service.findAll('user-a')).length).toBe(2);
    expect((await service.findAll('user-b')).length).toBe(1);
  });

  it('guest plans never appear in anyone’s history', async () => {
    const { service } = makeService();
    await service.create(INPUT as never, null);
    expect(await service.findAll('user-a')).toEqual([]);
  });
});

// ---------------- guards ----------------

function contextWith(headers: Record<string, string | undefined>): { ctx: ExecutionContext; req: AuthedRequest } {
  const req: AuthedRequest = { headers };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { ctx, req };
}

const fakeAuth = (id = 'user-a') =>
  ({ verifyToken: vi.fn(async () => ({ id, email: `${id}@example.com` })) }) as unknown as SupabaseAuthService;

describe('auth guards', () => {
  it('RequireAuthGuard rejects a missing token', async () => {
    const guard = new RequireAuthGuard(fakeAuth());
    const { ctx } = contextWith({});
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('RequireAuthGuard rejects a malformed header and an empty bearer', async () => {
    const guard = new RequireAuthGuard(fakeAuth());
    await expect(guard.canActivate(contextWith({ authorization: 'Basic abc' }).ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(guard.canActivate(contextWith({ authorization: 'Bearer   ' }).ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('RequireAuthGuard attaches the verified user to the request', async () => {
    const auth = fakeAuth('user-42');
    const guard = new RequireAuthGuard(auth);
    const { ctx, req } = contextWith({ authorization: 'Bearer good-token' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user?.id).toBe('user-42');
    expect(auth.verifyToken).toHaveBeenCalledWith('good-token');
  });

  it('OptionalAuthGuard lets guests through with no user', async () => {
    const guard = new OptionalAuthGuard(fakeAuth());
    const { ctx, req } = contextWith({});
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toBeUndefined();
  });

  it('OptionalAuthGuard still verifies a token when one is present', async () => {
    const guard = new OptionalAuthGuard(fakeAuth('user-7'));
    const { ctx, req } = contextWith({ authorization: 'Bearer tok' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user?.id).toBe('user-7');
  });

  it('guards report auth as unavailable when no Supabase is configured', async () => {
    const { ctx } = contextWith({ authorization: 'Bearer tok' });
    await expect(new RequireAuthGuard(null).canActivate(ctx)).rejects.toBeDefined();
    // Guests can still use the app without auth configured.
    await expect(new OptionalAuthGuard(null).canActivate(contextWith({}).ctx)).resolves.toBe(true);
  });
});
