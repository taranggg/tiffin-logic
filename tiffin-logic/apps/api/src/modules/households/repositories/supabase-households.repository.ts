import {
  isUuid,
  SupabaseRestClient,
  type FetchLike,
  type SupabaseConfig,
} from '../../../common/supabase/index.js';
import type { Household, HouseholdInvite, HouseholdMember, HouseholdsRepository } from './households.repository.js';

const INVITE_COLUMNS = 'id,household_id,email,invited_by,status,created_at';

/**
 * PostgREST implementation of the household store. Ids that are not UUIDs can
 * never exist in these tables, so they short-circuit to "not found" instead of
 * producing a Postgres type error (a 500).
 */
export class SupabaseHouseholdsRepository implements HouseholdsRepository {
  private readonly db: SupabaseRestClient;

  constructor(clientOrConfig: SupabaseRestClient | SupabaseConfig, fetchImpl?: FetchLike) {
    this.db = clientOrConfig instanceof SupabaseRestClient ? clientOrConfig : new SupabaseRestClient(clientOrConfig, fetchImpl);
  }

  async createHousehold(ownerUserId: string): Promise<Household> {
    const rows = await this.db.rest<Household[]>('households', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{ owner_id: ownerUserId }]),
    });
    if (!rows?.[0]) throw new Error('Supabase did not return the created household');
    return rows[0];
  }

  async findHousehold(id: string): Promise<Household | null> {
    if (!isUuid(id)) return null;
    const rows = await this.db.rest<Household[]>(
      `households?id=eq.${encodeURIComponent(id)}&select=id,owner_id,created_at&limit=1`,
    );
    return rows?.[0] ?? null;
  }

  async findHouseholdForUser(userId: string): Promise<Household | null> {
    const memberships = await this.db.rest<Array<{ household_id: string }>>(
      `household_members?user_id=eq.${encodeURIComponent(userId)}&select=household_id&limit=1`,
    );
    const householdId = memberships?.[0]?.household_id;
    return householdId ? this.findHousehold(householdId) : null;
  }

  async deleteHousehold(id: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    return (await this.db.deleteReturningCount(`households?id=eq.${encodeURIComponent(id)}`)) > 0;
  }

  async addMember(householdId: string, userId: string, role: 'owner' | 'member'): Promise<void> {
    await this.db.rest('household_members?on_conflict=household_id,user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ household_id: householdId, user_id: userId, role }]),
    });
  }

  async listMembers(householdId: string): Promise<HouseholdMember[]> {
    if (!isUuid(householdId)) return [];
    return (
      (await this.db.rest<HouseholdMember[]>(
        `household_members?household_id=eq.${encodeURIComponent(householdId)}&select=household_id,user_id,role`,
      )) ?? []
    );
  }

  async removeMember(householdId: string, userId: string): Promise<boolean> {
    if (!isUuid(householdId) || !isUuid(userId)) return false;
    return (
      (await this.db.deleteReturningCount(
        `household_members?household_id=eq.${encodeURIComponent(householdId)}&user_id=eq.${encodeURIComponent(userId)}`,
      )) > 0
    );
  }

  async createInvite(householdId: string, email: string, invitedBy: string): Promise<HouseholdInvite> {
    const rows = await this.db.rest<HouseholdInvite[]>('household_invites?on_conflict=household_id,email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([
        { household_id: householdId, email: email.toLowerCase(), invited_by: invitedBy, status: 'pending' },
      ]),
    });
    if (!rows?.[0]) throw new Error('Supabase did not return the created invite');
    return rows[0];
  }

  async listPendingInvites(householdId: string): Promise<HouseholdInvite[]> {
    if (!isUuid(householdId)) return [];
    return (
      (await this.db.rest<HouseholdInvite[]>(
        `household_invites?household_id=eq.${encodeURIComponent(householdId)}&status=eq.pending&select=${INVITE_COLUMNS}`,
      )) ?? []
    );
  }

  async findInvitesForEmail(email: string): Promise<HouseholdInvite[]> {
    return (
      (await this.db.rest<HouseholdInvite[]>(
        `household_invites?email=eq.${encodeURIComponent(email.toLowerCase())}&status=eq.pending&select=${INVITE_COLUMNS}`,
      )) ?? []
    );
  }

  async markInviteAccepted(inviteId: string): Promise<void> {
    if (!isUuid(inviteId)) return;
    await this.db.rest(`household_invites?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'accepted', accepted_at: new Date().toISOString() }),
    });
  }

  async markInviteRevoked(inviteId: string): Promise<void> {
    if (!isUuid(inviteId)) return;
    await this.db.rest(`household_invites?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'revoked' }),
    });
  }
}
