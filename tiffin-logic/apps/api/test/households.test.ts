import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { PlannerInput } from '@tiffin-logic/planner-engine';
import { InMemoryHouseholdsRepository } from '../src/households/in-memory-households.repository.js';
import { HouseholdsService } from '../src/households/households.service.js';
import { InMemoryPlansRepository } from '../src/plans/in-memory-plans.repository.js';
import { PlansService } from '../src/plans/plans.service.js';
import type { AuthUser } from '../src/auth/supabase-auth.service.js';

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

const owner: AuthUser = { id: 'user-owner', email: 'owner@tiffin.test' } as AuthUser;
const wife: AuthUser = { id: 'user-wife', email: 'wife@tiffin.test' } as AuthUser;
const guest: AuthUser = { id: 'user-guest', email: 'guest@tiffin.test' } as AuthUser;

function makeStack() {
  const householdsRepo = new InMemoryHouseholdsRepository();
  const households = new HouseholdsService(householdsRepo);
  const planRepo = new InMemoryPlansRepository();
  const plans = new PlansService(planRepo, households);
  return { households, householdsRepo, planRepo, plans };
}

async function householdOfOwnerWithInvite(email = wife.email!) {
  const stack = makeStack();
  await stack.households.createOrGet(owner);
  await stack.households.invite(owner, email);
  return stack;
}

