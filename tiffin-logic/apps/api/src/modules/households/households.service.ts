import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import { BillingService } from '../billing/index.js';
import {
  HOUSEHOLDS_REPOSITORY,
  type Household,
  type HouseholdView,
  type HouseholdsRepository,
} from './repositories/households.repository.js';

/** MVP household size, counting people already in it and people invited. */
export const MAX_HOUSEHOLD_SIZE = 8;

@Injectable()
export class HouseholdsService {
  private readonly logger = new Logger(HouseholdsService.name);

  constructor(
    @Inject(HOUSEHOLDS_REPOSITORY) private readonly repo: HouseholdsRepository,
    /** Starting a household is Plus; joining one you were invited to is free. Optional for bare unit tests. */
    @Optional() private readonly billing?: BillingService,
  ) {}

  /**
   * Invitations are addressed to an email, and get accepted the first time that
   * email opens the app. That means you can invite family who haven't signed up
   * yet, and it avoids looking users up by id — no email directory needed.
   */
  async acceptPendingInvites(user: AuthUser): Promise<number> {
    if (!user.email) return 0;
    const invites = await this.repo.findInvitesForEmail(user.email);
    let accepted = 0;
    for (const invite of invites) {
      // One household per person (MVP): take the first one, withdraw the rest so
      // the other families' invite lists don't fill up with dead invitations.
      const current = await this.repo.findHouseholdForUser(user.id);
      if (current) {
        await this.repo.markInviteRevoked(invite.id);
        continue;
      }
      await this.repo.addMember(invite.household_id, user.id, 'member');
      await this.repo.markInviteAccepted(invite.id);
      accepted++;
      this.logger.log(`user ${user.id} joined household ${invite.household_id} via invite`);
    }
    return accepted;
  }

  /** GET /households/mine — creates nothing, returns null when the user has none. */
  async mine(user: AuthUser): Promise<HouseholdView | null> {
    await this.acceptPendingInvites(user);
    const household = await this.repo.findHouseholdForUser(user.id);
    if (!household) return null;
    return this.view(household, user);
  }

  private async view(household: Household, user: AuthUser): Promise<HouseholdView> {
    const [members, invites] = await Promise.all([
      this.repo.listMembers(household.id),
      this.repo.listPendingInvites(household.id),
    ]);
    return {
      household,
      members,
      pending_invites: invites,
      is_owner: household.owner_id === user.id,
    };
  }

  /** POST /households — idempotent: returns the existing household if there is one. */
  async createOrGet(user: AuthUser): Promise<HouseholdView> {
    await this.acceptPendingInvites(user);
    const existing = await this.repo.findHouseholdForUser(user.id);
    if (existing) return this.view(existing, user);

    await this.billing?.assert(user.id, 'household');
    const household = await this.repo.createHousehold(user.id);
    await this.repo.addMember(household.id, user.id, 'owner');
    this.logger.log(`household ${household.id} created by ${user.id}`);
    return this.view(household, user);
  }

  /** Household ids the user can act on — used to authorise plan access. */
  async householdIdsFor(userId: string): Promise<string[]> {
    const household = await this.repo.findHouseholdForUser(userId);
    return household ? [household.id] : [];
  }

  async assertMember(householdId: string, userId: string): Promise<void> {
    const household = await this.repo.findHousehold(householdId);
    if (!household) throw new NotFoundException('Household not found');
    const members = await this.repo.listMembers(householdId);
    if (!members.some((m) => m.user_id === userId)) {
      throw new ForbiddenException('You are not a member of this household');
    }
  }

  /** POST /households/invites */
  async invite(user: AuthUser, email: string): Promise<HouseholdView> {
    const household = await this.repo.findHouseholdForUser(user.id);
    if (!household) throw new NotFoundException('Create a household first');
    if (household.owner_id !== user.id) throw new ForbiddenException('Only the owner can invite people');
    await this.billing?.assert(user.id, 'household');

    const normalised = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalised)) {
      throw new BadRequestException('That does not look like an email address');
    }
    if (normalised === (user.email ?? '').toLowerCase()) {
      throw new BadRequestException('You are already in this household');
    }

    const [members, pending] = await Promise.all([
      this.repo.listMembers(household.id),
      this.repo.listPendingInvites(household.id),
    ]);
    if (pending.some((i) => i.email.toLowerCase() === normalised)) {
      throw new ConflictException('That person has already been invited');
    }
    // Pending invites hold a seat: otherwise an owner could queue up any number
    // of invitations and overfill the household as they are accepted.
    if (members.length + pending.length >= MAX_HOUSEHOLD_SIZE) {
      throw new BadRequestException(`A household can have at most ${MAX_HOUSEHOLD_SIZE} people, including pending invites`);
    }

    await this.repo.createInvite(household.id, normalised, user.id);
    return this.view(household, user);
  }

  /** DELETE /households/invites/:id (owner revokes, or the invitee declines) */
  async revokeInvite(user: AuthUser, inviteId: string): Promise<void> {
    // The invitee declining an invitation addressed to their own email.
    if (user.email) {
      const mine = await this.repo.findInvitesForEmail(user.email);
      if (mine.some((i) => i.id === inviteId)) {
        await this.repo.markInviteRevoked(inviteId);
        return;
      }
    }
    // Otherwise only the household owner may withdraw it.
    const household = await this.repo.findHouseholdForUser(user.id);
    if (!household) throw new NotFoundException('Invite not found');
    if (household.owner_id !== user.id) throw new ForbiddenException('Only the owner can withdraw invites');
    const pending = await this.repo.listPendingInvites(household.id);
    if (!pending.some((i) => i.id === inviteId)) throw new NotFoundException('Invite not found');
    await this.repo.markInviteRevoked(inviteId);
  }

  /**
   * DELETE /households/mine — a member leaves, the owner dissolves the
   * household. Shared plans are not deleted: their household link is dropped
   * (FK is `on delete set null`) so they fall back to being the creator's.
   */
  async leave(user: AuthUser): Promise<void> {
    const household = await this.repo.findHouseholdForUser(user.id);
    if (!household) return; // already gone — idempotent
    if (household.owner_id === user.id) {
      await this.repo.deleteHousehold(household.id);
      this.logger.log(`household ${household.id} dissolved by owner ${user.id}`);
      return;
    }
    await this.repo.removeMember(household.id, user.id);
    this.logger.log(`user ${user.id} left household ${household.id}`);
  }

  /** DELETE /households/members/:userId (owner only). */
  async removeMember(user: AuthUser, memberUserId: string): Promise<void> {
    const household = await this.repo.findHouseholdForUser(user.id);
    if (!household) throw new NotFoundException('No household');
    if (household.owner_id !== user.id) throw new ForbiddenException('Only the owner can remove people');
    if (memberUserId === user.id) throw new BadRequestException('The owner cannot remove themselves');
    const removed = await this.repo.removeMember(household.id, memberUserId);
    if (!removed) throw new NotFoundException('That person is not in your household');
  }
}
