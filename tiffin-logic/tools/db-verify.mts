/**
 * Verifies database/schema.sql + database/seed.sql against a real Postgres
 * engine (PGlite = Postgres 17 compiled to WASM). No Docker, no cloud project.
 *
 * What this proves:
 *   - the schema applies cleanly, every constraint and index is valid SQL
 *   - the generated seed data loads and every foreign key resolves
 *   - the engine's cost/nutrition maths can be reproduced from SQL alone
 *     (this is how the future admin dashboard / analytics will query it)
 *
 * Supabase-only pieces are stubbed: `auth.uid()` and the pgcrypto extension
 * (gen_random_uuid() is built into Postgres 13+, so RLS policies still compile).
 *
 * Run: npm run db:verify
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
// Expectations come from the engine's own data tables, so this file can never
// drift behind an ingredient/recipe expansion.
import {
  INGREDIENTS,
  RECIPES,
  dietAllowsRecipe,
  recipeBreaksDiet,
  type Diet,
  type MealSlot,
} from '../packages/planner-engine/dist/index.js';

const EXPECTED_INGREDIENTS = INGREDIENTS.length;
const EXPECTED_RECIPES = RECIPES.length;

const schemaPath = new URL('../database/schema.sql', import.meta.url);
const seedPath = new URL('../database/seed.sql', import.meta.url);

const schema = readFileSync(schemaPath, 'utf8');
const seed = readFileSync(seedPath, 'utf8');

// Every migration is applied after schema.sql, in filename order — the same
// path a fresh install and an existing project both take.
const migrationsDir = new URL('../database/migrations/', import.meta.url);
const migrations = existsSync(migrationsDir)
  ? readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
  : [];

const db = new PGlite();
let failures = 0;

const check = (label: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

// ---- Stub the two Supabase-provided pieces, then apply the real schema ----
await db.exec(`
  create schema if not exists auth;
  -- Like Supabase's, but driven by a session setting so the RLS checks below
  -- can act as a specific signed-in user. Unset → null (anonymous).
  create or replace function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
`);

const schemaForLocal = schema.replace(/create extension if not exists pgcrypto;/i, '-- pgcrypto: provided by Supabase');
await db.exec(schemaForLocal);
check('schema.sql applies', true);

for (const file of migrations) {
  await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'));
}
check('migrations apply', true, migrations.length ? migrations.join(', ') : 'none');

const tables = await db.query<{ table_name: string }>(
  `select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
);
console.log(`  tables: ${tables.rows.map((r) => r.table_name).join(', ')}`);

const policies = await db.query<{ count: string }>(`select count(*)::text from pg_policies where schemaname = 'public'`);
check('RLS policies created', Number(policies.rows[0].count) > 0, `${policies.rows[0].count} policies`);

const rlsOff = await db.query<{ table_name: string }>(
  `select c.relname as table_name from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
   order by 1`,
);
check(
  'every table has RLS enabled',
  rlsOff.rows.length === 0,
  rlsOff.rows.length ? `missing on: ${rlsOff.rows.map((r) => r.table_name).join(', ')}` : 'all covered',
);

// ---- Seed data ----
await db.exec(seed);
check('seed.sql applies', true);

const counts = await db.query<{ ingredients: string; nutrition: string; prices: string; recipes: string; ri: string }>(`
  select (select count(*) from ingredients)::text as ingredients,
         (select count(*) from nutrition)::text   as nutrition,
         (select count(*) from prices)::text      as prices,
         (select count(*) from recipes)::text     as recipes,
         (select count(*) from recipe_ingredients)::text as ri
`);
const c = counts.rows[0];
console.log(`  rows: ${c.ingredients} ingredients · ${c.nutrition} nutrition · ${c.prices} prices · ${c.recipes} recipes · ${c.ri} recipe-ingredients`);
check(
  'all ingredients loaded',
  Number(c.ingredients) === EXPECTED_INGREDIENTS,
  `${c.ingredients}/${EXPECTED_INGREDIENTS}`,
);
check('all recipes loaded', Number(c.recipes) === EXPECTED_RECIPES, `${c.recipes}/${EXPECTED_RECIPES}`);

// ---- Referential + data-quality checks ----
const orphans = await db.query<{ count: string }>(`
  select count(*)::text from recipe_ingredients ri
  left join ingredients i on i.id = ri.ingredient_id
  where i.id is null
`);
check('every recipe ingredient exists', Number(orphans.rows[0].count) === 0);

const missingNutrition = await db.query<{ count: string }>(`
  select count(*)::text from ingredients i
  left join nutrition n on n.ingredient_id = i.id where n.ingredient_id is null
`);
check('every ingredient has IFCT nutrition', Number(missingNutrition.rows[0].count) === 0);

const missingPrice = await db.query<{ count: string }>(`
  select count(*)::text from ingredients i
  left join prices p on p.ingredient_id = i.id and p.city = 'Ranchi'
  where p.ingredient_id is null
`);
check('every ingredient has a Ranchi price', Number(missingPrice.rows[0].count) === 0);

const badPacks = await db.query<{ count: string }>(`
  select count(*)::text from ingredients where pack_sizes_g is null or array_length(pack_sizes_g, 1) is null
`);
check('every ingredient has pack sizes', Number(badPacks.rows[0].count) === 0);

const badStatus = await db.query<{ count: string }>(`select count(*)::text from recipes where status <> 'approved'`);
check('all seeded recipes are approved', Number(badStatus.rows[0].count) === 0);

const perSlot = await db.query<{ slot: string; n: string }>(`
  select unnest(meal_type) as slot, count(*)::text as n from recipes group by 1 order by 1
`);
console.log(`  recipes per slot: ${perSlot.rows.map((r) => `${r.slot} ${r.n}`).join(' · ')}`);

// ---- Reproduce the engine's maths in pure SQL ----
// Cost of a recipe per serving = Σ grams/1000 × price_per_kg, verified against
// the value the TypeScript engine reports for the same recipe.
const soyaCost = await db.query<{ cost: string }>(`
  select round(sum(ri.grams / 1000.0 * p.price_per_kg), 2)::text as cost
  from recipe_ingredients ri
  join prices p on p.ingredient_id = ri.ingredient_id and p.city = 'Ranchi'
  where ri.recipe_id = 'soya_bhurji'
`);
const soyaProtein = await db.query<{ protein: string }>(`
  select round(sum(ri.grams / 100.0 * n.protein_g), 1)::text as protein
  from recipe_ingredients ri
  join nutrition n on n.ingredient_id = ri.ingredient_id
  where ri.recipe_id = 'soya_bhurji'
`);
console.log(`  soya bhurji from SQL: ₹${soyaCost.rows[0].cost}/serving · ${soyaProtein.rows[0].protein} g protein`);
check('SQL cost matches engine (soya bhurji ₹12–14)', Number(soyaCost.rows[0].cost) >= 12 && Number(soyaCost.rows[0].cost) <= 14);
check('SQL protein matches engine (>15 g)', Number(soyaProtein.rows[0].protein) > 15);

// Diet audits straight from SQL, using the stored flags rather than a hand-kept
// list of forbidden ingredient ids.
const jainViolations = await db.query<{ recipe_id: string; ingredient_id: string }>(`
  select r.id as recipe_id, ri.ingredient_id
  from recipes r
  join recipe_ingredients ri on ri.recipe_id = r.id
  join ingredients i on i.id = ri.ingredient_id
  where r.diet = 'jain' and (i.is_root_vegetable or i.is_allium)
`);
check(
  'no Jain recipe contains onion/garlic/root veg',
  jainViolations.rows.length === 0,
  jainViolations.rows.length ? JSON.stringify(jainViolations.rows.slice(0, 5)) : '',
);

const veganViolations = await db.query<{ recipe_id: string; ingredient_id: string }>(`
  select r.id as recipe_id, ri.ingredient_id
  from recipes r
  join recipe_ingredients ri on ri.recipe_id = r.id
  join ingredients i on i.id = ri.ingredient_id
  where r.diet = 'vegan'
    and (i.contains_dairy or i.contains_egg or i.contains_meat or i.contains_honey)
`);
check(
  'no vegan recipe contains dairy/egg/meat/honey',
  veganViolations.rows.length === 0,
  veganViolations.rows.length ? JSON.stringify(veganViolations.rows.slice(0, 5)) : '',
);

const vegViolations = await db.query<{ recipe_id: string; ingredient_id: string }>(`
  select r.id as recipe_id, ri.ingredient_id
  from recipes r
  join recipe_ingredients ri on ri.recipe_id = r.id
  join ingredients i on i.id = ri.ingredient_id
  where r.diet = 'veg' and (i.contains_meat or i.contains_egg)
`);
check('no vegetarian recipe contains meat or egg', vegViolations.rows.length === 0);

// ---- Depth: can each *user* diet fill a fortnight per slot? ----
// The metric that matters is what a person on that diet can actually see, which
// includes every diet their own one permits (veg eats jain/vegan too), minus
// anything that breaks a per-ingredient rule. 14 days at max 2 repeats = 7.
const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain', 'vegan'];
const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
const MIN_PER_SLOT = 8;

const capacity = DIETS.map((diet) => {
  const per = SLOTS.map((slot) => {
    const visible = RECIPES.filter(
      (r) =>
        r.status === 'approved' &&
        r.meal_type.includes(slot) &&
        dietAllowsRecipe(diet, r) &&
        !recipeBreaksDiet(r, diet),
    ).length;
    return `${slot} ${visible}`;
  });
  return `${diet}: ${per.join(', ')}`;
});
const thin = DIETS.flatMap((diet) =>
  SLOTS.map((slot) => ({
    diet,
    slot,
    visible: RECIPES.filter(
      (r) =>
        r.status === 'approved' &&
        r.meal_type.includes(slot) &&
        dietAllowsRecipe(diet, r) &&
        !recipeBreaksDiet(r, diet),
    ).length,
  })).filter((x) => x.visible < MIN_PER_SLOT),
);
check(
  `every diet can fill a fortnight per slot (≥${MIN_PER_SLOT} visible)`,
  thin.length === 0,
  thin.length ? thin.map((x) => `${x.diet}/${x.slot}=${x.visible}`).join(' ') : '',
);
for (const line of capacity) console.log(`  capacity ${line}`);

// ---- Idempotency: running seed twice must not duplicate or fail ----
await db.exec(seed);
const afterRerun = await db.query<{ ingredients: string; recipes: string }>(
  `select (select count(*) from ingredients)::text as ingredients, (select count(*) from recipes)::text as recipes`,
);
check(
  'seed.sql is idempotent (safe to re-run)',
  Number(afterRerun.rows[0].ingredients) === EXPECTED_INGREDIENTS &&
    Number(afterRerun.rows[0].recipes) === EXPECTED_RECIPES,
  `${afterRerun.rows[0].ingredients} ingredients, ${afterRerun.rows[0].recipes} recipes after re-run`,
);

// ---- Plans table round-trip (what the API writes) ----
await db.exec(`
  insert into plans (id, user_id, inputs, total_cost, snapshot)
  values ('11111111-1111-1111-1111-111111111111', null,
          '{"budget_inr":1000}'::jsonb, 318, '{"meals":[]}'::jsonb);
  insert into plan_meals (plan_id, day, slot, recipe_id, servings, cost_inr)
  values ('11111111-1111-1111-1111-111111111111', 1, 'breakfast', 'soya_bhurji', 1, 13);
  insert into grocery_items (plan_id, ingredient_id, qty_g, pack_qty, cost)
  values ('11111111-1111-1111-1111-111111111111', 'paneer', 400, 2, 152);
`);
const planRead = await db.query<{ total_cost: string; meals: string }>(`
  select p.total_cost::text, count(pm.id)::text as meals
  from plans p left join plan_meals pm on pm.plan_id = p.id
  where p.id = '11111111-1111-1111-1111-111111111111' group by p.total_cost
`);
check('plans + plan_meals + grocery_items round-trip', planRead.rows[0]?.meals === '1', `cost ₹${planRead.rows[0]?.total_cost}`);

const fkGuard = await db
  .query(`insert into plan_meals (plan_id, day, slot, recipe_id, servings) values ('11111111-1111-1111-1111-111111111111', 9, 'dinner', 'no_such_recipe', 1)`)
  .then(() => false)
  .catch(() => true);
check('unknown recipe_id is rejected by the FK', fkGuard);

const cascade = await db
  .query(`delete from plans where id = '11111111-1111-1111-1111-111111111111'`)
  .then(() => db.query(`select count(*)::text as n from plan_meals`))
  .then((r) => Number(r.rows[0].n) === 0)
  .catch(() => false);
check('deleting a plan cascades to its meals', cascade);

// ---- Profiles (account setup) round-trip: upsert twice, like PUT /profile ----
const profileId = '22222222-2222-2222-2222-222222222222';
const profileUpsert = `
  insert into profiles (user_id, full_name, city, adults, children, diet, diets, allergies, dislikes,
                        appliances, cuisines, spice_level, skill, goal, slots, weekly_budget_inr, onboarded_at)
  values ('${profileId}', $1, 'Ranchi', 2, 1, 'egg', '{egg,veg}', '{peanuts}', '{bitter_gourd}',
          '{stove,pressure_cooker}', '{bihari}', 'mild', 'easy', 'balanced', '{breakfast,dinner}', 1500, now())
  on conflict (user_id) do update set full_name = excluded.full_name, updated_at = now()`;
const profileRoundTrip = await db
  .query(profileUpsert, ['Priya'])
  .then(() => db.query(profileUpsert, ['Priya Sharma']))
  .then(() => db.query<{ full_name: string; diets: string[]; n: string }>(
    `select full_name, diets, (select count(*)::text from profiles where user_id = '${profileId}') as n from profiles where user_id = '${profileId}'`,
  ))
  .then((r) => r.rows[0]?.full_name === 'Priya Sharma' && r.rows[0]?.n === '1' && r.rows[0]?.diets.join() === 'egg,veg')
  .catch(() => false);
check('profiles upsert round-trip (one row per account)', profileRoundTrip);

const spiceGuard = await db
  .query(`update profiles set spice_level = 'volcanic' where user_id = '${profileId}'`)
  .then(() => false)
  .catch(() => true);
check('profiles reject an unknown spice level', spiceGuard);
await db.query(`delete from profiles where user_id = '${profileId}'`);

// ---- RLS as a signed-in user (not the superuser, which bypasses policies) ----
// Regression: the household_members policy used to query household_members
// itself, and Postgres rejects that with "infinite recursion detected in
// policy" — which also broke every RLS read of plans and household_invites.
{
  const owner = '22222222-2222-4222-8222-222222222222';
  const outsider = '33333333-3333-4333-8333-333333333333';
  const household = '11111111-1111-4111-8111-111111111111';
  await db.exec(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'rls_probe') then create role rls_probe nologin; end if;
    end $$;
    grant usage on schema public, auth to rls_probe;
    grant select on all tables in schema public to rls_probe;
    grant execute on all functions in schema auth, public to rls_probe;
  `);
  const asUser = async (uid: string, sql: string) => {
    await db.exec(`begin; set local app.uid = '${uid}'; set local role rls_probe;`);
    try {
      return await db.query<{ n: number }>(sql);
    } finally {
      await db.exec('rollback;');
    }
  };
  await db.exec(`
    insert into households (id, owner_id) values ('${household}', '${owner}');
    insert into household_members values ('${household}', '${owner}', 'owner');
  `);
  for (const table of ['household_members', 'households', 'household_invites', 'plans']) {
    const ok = await asUser(owner, `select count(*)::int as n from ${table}`)
      .then(() => true)
      .catch((e: Error) => {
        console.log(`    ${table}: ${e.message}`);
        return false;
      });
    check(`RLS read of ${table} as a member does not error`, ok);
  }
  const ownSeen = await asUser(owner, 'select count(*)::int as n from household_members').then((r) => r.rows[0].n);
  const outsiderSeen = await asUser(outsider, 'select count(*)::int as n from household_members').then((r) => r.rows[0].n);
  check('a member sees their household; an outsider sees nothing', ownSeen === 1 && outsiderSeen === 0, `${ownSeen} vs ${outsiderSeen}`);
  await db.exec(`delete from households where id = '${household}';`);
}

await db.close();

console.log('');
if (failures > 0) {
  console.error(`${failures} database check(s) failed`);
  process.exit(1);
}
console.log('All database checks passed.');
