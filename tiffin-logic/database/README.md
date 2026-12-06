# Database (Supabase Postgres)

```
database/
├── schema.sql   # 18 tables, indexes, Row Level Security
└── seed.sql     # generated from the engine's TS data — do not edit by hand
```

## Verified, not assumed

`npm run db:verify` boots a real Postgres 17 engine (PGlite, WASM — no Docker,
no cloud project) and checks 18 things: every constraint and index is valid
SQL, the seed loads, every foreign key resolves, RLS is on everywhere, the seed
is idempotent, cascades work — and the engine's maths can be reproduced in pure
SQL:

```
SQL:      soya bhurji = ₹13.35/serving · 27.4 g protein
Engine:   soya bhurji = ₹13/serving    · 27.4 g protein   ✓
```

That last check matters: it means the admin dashboard and future analytics can
trust SQL aggregates to agree with what users see in the app.

## Live project (already set up)

```
project:  tiffin-logic   ref: bwzdxlerenbyhkkuehqk   region: ap-south-1 (Mumbai)
```

Applied 2026-12-06. To reapply or migrate:

```bash
export PGPASSWORD=$(cat apps/api/.db-password)
psql -h aws-0-ap-south-1.pooler.supabase.com -p 5432 \
     -U postgres.bwzdxlerenbyhkkuehqk -d postgres \
     -f database/schema.sql -f database/seed.sql
```

**Connection gotcha:** `db.<ref>.supabase.co:5432` is **IPv6-only**, so `psql`
fails with "Network is unreachable" on IPv4-only networks (this sandbox
included). Use the **session pooler** shown above — same credentials, IPv4.
Migrations need session mode (5432), not transaction mode (6543).

## Apply to a Supabase project

**Option A — SQL editor (fastest):** open the project → SQL Editor → paste
`schema.sql`, run → paste `seed.sql`, run.

**Option B — CLI:**

```bash
supabase link --project-ref <ref>
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
```

**Then point the API at it:**

```bash
# apps/api/.env
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key>   # server-side only, never in the app
```

The API logs `Persistence: Supabase Postgres` on boot and `GET /health` reports
`"persistence":"supabase"`. To confirm the round-trip against the real project:

```bash
set -a; . apps/api/.env; set +a
npm test --workspace=@tiffin-logic/api
```

With credentials present the whole API suite runs against the real project, so
it cleans up after itself (`afterAll` deletes every plan it created).

A live test (`test/supabase.live.test.ts`) saves a plan, reads it back and
asserts the numbers are identical, then deletes it. It is skipped when no
credentials are present, so `npm test` stays green offline.

## Regenerating the seed

The TypeScript tables are the single source of truth (the engine reads them for
tests, the demo and offline mode). After editing
`packages/planner-engine/src/data/*.ts`:

```bash
npm run seed:sql --workspace=@tiffin-logic/planner-engine   # rewrites database/seed.sql
npm run db:verify                                          # proves it still loads
```

## Schema notes worth knowing

- **`plans.snapshot` (jsonb)** stores the engine's `PlanResult` verbatim. Reads
  return it untouched, so a plan always shows exactly the numbers the engine
  calculated — no second implementation of the maths can drift.
- **`plan_meals` / `grocery_items`** are *queryable projections* written
  alongside (for history, analytics and shopping views). Writes are best-effort:
  if reference data isn't seeded, the API logs a warning instead of failing the
  user's plan.
- **RLS is on for every table.** Reference data (ingredients, nutrition, prices,
  recipes, videos) has a *select-only* public policy — readable by the app,
  writable only by the service role. User tables are scoped to `auth.uid()`.
  Without RLS, a public-schema table is writable with the anon key.
- **`plans.user_id` is nullable** so guest plans work before auth ships. Guest
  plans are only reachable with the service role.
- **Prices carry a `source`** (`admin` | `user_correction`) and the corrections
  table has a `pending` state — user price reports reach the table only after
  review (spec: price corrections).
- `videos` exists so YouTube IDs can be batch-fetched and cached; the app never
  calls the YouTube API per user (spec: quota + no invented links).

## Verified against the live project

```
anon GET  /rest/v1/recipes        → 200   (reference data is public read)
anon POST /rest/v1/ingredients    → 401   (blocked by RLS)
anon PATCH /rest/v1/prices        → 204   ← but ZERO rows changed (see below)
anon DELETE /rest/v1/recipes      → 204   ← but ZERO rows changed
onion price after the attempt     → ₹42   (unchanged)
```

**Monitoring caveat worth knowing:** PostgREST returns `204 No Content` when RLS
filters out every row, so a blocked `PATCH`/`DELETE` *looks* successful. Never
treat 2xx on a write as proof it applied — check `Prefer: return=representation`
for an affected-row count, or verify the data. `INSERT` is the honest one: it
returns `401` because the row can't be hidden from the check.
