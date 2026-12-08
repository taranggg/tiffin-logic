-- Tiffin Logic — Supabase Postgres schema (from the project spec: Database tables)
-- Run in the Supabase SQL editor. RLS is enabled on user-owned tables so users
-- only see their own plans and household (spec: Security).
-- Auth is handled by Supabase Auth (users table mirrors auth.users).

create extension if not exists pgcrypto;

-- ---------- Reference data ----------

create table if not exists ingredients (
  id text primary key,
  name text not null,
  hindi_name text,
  shop_section text not null,
  ifct_code text,
  pack_sizes_g int[] not null default '{}',
  -- Diet-safety flags. Stored (not just in TypeScript) so the Jain/vegan audit
  -- can be run in SQL by anyone, and so a bad recipe cannot hide behind code.
  is_root_vegetable boolean not null default false,
  is_allium boolean not null default false,
  contains_dairy boolean not null default false,
  contains_egg boolean not null default false,
  contains_meat boolean not null default false,
  contains_honey boolean not null default false
);

create table if not exists nutrition (
  ingredient_id text primary key references ingredients(id) on delete cascade,
  kcal numeric not null,
  protein_g numeric not null,
  carbs_g numeric not null,
  fat_g numeric not null,
  fibre_g numeric not null
);

create table if not exists prices (
  id uuid primary key default gen_random_uuid(),
  ingredient_id text not null references ingredients(id) on delete cascade,
  city text not null default 'Ranchi',
  price_per_kg numeric not null,
  source text not null default 'admin' check (source in ('admin', 'user_correction')),
  updated_at timestamptz not null default now(),
  unique (ingredient_id, city)
);

create table if not exists recipes (
  id text primary key,
  name text not null,
  diet text not null check (diet in ('veg', 'egg', 'nonveg', 'jain', 'vegan')),
  meal_type text[] not null,
  cuisine text not null,
  appliances text[] not null default '{}',
  time_min int not null,
  prep_ahead text,
  skill text not null default 'easy',
  servings int not null default 1,
  steps text[] not null default '{}',
  tags text[] not null default '{}',
  youtube_query text,
  rating numeric(2,1),
  status text not null default 'draft' check (status in ('draft', 'approved', 'hidden')),
  source text not null default 'ai_generated',
  created_at timestamptz not null default now()
);

create table if not exists recipe_ingredients (
  recipe_id text not null references recipes(id) on delete cascade,
  ingredient_id text not null references ingredients(id) on delete cascade,
  grams numeric not null,
  primary key (recipe_id, ingredient_id)
);

create table if not exists videos (
  id uuid primary key default gen_random_uuid(),
  recipe_id text not null references recipes(id) on delete cascade,
  youtube_id text not null,
  title text,
  channel text,
  duration text,
  fetched_at timestamptz not null default now()
);

-- ---------- Users, profiles, households ----------

create table if not exists profiles (
  user_id uuid primary key, -- references auth.users(id)
  adults int not null default 1,
  children int not null default 0,
  diet text not null default 'veg',
  appliances text[] not null default '{}',
  cuisines text[] not null default '{}',
  dislikes text[] not null default '{}',
  goal text not null default 'balanced',
  protein_target_g numeric,
  city text not null default 'Ranchi',
  language text not null default 'en',
  -- Account setup (see migrations/2026-12-08-profile-details.sql)
  full_name text,
  phone text,
  region text,
  diets text[] not null default '{veg}',
  allergies text[] not null default '{}',
  spice_level text not null default 'medium' check (spice_level in ('mild', 'medium', 'hot')),
  skill text not null default 'comfortable' check (skill in ('easy', 'comfortable', 'expert')),
  slots text[] not null default '{breakfast,lunch,dinner}',
  weekly_budget_inr int check (weekly_budget_inr is null or weekly_budget_inr between 1 and 500000),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'member')),
  primary key (household_id, user_id)
);

-- ---------- Plans ----------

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

create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid, -- null for anonymous/guest plans until auth is added
  inputs jsonb not null, -- exact planner inputs (spec: saves the exact inputs)
  total_cost numeric not null default 0,
  -- Denormalized engine output. The API returns this verbatim on GET /plans/:id
  -- so every number shown is exactly what the engine calculated (never recomputed
  -- by a different code path, never rounded twice).
  snapshot jsonb,
  -- Optional household ownership: members of the household can open/swap it.
  household_id uuid references households(id) on delete set null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists plan_meals (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  day int not null,
  slot text not null,
  recipe_id text not null references recipes(id),
  servings numeric not null default 1,
  cost_inr numeric not null default 0, -- what this meal cost when planned (history/analytics)
  cooked boolean not null default false
);

create table if not exists grocery_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  ingredient_id text not null references ingredients(id),
  qty_g numeric not null,
  pack_qty int not null default 0,
  cost numeric not null default 0,
  bought boolean not null default false
);

-- ---------- User data ----------

