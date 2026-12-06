import { Injectable } from '@nestjs/common';
import type {
  Household,
  HouseholdInvite,
  HouseholdMember,
  HouseholdsRepository,
} from './households.repository.js';

/** Same contract as the Postgres implementation, for dev/tests/offline. */
@Injectable()
export class InMemoryHouseholdsRepository implements HouseholdsRepository {
  private households = new Map<string, Household>();
  private members: HouseholdMember[] = [];
  private invites: HouseholdInvite[] = [];

  async createHousehold(ownerUserId: string): Promise<Household> {
    const household: Household = {
      id: crypto.randomUUID(),
      owner_id: ownerUserId,
      created_at: new Date().toISOString(),
    };
    this.households.set(household.id, household);
    return household;
  }

  async findHousehold(id: string): Promise<Household | null> {
    return this.households.get(id) ?? null;
  }

  async findHouseholdForUser(userId: string): Promise<Household | null> {
    const membership = this.members.find((m) => m.user_id === userId);
    return membership ? (this.households.get(membership.household_id) ?? null) : null;
  }

  async deleteHousehold(id: string): Promise<boolean> {
    this.members = this.members.filter((m) => m.household_id !== id);
    this.invites = this.invites.filter((i) => i.household_id !== id);
    return this.households.delete(id);
  }

  async addMember(householdId: string, userId: string, role: 'owner' | 'member'): Promise<void> {
    if (this.members.some((m) => m.user_id === userId)) return;
    this.members.push({ household_id: householdId, user_id: userId, role });
  }

  async listMembers(householdId: string): Promise<HouseholdMember[]> {
    return this.members.filter((m) => m.household_id === householdId);
  }

  async removeMember(householdId: string, userId: string): Promise<boolean> {
    const before = this.members.length;
    this.members = this.members.filter((m) => !(m.household_id === householdId && m.user_id === userId));
    return this.members.length < before;
  }

  async createInvite(householdId: string, email: string, invitedBy: string): Promise<HouseholdInvite> {
    const existing = this.invites.find(
      (i) => i.household_id === householdId && i.email.toLowerCase() === email.toLowerCase(),
    );
    if (existing) return existing;
    const invite: HouseholdInvite = {
      id: crypto.randomUUID(),
      household_id: householdId,
      email,
      invited_by: invitedBy,
      status: 'pending',
      created_at: new Date().toISOString(),
      accepted_at: null,
    };
    this.invites.push(invite);
    return invite;
  }

  async listPendingInvites(householdId: string): Promise<HouseholdInvite[]> {
    return this.invites.filter((i) => i.household_id === householdId && i.status === 'pending');
  }

  async findInvitesForEmail(email: string): Promise<HouseholdInvite[]> {
    return this.invites.filter(
      (i) => i.status === 'pending' && i.email.toLowerCase() === email.toLowerCase(),
    );
  }

  async markInviteAccepted(inviteId: string): Promise<void> {
    const invite = this.invites.find((i) => i.id === inviteId);
    if (invite) {
      invite.status = 'accepted';
      invite.accepted_at = new Date().toISOString();
    }
  }

  async markInviteRevoked(inviteId: string): Promise<void> {
    const invite = this.invites.find((i) => i.id === inviteId);
    if (invite) invite.status = 'revoked';
  }
}