describe('households', () => {
  it('creating is idempotent and makes you the owner-member', async () => {
    const { households } = makeStack();
    const first = await households.createOrGet(owner);
    const second = await households.createOrGet(owner);

    expect(second.household.id).toBe(first.household.id);
    expect(first.is_owner).toBe(true);
    expect(first.members).toHaveLength(1);
    expect(first.members[0]).toMatchObject({ user_id: owner.id, role: 'owner' });
  });

  it('mine() is null until you have a household', async () => {
    const { households } = makeStack();
    expect(await households.mine(owner)).toBeNull();
  });

  it('an invite is accepted the next time that email signs in', async () => {
    const { households } = await householdOfOwnerWithInvite();

    // Wife had never signed up when she was invited — that is the point of
    // email-addressed invites. Her first app open (mine) consumes it.
    const view = (await households.mine(wife))!;

    expect(view.is_owner).toBe(false);
    expect(view.members.map((m) => m.user_id).sort()).toEqual([wife.id, owner.id].sort());
    // Invite consumed, so it is no longer pending.
    expect(view.pending_invites).toHaveLength(0);
    // Both people now resolve to the same household.
    expect(await households.householdIdsFor(wife.id)).toEqual([view.household.id]);
    expect(await households.householdIdsFor(owner.id)).toEqual([view.household.id]);
  });

  it('accepting is idempotent — a second sign-in does not duplicate the member', async () => {
    const { households } = await householdOfOwnerWithInvite();
    const first = await households.createOrGet(wife);
    const second = await households.createOrGet(wife);
    expect(second.household.id).toBe(first.household.id);
    expect(second.members).toHaveLength(2);
  });

  it('one household per person: a second invite is ignored once you belong', async () => {
    const stack = makeStack();
    const other: AuthUser = { id: 'user-other', email: 'other@tiffin.test' } as AuthUser;

    await stack.households.createOrGet(owner);
    await stack.households.createOrGet(other);
    // Both owners, then someone invites the wife into the second household.
    await stack.households.invite(other, wife.email!);
    await stack.households.invite(owner, wife.email!);

    const view = await stack.households.createOrGet(wife);
    // One membership only, and it is the household that invited her first.
    expect(await stack.households.householdIdsFor(wife.id)).toHaveLength(1);
    expect(view.household.id).toBe((await stack.households.householdIdsFor(other.id))[0]);
    // The unused invite is withdrawn rather than left dangling in the owner's list.
    expect((await stack.households.mine(owner))!.pending_invites).toHaveLength(0);
    expect(view.members.map((m) => m.user_id)).toContain(wife.id);
  });

  it('only the owner can invite, and only they can remove members', async () => {
    const { households } = await householdOfOwnerWithInvite();
    await households.createOrGet(wife); // joins as a member

    await expect(households.invite(wife, 'aunty@tiffin.test')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(households.removeMember(wife, owner.id)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(households.removeMember(owner, owner.id)).rejects.toBeInstanceOf(BadRequestException);

    await expect(households.removeMember(owner, wife.id)).resolves.toBeUndefined();
    expect(await households.householdIdsFor(wife.id)).toEqual([]);
  });

  it('rejects bad, duplicate and self invites', async () => {
    const { households } = makeStack();
    await households.createOrGet(owner);

    await expect(households.invite(owner, 'not-an-email')).rejects.toBeInstanceOf(BadRequestException);
    await expect(households.invite(owner, owner.email!)).rejects.toBeInstanceOf(BadRequestException);

    await households.invite(owner, 'Wife@Tiffin.test');
    await expect(households.invite(owner, 'wife@tiffin.test')).rejects.toBeInstanceOf(ConflictException);
  });

  it('caps a household at 8 people', async () => {
    const { households } = makeStack();
    await households.createOrGet(owner);
    for (let i = 0; i < 7; i++) await households.invite(owner, `fam${i}@tiffin.test`).catch(() => undefined);
    // Fill up to the cap via accepted members.
    for (let i = 0; i < 7; i++) {
      await households.createOrGet({ id: `fam-${i}`, email: `fam${i}@tiffin.test` } as AuthUser);
    }
    const view = await households.createOrGet(owner);
    expect(view.members).toHaveLength(8);
    await expect(households.invite(owner, 'onemore@tiffin.test')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('revoking an invite leaves it unusable', async () => {
    const { households } = await householdOfOwnerWithInvite();
    const view = await households.mine(owner);
    const invite = view!.pending_invites[0];

    await households.revokeInvite(owner, invite.id);
    expect((await households.mine(owner))!.pending_invites).toHaveLength(0);

    // Wife signs in after the revoke: no household, and she can start her own.
    const hers = await households.createOrGet(wife);
    expect(hers.is_owner).toBe(true);
  });

  it('a member can leave; the owner dissolving it clears everyone', async () => {
    const { households, plans } = makeStack();
    const hh = (await households.createOrGet(owner)).household.id;
    await households.invite(owner, wife.email!);
    await households.mine(wife);
    const shared = await plans.create({ ...INPUT, household_id: hh } as never, owner.id);

    // Member leaves: household survives for the owner.
    await households.leave(wife);
    expect(await households.householdIdsFor(wife.id)).toEqual([]);
    expect((await households.mine(owner))!.members).toHaveLength(1);
    await expect(plans.findOne(shared.id, wife.id)).rejects.toBeInstanceOf(NotFoundException);

    // Owner dissolves: nobody is left in it, and re-creating gives a new household.
    await households.leave(owner);
    expect(await households.mine(owner)).toBeNull();
    const again = await households.createOrGet(owner);
    expect(again.household.id).not.toBe(hh);

    // Leaving twice is not an error — the UI can retry safely.
    await expect(households.leave(owner)).resolves.toBeUndefined();
  });

  it('errors when there is no household to act on', async () => {
    const { households } = makeStack();
    await expect(households.invite(owner, 'a@b.test')).rejects.toBeInstanceOf(NotFoundException);
    await expect(households.removeMember(owner, 'user-x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(households.assertMember('no-such-household', owner.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('plans shared with a household', () => {
  it('a shared plan carries household_id and every member can open it', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const mine = await households.mine(owner);
    await households.createOrGet(wife); // wife joins

    const plan = await plans.create({ ...INPUT, household_id: mine!.household.id } as never, owner.id);
    expect(plan.household_id).toBe(mine!.household.id);

    // The wife did not create it, but it is her family's plan.
    expect((await plans.findOne(plan.id, wife.id)).id).toBe(plan.id);
    // A stranger still gets a 404, not a 403 (no plan-existence leak).
    await expect(plans.findOne(plan.id, guest.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('the shared plan shows up in the whole household’s history', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const hh = (await households.mine(owner))!.household.id;
    await households.createOrGet(wife);

    const shared = await plans.create({ ...INPUT, household_id: hh } as never, owner.id);
    const personal = await plans.create(INPUT as never, owner.id);

    const wifeHistory = (await plans.findAll(wife.id)).map((p) => p.id);
    expect(wifeHistory).toContain(shared.id);
    expect(wifeHistory).not.toContain(personal.id); // personal plans stay personal

    const ownerHistory = (await plans.findAll(owner.id)).map((p) => p.id);
    expect(ownerHistory).toEqual(expect.arrayContaining([shared.id, personal.id]));
  });

  it('swapping a shared plan rebuilds it and keeps the household link', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const hh = (await households.mine(owner))!.household.id;
    await households.createOrGet(wife);
    const plan = await plans.create({ ...INPUT, household_id: hh } as never, owner.id);

    const swapped = await plans.swap(plan.id, { day: 1, slot: 'dinner', recipe_id: 'poha' } as never, wife.id);
    expect(swapped.household_id).toBe(hh);
    expect((await plans.findOne(plan.id, wife.id)).id).toBe(plan.id);
  });

  it('a member can swap but not delete the family’s plan', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const hh = (await households.mine(owner))!.household.id;
    await households.createOrGet(wife);
    const plan = await plans.create({ ...INPUT, household_id: hh } as never, owner.id);

    await expect(plans.remove(plan.id, wife.id)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(plans.remove(plan.id, owner.id)).resolves.toBeUndefined();
    expect((await plans.findAll(owner.id)).map((p) => p.id)).not.toContain(plan.id);
  });

  it('non-members cannot save into a household', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const hh = (await households.mine(owner))!.household.id;

    await expect(
      plans.create({ ...INPUT, household_id: hh } as never, guest.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      plans.create({ ...INPUT, household_id: hh } as never, null),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('leaving a household revokes access to its plans', async () => {
    const { households, plans } = await householdOfOwnerWithInvite();
    const hh = (await households.mine(owner))!.household.id;
    await households.createOrGet(wife);
    const plan = await plans.create({ ...INPUT, household_id: hh } as never, owner.id);
    expect((await plans.findOne(plan.id, wife.id)).id).toBe(plan.id);

    await households.removeMember(owner, wife.id);
    await expect(plans.findOne(plan.id, wife.id)).rejects.toBeInstanceOf(NotFoundException);
    expect((await plans.findAll(wife.id)).map((p) => p.id)).not.toContain(plan.id);
  });
});
