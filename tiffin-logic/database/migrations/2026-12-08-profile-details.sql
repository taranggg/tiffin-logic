-- Account profiles: everything a person tells us once, so every new plan starts
-- from it instead of asking again.
--
-- `profiles` existed from the first schema but nothing wrote to it. Account
-- creation now ends with a short setup (name, household, diet, kitchen, tastes,
-- usual budget); the answers live here and prefill the planner.
--
-- `onboarded_at` is null until that setup is finished, which is how the app
-- knows to show it after a sign-up (or a first email-code sign-in).
--
-- Re-runnable: `add column if not exists`, and checks are dropped before they
-- are added.

begin;

alter table profiles add column if not exists full_name text;
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists region text;
alter table profiles add column if not exists diets text[] not null default '{veg}';
alter table profiles add column if not exists allergies text[] not null default '{}';
alter table profiles add column if not exists spice_level text not null default 'medium';
alter table profiles add column if not exists skill text not null default 'comfortable';
alter table profiles add column if not exists slots text[] not null default '{breakfast,lunch,dinner}';
alter table profiles add column if not exists weekly_budget_inr int;
alter table profiles add column if not exists onboarded_at timestamptz;
alter table profiles add column if not exists created_at timestamptz not null default now();
alter table profiles add column if not exists updated_at timestamptz not null default now();

alter table profiles drop constraint if exists profiles_spice_level_check;
alter table profiles add constraint profiles_spice_level_check check (spice_level in ('mild', 'medium', 'hot'));

alter table profiles drop constraint if exists profiles_skill_check;
alter table profiles add constraint profiles_skill_check check (skill in ('easy', 'comfortable', 'expert'));

alter table profiles drop constraint if exists profiles_people_check;
alter table profiles add constraint profiles_people_check check (adults between 1 and 30 and children between 0 and 30);

alter table profiles drop constraint if exists profiles_budget_check;
alter table profiles add constraint profiles_budget_check check (weekly_budget_inr is null or weekly_budget_inr between 1 and 500000);

commit;
