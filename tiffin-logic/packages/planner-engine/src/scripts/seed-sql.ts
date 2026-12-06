/**
 * Generates database/seed.sql from the TypeScript data tables.
 *
 * The TS tables stay the single source of truth (they are what the engine
 * reads in tests, demo and offline mode). This script emits idempotent SQL
 * so the same data can live in Supabase/Postgres without drifting.
 *
 * Run: npm run seed:sql --workspace=@tiffin-logic/planner-engine
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { INGREDIENTS } from '../data/ingredients.js';
import { RECIPES } from '../data/recipes.js';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(here, '../../../../database/seed.sql');

function q(value: string | number | boolean | null): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

function arr(values: Array<string | number>): string {
  if (values.length === 0) return `'{}'`;
  return `array[${values.map((v) => q(v)).join(', ')}]`;
}

const lines: string[] = [];
const push = (s = '') => lines.push(s);

push('-- Tiffin Logic — seed data (generated from packages/planner-engine/src/data/*.ts)');
push('-- Do not edit by hand: run `npm run seed:sql` in the planner-engine workspace.');
push(`-- Generated: ${new Date().toISOString()}`);
push(`-- ${INGREDIENTS.length} ingredients, ${RECIPES.length} recipes.`);
push('');
push('begin;');
push('');

// ---- Ingredients + nutrition + prices ----
push('-- Ingredients');
for (const i of INGREDIENTS) {
  push(
    `insert into ingredients (id, name, hindi_name, shop_section, ifct_code, pack_sizes_g, ` +
      `is_root_vegetable, is_allium, contains_dairy, contains_egg, contains_meat, contains_honey) values (` +
      `${q(i.id)}, ${q(i.name)}, ${q(i.hindi_name)}, ${q(i.shop_section)}, ${q(i.ifct_code)}, ${arr(i.pack_sizes_g)}, ` +
      `${q(i.flags.is_root_vegetable)}, ${q(i.flags.is_allium)}, ${q(i.flags.contains_dairy)}, ` +
      `${q(i.flags.contains_egg)}, ${q(i.flags.contains_meat)}, ${q(i.flags.contains_honey)}) ` +
      `on conflict (id) do update set name = excluded.name, hindi_name = excluded.hindi_name, ` +
      `shop_section = excluded.shop_section, ifct_code = excluded.ifct_code, pack_sizes_g = excluded.pack_sizes_g, ` +
      `is_root_vegetable = excluded.is_root_vegetable, is_allium = excluded.is_allium, ` +
      `contains_dairy = excluded.contains_dairy, contains_egg = excluded.contains_egg, ` +
      `contains_meat = excluded.contains_meat, contains_honey = excluded.contains_honey;`,
  );
}
push('');

push('-- IFCT 2017 nutrition per 100 g');
for (const i of INGREDIENTS) {
  const n = i.nutrition;
  push(
    `insert into nutrition (ingredient_id, kcal, protein_g, carbs_g, fat_g, fibre_g) values (` +
      `${q(i.id)}, ${n.kcal}, ${n.protein_g}, ${n.carbs_g}, ${n.fat_g}, ${n.fibre_g}) ` +
      `on conflict (ingredient_id) do update set kcal = excluded.kcal, protein_g = excluded.protein_g, ` +
      `carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, fibre_g = excluded.fibre_g;`,
  );
}
push('');

push('-- Ranchi prices (admin-verified seed table)');
for (const i of INGREDIENTS) {
  push(
    `insert into prices (ingredient_id, city, price_per_kg, source) values (` +
      `${q(i.id)}, 'Ranchi', ${i.price_per_kg_inr}, 'admin') ` +
      `on conflict (ingredient_id, city) do update set price_per_kg = excluded.price_per_kg, updated_at = now();`,
  );
}
push('');

// ---- Recipes ----
push('-- Recipes');
for (const r of RECIPES) {
  push(
    `insert into recipes (id, name, diet, meal_type, cuisine, appliances, time_min, prep_ahead, skill, servings, steps, tags, youtube_query, rating, status, source) values (` +
      `${q(r.id)}, ${q(r.name)}, ${q(r.diet)}, ${arr(r.meal_type)}, ${q(r.cuisine)}, ${arr(r.appliances)}, ` +
      `${r.time_min}, ${q(r.prep_ahead)}, ${q(r.skill)}, ${r.servings}, ${arr(r.steps)}, ${arr(r.tags)}, ` +
      `${q(r.youtube_query)}, ${r.rating ?? 'null'}, ${q(r.status)}, 'admin') ` +
      `on conflict (id) do update set name = excluded.name, diet = excluded.diet, meal_type = excluded.meal_type, ` +
      `cuisine = excluded.cuisine, appliances = excluded.appliances, time_min = excluded.time_min, ` +
      `prep_ahead = excluded.prep_ahead, skill = excluded.skill, servings = excluded.servings, steps = excluded.steps, tags = excluded.tags, ` +
      `youtube_query = excluded.youtube_query, rating = excluded.rating, status = excluded.status;`,
  );
}
push('');

push('-- Recipe ingredients (grams per serving; 1:1 with the engine seed data)');
for (const r of RECIPES) {
  for (const ri of r.ingredients) {
    push(
      `insert into recipe_ingredients (recipe_id, ingredient_id, grams) values (` +
        `${q(r.id)}, ${q(ri.item)}, ${ri.grams}) ` +
        `on conflict (recipe_id, ingredient_id) do update set grams = excluded.grams;`,
    );
  }
}
push('');
push('commit;');
push('');

writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(
  `Wrote ${outPath}\n  ${INGREDIENTS.length} ingredients, ${RECIPES.length} recipes, ` +
    `${RECIPES.reduce((n, r) => n + r.ingredients.length, 0)} recipe-ingredient rows.`,
);
