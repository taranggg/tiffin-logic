export interface Household {
  id: string;
  owner_id: string;
  created_at: string;
}

export interface HouseholdMember {
  household_id: string;
  user_id: string;
  role: 'owner' | 'member';
  email?: string | null;
}

export interface HouseholdInvite {
  id: string;
  household_id: string;
  email: string;
  invited_by: string;
  status: 'pending' | 'accepted' | 'revoked';
  created_at: string;
  accepted_at?: string | null;
}

export interface HouseholdView {
  household: Household;
  members: HouseholdMember[];
  pending_invites: HouseholdInvite[];
  /** True when the caller owns it. */
  is_owner: boolean;
}

export interface HouseholdsRepository {
  // households
  createHousehold(ownerUserId: string): Promise<Household>;
  findHousehold(id: string): Promise<Household | null>;
  findHouseholdForUser(userId: string): Promise<Household | null>;
  deleteHousehold(id: string): Promise<boolean>;

  // members
  addMember(householdId: string, userId: string, role: 'owner' | 'member'): Promise<void>;
  listMembers(householdId: string): Promise<HouseholdMember[]>;
  removeMember(householdId: string, userId: string): Promise<boolean>;

  // invites
  createInvite(householdId: string, email: string, invitedBy: string): Promise<HouseholdInvite>;
  listPendingInvites(householdId: string): Promise<HouseholdInvite[]>;
  /** Invites addressed to this email, across households. */
  findInvitesForEmail(email: string): Promise<HouseholdInvite[]>;
  markInviteAccepted(inviteId: string): Promise<void>;
  /** Owner withdraws an invite (or the invitee declines it). */
  markInviteRevoked(inviteId: string): Promise<void>;
}

export const HOUSEHOLDS_REPOSITORY = Symbol('HOUSEHOLDS_REPOSITORY');