create table if not exists pantry (
  user_id uuid not null,
  ingredient_id text not null references ingredients(id),
  qty_g numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, ingredient_id)
);

create table if not exists ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  recipe_id text not null references recipes(id) on delete cascade,
  score int not null check (score between 1 and 5),
  created_at timestamptz not null default now()
);

create table if not exists price_corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  ingredient_id text not null references ingredients(id),
  city text not null default 'Ranchi',
  price_paid numeric not null,
  qty_g numeric not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  actions jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  feature text not null, -- chat_edit | fridge_scan | adaptation | summary | leftover
  created_at timestamptz not null default now()
);

create table if not exists subscriptions (
  user_id uuid primary key,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  status text not null default 'active',
  renews_at timestamptz,
  store text -- revenuecat | razorpay
);

-- ---------- Indexes (query paths used by the API) ----------
create index if not exists idx_recipe_ingredients_recipe on recipe_ingredients (recipe_id);
create index if not exists idx_recipe_ingredients_ingredient on recipe_ingredients (ingredient_id);
create index if not exists idx_recipes_status on recipes (status);
create index if not exists idx_recipes_meal_type on recipes using gin (meal_type);
create index if not exists idx_prices_ingredient on prices (ingredient_id);
create index if not exists idx_plans_user on plans (user_id, created_at desc);
create index if not exists idx_plan_meals_plan on plan_meals (plan_id, day, slot);
create index if not exists idx_grocery_items_plan on grocery_items (plan_id);
create index if not exists idx_videos_recipe on videos (recipe_id);
create index if not exists idx_chat_plan on chat_messages (plan_id, created_at);

create unique index if not exists uq_household_members_user on household_members (user_id);
create index if not exists idx_plans_household on plans (household_id);
create index if not exists idx_household_invites_email on household_invites (lower(email), status);

-- ---------- Helper functions ----------

-- "Is the signed-in user in this household?" for RLS policies. SECURITY DEFINER
-- so policies can call it without re-entering household_members' own policy.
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

-- ---------- Row Level Security ----------
-- Users see only their own rows; reference data (recipes/ingredients/prices)
-- is readable by everyone, writable by admins via the API service role.

-- Reference data: readable by everyone (recipe browsing, price tables), writable
-- only by the service role (admin panel / seed scripts). Without RLS enabled, a
-- public-schema table is writable with the anon key — this is the difference
-- between a recipe database and a vandalised one.
alter table ingredients enable row level security;
alter table nutrition enable row level security;
alter table prices enable row level security;
alter table recipes enable row level security;
alter table recipe_ingredients enable row level security;
alter table videos enable row level security;

create policy "ingredients are public" on ingredients for select using (true);
create policy "nutrition is public" on nutrition for select using (true);
create policy "prices are public" on prices for select using (true);
create policy "approved recipes are public" on recipes for select using (status = 'approved');
create policy "recipe ingredients are public" on recipe_ingredients for select using (true);
create policy "videos are public" on videos for select using (true);

alter table profiles enable row level security;
alter table households enable row level security;
alter table household_members enable row level security;
alter table household_invites enable row level security;
alter table plans enable row level security;
alter table plan_meals enable row level security;
alter table grocery_items enable row level security;
alter table pantry enable row level security;
alter table ratings enable row level security;
alter table price_corrections enable row level security;
alter table chat_messages enable row level security;
alter table ai_usage enable row level security;
alter table subscriptions enable row level security;

create policy "own profile" on profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Guest plans (user_id null) are writable by the service role only; authenticated
-- users see and modify their own rows.
create policy "plans readable by owner or household" on plans
  for select using (
    auth.uid() = user_id
    or (household_id is not null and public.is_household_member(household_id))
  );

create policy "own plans write" on plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own plan meals" on plan_meals
  for all using (exists (select 1 from plans p where p.id = plan_meals.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from plans p where p.id = plan_meals.plan_id and p.user_id = auth.uid()));

create policy "own grocery items" on grocery_items
  for all using (exists (select 1 from plans p where p.id = grocery_items.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from plans p where p.id = grocery_items.plan_id and p.user_id = auth.uid()));

create policy "own pantry" on pantry
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own ratings" on ratings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own price corrections" on price_corrections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own chat" on chat_messages
  for all using (exists (select 1 from plans p where p.id = chat_messages.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from plans p where p.id = chat_messages.plan_id and p.user_id = auth.uid()));

create policy "own ai usage" on ai_usage
  for select using (auth.uid() = user_id);

create policy "own subscription" on subscriptions
  for select using (auth.uid() = user_id);

create policy "own households" on households
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Members see everyone in their household. The membership check goes through
-- is_household_member() (SECURITY DEFINER): a policy on household_members that
-- queried household_members directly would recurse forever.
create policy "household members visible to members" on household_members
  for select using (user_id = auth.uid() or public.is_household_member(household_id));

create policy "households visible to members" on households
  for select using (public.is_household_member(id));

create policy "household invites visible to members" on household_invites
  for select using (public.is_household_member(household_id));
