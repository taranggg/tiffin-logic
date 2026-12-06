-- Households: one family, one shared weekly plan.
--
-- Product rules for this MVP slice:
--   * a user belongs to at most one household (unique index below)
--   * an invitation is addressed to an email and auto-accepted the first time
--     that email signs in — so you can invite someone who hasn't installed the
--     app yet without needing to look up their user id
--   * a plan may belong to a household; members can read, swap and re-plan it

begin;

-- Plans gain an optional household owner.
alter table plans
  add column if not exists household_id uuid references households(id) on delete set null;

create index if not exists idx_plans_household on plans (household_id);

-- One household per person (MVP). Drop this index when multi-household arrives.
create unique index if not exists uq_household_members_user on household_members (user_id);

create table if not exists household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  email text not null,
  invited_by uuid not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (household_id, email)
);

create index if not exists idx_household_invites_email on household_invites (lower(email), status);

alter table household_invites enable row level security;

-- Members can see their household's invites; the service role does the writes.
-- Dropped first so this file is safe to re-run on a database that was created
-- from the current schema.sql (which already contains these policies).
drop policy if exists "household invites visible to members" on household_invites;
create policy "household invites visible to members" on household_invites
  for select using (
    exists (
      select 1 from household_members hm
      where hm.household_id = household_invites.household_id and hm.user_id = auth.uid()
    )
  );

-- Plans: readable by the owner and by every member of the plan's household.
drop policy if exists "own plans" on plans;
drop policy if exists "plans readable by owner or household" on plans;
drop policy if exists "own plans write" on plans;

create policy "plans readable by owner or household" on plans
  for select using (
    auth.uid() = user_id
    or (
      household_id is not null
      and exists (
        select 1 from household_members hm
        where hm.household_id = plans.household_id and hm.user_id = auth.uid()
      )
    )
  );

-- Only the owner writes their own plans through RLS; household writes go
-- through the API's service role after its own authorisation check.
create policy "own plans write" on plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

commit;
