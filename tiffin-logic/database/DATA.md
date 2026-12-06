# Seed data: how the numbers were arrived at

Everything the app charges a household traces back to two TS files:

| File | Contents |
| --- | --- |
| `packages/planner-engine/src/data/ingredients.ts` | 150 ingredients · Hindi names · shop section · pack sizes · IFCT-approximate nutrition · `price_per_kg_inr` · 6 diet flags |
| `packages/planner-engine/src/data/recipes.ts` | 222 approved recipes · diet · slots · appliances · time · grams per ingredient · steps · tags · `youtube_query` |

`npm run seed:sql` (in `packages/planner-engine`) regenerates
`database/seed.sql` from those two files. **Do not edit `seed.sql` by hand** — it
is overwritten on the next run. Change the TS data, regenerate, re-verify.

```bash
npm run build --workspace=@tiffin-logic/planner-engine
npm run seed:sql --workspace=@tiffin-logic/planner-engine   # 150 / 222 / 1452
npm run db:verify                                          # 22 checks, PGlite
```

## Where the prices come from

One figure per ingredient: **Ranchi retail, ₹ per kg, as of 6 December 2026**.
Collected from three kinds of source, in this order of preference:

1. **Local retail reporting** — e.g. the 24 Nov 2026 Ranchi market report
   (post-Cyclone Akvan easing) giving tomato and cauliflower ₹40/kg, potato ₹25,
   capsicum ₹40, beans ₹40, cabbage ₹35, radish ₹30, green chilli ₹50, okra ₹60,
   coriander ₹40–50/kg.
2. **Ranchi market-price pages** (vegetablemarketprice.com, Ranchi) for onion
   ₹22–27, tomato ₹31–39, potato ₹23–29, carrot ₹47–59, spinach ₹14–18,
   ginger ₹80–101, garlic ₹127–159.
3. **All-India retail baselines** from the Price Monitoring Cell / FCAI feed
   (4 Dec 2026) for staples: rice ₹48.47, wheat ₹32.84, atta ₹38.19, arhar
   ₹136.96, urad ₹127.34, moong ₹115.64, masoor ₹90.79, chana dal ₹96.22. These
   are *national* numbers, so they are treated as a floor/ceiling guide and
   adjusted toward what Ranchi shops were actually quoting.

Packaged goods and animal products (milk ₹58/L, curd ₹75, paneer ₹440, eggs
₹160/dozen equivalent, chicken ₹200, ghee ₹700, bread ₹82) come from Ranchi
grocery-price listings and local quotes.

The table stores **one** figure per ingredient (`price_per_kg_inr`) — the price
a Ranchi household would pay that week, not a wholesale quote. Provenance lives
here and in the header comment of `ingredients.ts`, not in a per-row field: the
API's `source` column on `prices` means something else (whether a price is
admin-set or came from a user correction), so it would be wrong to overload it.

**Honest limitations.** These are single snapshots, not a live feed. Vegetable
prices in Ranchi moved 30% in a fortnight after the cyclone, so a seed dated
6 Dec 2026 will drift. The app shows the date, `price_corrections` records user
disputes for admin review, and the schema keeps `source` (`admin` vs
`user_correction`) so a corrected price is never confused with a collected one.

## Diet flags (why they exist)

```sql
is_root_vegetable  is_allium  contains_dairy  contains_egg  contains_meat  contains_honey
```

Jain = no root vegetables, no alliums (and no meat/egg by extension);
vegan = no dairy, egg, meat or honey. These are **data**, not code, so the
recipe filter and the SQL audits read the same truth:

```sql
-- Jain plan safety, straight from the database
select r.id from recipes r
join recipe_ingredients ri on ri.recipe_id = r.id
join ingredients i on i.id = ri.ingredient_id
where r.diet = 'jain' and (i.is_root_vegetable or i.is_allium);   -- must be empty
```

Before the flags existed, the audit was a hand-written id list
(`onion, garlic, potato, carrot, ginger`) that silently missed every root
vegetable added later. `tools/db-verify.mts` now runs the flag-based query, plus
the vegan and vegetarian equivalents, on every `npm run verify`.

## Capacity, not just validity

A diet can be "safe" and still be unusable: 27 Jain dishes cannot fill a
14-day, four-slot plan at two repeats per dish. `db:verify` therefore checks that
each **user diet** — including every diet it is allowed to eat — has at least 8
visible dishes in every slot:

| diet | breakfast | lunch | evening snack | dinner |
| --- | --- | --- | --- | --- |
| veg | 59 | 82 | 68 | 83 |
| egg | 66 | 87 | 72 | 89 |
| non-veg | 70 | 95 | 76 | 101 |
| jain | 10 | 24 | 11 | 22 |
| vegan | 12 | 18 | 13 | 18 |

The stove-only corners of that table are what drove the last data pass: Jain
lunch had exactly **one** stove-only dish and vegan lunch three, so
`recipes.ts` gained 14 stove-only Jain mains and 8 stove-only vegan mains.

## Re-seeding a live database

```bash
export PGPASSWORD=$(cat apps/api/.db-password)
psql "host=aws-0-ap-south-1.pooler.supabase.com user=postgres.bwzdxlerenbyhkkuehqk dbname=postgres" \
  -v ON_ERROR_STOP=1 -f database/migrations/2026-12-06-ingredient-flags.sql
psql "host=aws-0-ap-south-1.pooler.supabase.com user=postgres.bwzdxlerenbyhkkuehqk dbname=postgres" \
  -v ON_ERROR_STOP=1 -f database/seed.sql
```

Both are idempotent (`on conflict … do update`), so re-running is safe. Expect
about 6–8 minutes: 1,452 recipe-ingredient upserts over the session pooler.
