-- Fix: "infinite recursion detected in policy for relation household_members".
--
-- The household_members SELECT policy looked itself up (a member may see the
-- other members of their household → query household_members → apply the same
-- policy → …). Postgres refuses that outright, and because the `plans` and
-- `household_invites` policies also read household_members, every RLS-checked
-- read of those three tables failed for signed-in users. (The API was not
-- affected: it uses the service role, which bypasses RLS.)
--
-- The standard fix: answer "is the current user in this household?" from a
-- SECURITY DEFINER function. It runs as its owner, so RLS is not re-applied
-- inside it, and it can only ever answer about auth.uid() — the caller.
--
-- Re-runnable: create or replace + drop policy if exists.

begin;

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from household_members hm
    where hm.household_id = hid and hm.user_id = auth.uid()
  );
$$;

comment on function public.is_household_member(uuid) is
  'True when auth.uid() belongs to the household. SECURITY DEFINER so RLS policies can call it without recursing.';

-- Members see everyone in their own household (and always their own row).
drop policy if exists "household members visible to members" on household_members;
create policy "household members visible to members" on household_members
  for select using (user_id = auth.uid() or public.is_household_member(household_id));

-- Members can read the household row itself, not only the owner.
drop policy if exists "households visible to members" on households;
create policy "households visible to members" on households
  for select using (public.is_household_member(id));

drop policy if exists "household invites visible to members" on household_invites;
create policy "household invites visible to members" on household_invites
  for select using (public.is_household_member(household_id));

drop policy if exists "plans readable by owner or household" on plans;
create policy "plans readable by owner or household" on plans
  for select using (
    auth.uid() = user_id
    or (household_id is not null and public.is_household_member(household_id))
  );

commit;
