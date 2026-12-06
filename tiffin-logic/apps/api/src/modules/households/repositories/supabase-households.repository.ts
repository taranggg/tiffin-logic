import { Logger } from '@nestjs/common';
import type {
  Household,
  HouseholdInvite,
  HouseholdMember,
  HouseholdsRepository,
} from './households.repository.js';

interface SupabaseConfig {
  url: string;
  key: string;
}

type FetchLike = typeof fetch;

/** PostgREST implementation of the household store. */
export class SupabaseHouseholdsRepository implements HouseholdsRepository {
  private readonly logger = new Logger(SupabaseHouseholdsRepository.name);

  constructor(
    private readonly config: SupabaseConfig,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      apikey: this.config.key,
      Authorization: `Bearer ${this.config.key}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(`${this.config.url.replace(/\/$/, '')}/rest/v1/${path}`, {
      ...init,
      headers: this.headers((init.headers as Record<string, string>) ?? {}),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase ${init.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 300)}`);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  async createHousehold(ownerUserId: string): Promise<Household> {
    const rows = await this.request<Household[]>('households', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{ owner_id: ownerUserId }]),
    });
    return rows[0];
  }

  async findHousehold(id: string): Promise<Household | null> {
    const rows = await this.request<Household[]>(
      `households?id=eq.${encodeURIComponent(id)}&select=id,owner_id,created_at&limit=1`,
    );
    return rows?.[0] ?? null;
  }

  async findHouseholdForUser(userId: string): Promise<Household | null> {
    const memberships = await this.request<Array<{ household_id: string }>>(
      `household_members?user_id=eq.${encodeURIComponent(userId)}&select=household_id&limit=1`,
    );
    const householdId = memberships?.[0]?.household_id;
    return householdId ? this.findHousehold(householdId) : null;
  }

  async deleteHousehold(id: string): Promise<boolean> {
    const res = await this.fetchImpl(
      `${this.config.url.replace(/\/$/, '')}/rest/v1/households?id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: this.headers({ Prefer: 'return=representation' }) },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase DELETE households failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text).length > 0 : false;
  }

  async addMember(householdId: string, userId: string, role: 'owner' | 'member'): Promise<void> {
    await this.request('household_members?on_conflict=household_id,user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ household_id: householdId, user_id: userId, role }]),
    });
  }

  async listMembers(householdId: string): Promise<HouseholdMember[]> {
    return (
      (await this.request<HouseholdMember[]>(
        `household_members?household_id=eq.${encodeURIComponent(householdId)}&select=household_id,user_id,role`,
      )) ?? []
    );
  }

  async removeMember(householdId: string, userId: string): Promise<boolean> {
    const res = await this.fetchImpl(
      `${this.config.url.replace(/\/$/, '')}/rest/v1/household_members?household_id=eq.${encodeURIComponent(
        householdId,
      )}&user_id=eq.${encodeURIComponent(userId)}`,
      { method: 'DELETE', headers: this.headers({ Prefer: 'return=representation' }) },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase DELETE member failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text).length > 0 : false;
  }

  async createInvite(householdId: string, email: string, invitedBy: string): Promise<HouseholdInvite> {
    const rows = await this.request<HouseholdInvite[]>(
      'household_invites?on_conflict=household_id,email',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify([
          { household_id: householdId, email: email.toLowerCase(), invited_by: invitedBy, status: 'pending' },
        ]),
      },
    );
    return rows[0];
  }

  async listPendingInvites(householdId: string): Promise<HouseholdInvite[]> {
    return (
      (await this.request<HouseholdInvite[]>(
        `household_invites?household_id=eq.${encodeURIComponent(
          householdId,
        )}&status=eq.pending&select=id,household_id,email,invited_by,status,created_at`,
      )) ?? []
    );
  }

  async findInvitesForEmail(email: string): Promise<HouseholdInvite[]> {
    return (
      (await this.request<HouseholdInvite[]>(
        `household_invites?email=eq.${encodeURIComponent(
          email.toLowerCase(),
        )}&status=eq.pending&select=id,household_id,email,invited_by,status,created_at`,
      )) ?? []
    );
  }

  async markInviteAccepted(inviteId: string): Promise<void> {
    await this.request(`household_invites?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'accepted', accepted_at: new Date().toISOString() }),
    });
  }

  async markInviteRevoked(inviteId: string): Promise<void> {
    await this.request(`household_invites?id=eq.${encodeURIComponent(inviteId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'revoked' }),
    });
  }
}
