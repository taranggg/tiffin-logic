# Tiffin Logic — how it is built

A full walkthrough of the project: what it does, the stack, the order the pieces
were built in, and how a request travels from a tap on the phone to a rupee
figure on screen. Everything here describes the code in this repo as it stands.

---

## 1. What the product is

A budget-first Indian meal planner. You say *"₹1,000, 7 days, breakfast + dinner,
2 adults, veg, I have a stove and a pressure cooker"* and it produces:

- a day-by-day plan of real Indian dishes that fit your diet and your kitchen,
- a grocery list rounded to real pack sizes (500 g / 1 kg), grouped by shop section,
- honest money maths — food eaten vs shopping bill vs what's left in your kitchen,
- protein/calorie per day, computed from ingredient grams,
- swaps, family sharing, and "ask AI" edits in plain language.

The single non-negotiable rule: **every number the user sees is computed by the
planner engine** — never by the AI, never by the app, never by a template string
with a placeholder in it.

---

## 2. Tech stack

### Language & runtime
| Piece | Version / choice | Why |
| --- | --- | --- |
| TypeScript | 5.6 (engine/API), 6.0 (app) | One language across all three tiers |
| Node.js | ≥ 20 | `process.loadEnvFile`, native `fetch`, no dotenv needed |
| npm workspaces | root `package.json` | Monorepo without extra tooling (spec suggests pnpm+Turborepo; this is swappable) |

### Backend
| Piece | Version | Notes |
| --- | --- | --- |
| NestJS | 11 | Modules, DI, guards, DTO validation |
| class-validator / class-transformer | 0.14 / 0.5 | `ValidationPipe({ whitelist, forbidNonWhitelisted })` on every route |
| Postgres | Supabase, PG 17.12, ap-south-1 | Reached over the PostgREST REST API with the **service-role key** (server-side only) |
| Supabase Auth | GoTrue | Email+password; signup pre-confirmed via Admin API for the MVP |
| Row Level Security | 20 policies on 19 tables | Reference data read-only to the public, plans scoped to owner/household |
| Vitest | 2.1 | 90 API tests, supertest for HTTP |
| PGlite | 0.6 (`@electric-sql/pglite`) | Real Postgres compiled to WASM — the schema+seed are verified on every `npm run verify` with no Docker |

### Frontend
| Piece | Version | Notes |
| --- | --- | --- |
| Expo | SDK 58 | One codebase → web + iOS + Android |
| React Native | 0.88 | |
| React | 19.3 | |
| react-native-web | 0.21 | The web build runs in a browser, which is how it's tested |
| AsyncStorage | 2.2 | Session and guest-plan ids survive reloads |
| Playwright (chromium-core) | 1.65 | 14-step browser smoke test with screenshots |

### Data & tooling
| Piece | Notes |
| --- | --- |
| IFCT 2017 (NIN Hyderabad) | Per-100 g nutrition values, labelled approximate |
| `tsx` | Runs `.ts`/`.mts` scripts directly (seed generator, DB verifier) |
| No ORM | PostgREST + hand-written SQL. `plans.snapshot` stores the engine's `PlanResult` verbatim |

---

## 3. Repository map

```
tiffin-logic/
├── package.json                    # npm workspaces + root scripts (verify = typecheck + tests + db)
├── .github/workflows/ci.yml        # CI: typecheck, all tests, database checks, web build
├── tools/db-verify.mts             # schema + seed + RLS checks on real Postgres (PGlite/WASM)
├── packages/
│   └── planner-engine/             # pure logic, zero I/O — used by the API (and mirrored by the app)
│       ├── src/
│       │   ├── types/              # PlannerInput, Recipe, Ingredient, PlanResult…  (index.ts barrel)
│       │   ├── constants/          # slot weights, diet rules, labels
│       │   ├── data/               # 150 ingredients (IFCT + Ranchi ₹), 222 recipes
│       │   ├── core/               # cost, nutrition, filter, scoring, grocery
│       │   ├── planner/            # validate → build → repair → upgrade → report; swap
│       │   ├── scripts/            # demo + seed.sql generator (not shipped in dist)
│       │   └── index.ts            # the package's public API
│       └── tests/                  # planner + guard tests (vitest)
├── apps/
│   ├── api/                        # NestJS — thin, hardened HTTP layer over the engine
│   │   ├── src/
│   │   │   ├── main.ts             # bootstrap: helmet, CORS, body limit, graceful shutdown
│   │   │   ├── app.module.ts       # config, rate limits, error filter, request ids, modules
│   │   │   ├── config/             # env → typed config; fails fast on bad values
│   │   │   ├── common/             # Supabase REST client, exception filter, request-id middleware
│   │   │   └── modules/            # one folder per feature, each with dto/, repositories/, index.ts
│   │   │       ├── auth/  health/  recipes/  ingredients/
│   │   │       └── plans/ households/  pantry/  ai/
│   │   └── test/                   # supertest e2e + unit tests (hermetic; live tests opt-in)
│   └── mobile/                     # Expo app (SDK 58)
│       ├── index.ts                # registers src/app
│       ├── src/
│       │   ├── app/                # App (providers + fonts), Gate, Shell, route table
│       │   ├── api/                # HTTP client (timeouts, token refresh), types, endpoints
│       │   ├── config/             # build-time env (EXPO_PUBLIC_API_URL)
│       │   ├── providers/          # Auth, AppState, Busy, Feedback, Celebrate — one folder each
│       │   ├── components/         # design system: <group>/<Component>/{Component.tsx,index.ts}
│       │   │   ├── primitives/ layout/ typography/ media/ buttons/ forms/
│       │   │   └── display/ overlays/ feedback/ illustrations/ navigation/ plan/
│       │   ├── screens/            # <Name>Screen/{<Name>Screen.tsx,index.ts}
│       │   ├── hooks/              # useShake, usePersisted, useReducedMotion, useVoice
│       │   ├── services/           # storage, secure session storage, haptics, reminders, local lists
│       │   ├── logic/              # pure, React-free rules (journey, validation, plan maths…)
│       │   ├── i18n/               # English/Hindi copy hook
│       │   ├── theme/              # tokens (colour, type, space, motion) + layout constants
│       │   ├── constants/          # icon set, bundled food photos
│       │   └── utils/              # formatting (₹, grams, slots)
│       ├── tests/                  # vitest: logic, formatting, API client
│       ├── e2e/smoke.mjs           # headless Chromium walkthrough + screenshots
│       └── server.mjs              # static host + API proxy for the web build
└── database/
    ├── schema.sql                  # tables, indexes, RLS (idempotent)
    ├── seed.sql                    # GENERATED from the engine's data tables
    └── migrations/                 # dated, re-runnable changes
```

Every folder exposes its public surface through an `index.ts`. Code outside a
folder imports from that index, never from a file deep inside it. Inside a
package or app, the same rule applies one level down: a component imports
another component's folder (`../../buttons/PrimaryButton`), and screens import
the whole kit (`../../components`).

---

## 4. The build order (how it was actually made)

Each step was finished and verified before the next began — the planner could be
tested from a terminal long before any UI existed.

### Step 1 — The engine, with no framework at all
`packages/planner-engine` is pure TypeScript: data in, plan out. No Express, no
React, no database. That decision is why the maths is trustworthy and why the
same code runs in the API, in tests, and in `npm run demo`.

### Step 2 — The data tables as the single source of truth
`ingredients.ts` and `recipes.ts` hold everything: nutrition, prices, pack sizes,
diet flags, appliances, grams, steps. `npm run seed:sql` reads them and *writes*
`database/seed.sql`. You never hand-edit the SQL — you change the data and
regenerate, so the code and the database can't disagree.

### Step 3 — The database schema
19 tables. Reference data (`ingredients`, `nutrition`, `prices`, `recipes`,
`recipe_ingredients`) is read-only to the public. User data (`plans`,
`plan_meals`, `grocery_items`, `households`, `chat_messages`, `ai_usage`) is
RLS-scoped. `plans.snapshot` stores the engine's full result as JSONB — the read
path can't drift, because there is only one copy of the numbers.

### Step 4 — The verification harness before the API
`tools/db-verify.mts` boots real Postgres in WASM, applies `schema.sql`, applies
every migration, applies the seed, and runs 22 checks — including "does SQL cost
match the engine's cost" and "does any Jain recipe contain an allium". This means
schema/seed breakage is caught in seconds without touching the live project.

### Step 5 — The API
NestJS modules wrap the engine. Storage sits behind a repository interface with
two implementations (in-memory and Supabase), so the whole test suite runs with
no network. A half-configured Supabase refuses to boot rather than silently
losing plans to memory.

### Step 6 — The app
Expo, but browser-first: `expo export --platform web` plus `server.mjs` (static
files + proxy to :3001) means the entire product can be driven by Playwright in
CI — and previewed in a sandbox without CORS pain.

### Step 7 — Accounts, history, households
Supabase Auth, owned plans, "My plans", session restore. Then families: invite by
email, one shared plan, swap as a member, leave/dissolve — enforced server-side
*and* in RLS, so a leaked id doesn't leak a week.

### Step 8 — Phase 2 AI, with the guardrail first
Chat edits, fridge/stock adaptation, appliance adaptation. Built so the AI can
only ever *pick* from what the engine offers, and every figure is recomputed.

### Step 9 — Data depth
46 → **150 ingredients**, 45 → **222 recipes**, with Ranchi retail prices
collected for Dec 2026, SQL flag audits, a capacity check per diet, and a
3,600-plan fuzz that must produce zero invalid plans.

### Step 10 — Guest → account
A week built signed-out is kept: ids remembered locally, `POST /plans/claim`
attaches the unowned ones on sign-in, an already-owned plan is refused.

---

## 5. How a plan is actually computed

`buildPlan(input)` runs five phases. This is the heart of the product.

### Phase 0 — defaults and the money split
`withDefaults()` fills `max_repeats_per_recipe: 2`, `city: 'Ranchi'`,
`child_portion_factor: 0.6`, weekend days.

Then the budget is split **by slot weight**, not evenly:

```
totalWeight = Σ SLOT_WEIGHT[slot] × duration_days
target[slot] = budget × SLOT_WEIGHT[slot] / totalWeight
```

`SLOT_WEIGHTS` = breakfast 1.0 · lunch 1.25 · evening snack 0.5 · dinner 1.25.
So ₹1,000 / 7 days / breakfast+dinner / 1 person → breakfast ≈ ₹57, dinner ≈ ₹86.
The split is a *target*, not a cap; only the total budget is hard.

### Phase 1 — Hard filters (`filter.ts`)
A recipe is only a candidate if **all** of these hold:

- `status === 'approved'`
- diet compatibility (`veg` may also eat Jain/vegan dishes; `nonveg` may eat everything)
- per-ingredient diet safety via flags — Jain: no `is_root_vegetable`, no `is_allium`;
  vegan: no dairy/egg/meat/honey
- **all** the recipe's appliances are owned (`appliances.every(...)`)
- `time_min` fits the weekday or weekend limit
- no allergen listed by the user, no disliked ingredient

### Phase 2 — Scoring (`scoring.ts`)
Each surviving recipe gets a score from: cost vs the slot target, goal fit
(protein-per-rupee for high_protein, kcal for weight_loss, fibre for diabetic),
cuisine match, historical rating, ingredient overlap with dishes already picked
(buying one packet of paneer for two dishes beats two half-used ones), and
`pantryCoverage` — the fraction of the dish's *grams* already in your kitchen.

### Phase 3 — Greedy build (`planner.ts` → `buildGreedy`)
Day by day, slot by slot: pick the highest scorer that hasn't hit the variety
cap, with penalties for repeating yesterday's dish or using it twice in a day.
The cap is **per slot**, and it adapts: if a kitchen's own pool can't fill the
fortnight (a stove-only Jain week has ~7 breakfasts for 14 days), the cap rises
to what the pool allows and the plan discloses it in `validation.notes` rather
than failing or quietly repeating one dish 14 times.

### Phase 4 — Repair, then upgrade
- **Repair**: while the total is over budget, swap the most expensive meals for
  cheaper legal alternatives. Two-meal swaps are attempted before one-meal swaps,
  so a fix doesn't destroy variety.
- **Upgrade**: if the plan is well under budget (< 90% used), swap the cheapest
  meals upward into better food. A ₹1,000 budget that only spends ₹400 is a worse
  plan, not a thriftier one.

### Phase 5 — Grocery list, budget report, validation
- `buildGroceryList` sums grams per ingredient across all meals, subtracts pantry
  stock, then rounds **up** to real pack sizes with a greedy largest-pack-first
  fill. That's why the shopping bill (₹1,948) exceeds food eaten (₹605): the
  first week buys whole 1 kg packets and most of it stays in the kitchen.
- `buildBudgetFeedback` produces `total_eaten_cost_inr`, `shopping_bill_inr`,
  `leftover_staples_inr`, `gap_inr`, and — when you're short — the *smallest* way
  out ("add ₹79", "drop the snack", "swap two dinners").
- `validatePlan` re-checks every meal independently of how it was chosen:
  diet, appliances, slot coverage, repeats, plus non-blocking notes. This is the
  safety net the AI also has to pass through.

Everything is deterministic: same input, same plan, same rupees.

---

## 6. How a request travels (end to end)

**Building a plan**

1. `PlannerForm` collects budget, days, slots, people, appliances, diet, goal and
   shows a live ₹/person/meal hint as you type (arithmetic only, from `cost.ts`).
2. `api.createPlan()` → `POST /plans` (same-origin via `server.mjs` proxy in the
   browser; `localhost:3001` on a device).
3. Nest: `OptionalAuthGuard` (guest mode is allowed) → `ValidationPipe` validates
   the DTO → `PlansService.create()`.
4. `buildPlan()` runs the five phases above.
5. `assertPlanSane()` — an emergency brake that logs loudly if the engine ever
   returns an empty plan, a diet violation, or missing budget feedback.
6. `repo.save()` writes `plans.snapshot` (authoritative) plus `plan_meals` and
   `grocery_items` (queryable projections, best-effort).
7. The app renders the plan screen: verdict, three money boxes, prep tips, meals.

**Swapping one meal**

`POST /plans/:id/swap {day, slot, recipe_id}` → ownership check → the recipe must
exist and that day/slot must exist → `swapMeal()` recomputes that meal's cost and
nutrition and re-derives the whole budget/grocery list → re-validate → save.
The screen shows the new total immediately, and whether it still fits.

**Asking in words**

`POST /ai/chat {plan_id, message}` →

1. ownership check, **quota check** (`ai_usage`, default 40/day → 429),
2. log the user message,
3. build the AI context: the plan, the engine shortlists, the safe pool per slot,
   the ingredient list,
4. `provider.propose()` — either the deterministic rules parser (no key) or the
   model in JSON mode (with a key; falls back on error),
5. **`applyProposal()` validates the intent before anything happens**: the recipe
   must be in the engine's filtered pool for that slot, the day must exist, the
   budget must be sane, pantry ids must be real ingredients,
6. a `rebuild` or `swap` is executed **by the engine**, which recalculates every
   number,
7. `composeReply()` runs `sanitiseReply()` — any ₹ figure or calorie claim the
   model wrote is stripped, and the engine's figures are used instead,
8. both messages are logged with `applied` / `rejected` actions.

The replies you actually get look like: *"Chicken is not part of a veg plan, so I
have not added it. Say \"make it non-veg\" if you want the whole week to include
it."* — the model never gets to decide that; the guardrail does.

**Families**

`POST /households` → owner; `POST /households/invites` → email invite;
`GET /households/mine` accepts a pending invite and returns the household;
plans carry `household_id`, and every member can open or swap a shared week but
only the creator can delete it. RLS enforces the read side even if the API is
bypassed.

---

## 7. How it is tested (and what each layer proves)

| Layer | Command | What it proves |
| --- | --- | --- |
| Engine unit | `npm test -w @tiffin-logic/planner-engine` (28) | Cost formula, diet safety per ingredient, budget split, repair/upgrade, swap, shortlists, every diet planning a fortnight, stove-only kitchens, 200+ recipe depth |
| API | `npm test -w @tiffin-logic/api` (90) | Routes, validation, ownership, households, AI guardrails (invented dish, wrong diet, day 99, ₹5 budget, ₹99 in prose), metering, guest claim + theft refusal |
| Database | `npm run db:verify` (22) | Real Postgres: schema, migrations, seed apply; FK integrity; every ingredient has nutrition/price/packs; all recipes approved; **SQL cost matches engine cost**; flag audits for Jain/vegan/veg; per-diet capacity; idempotency; cascade deletes |
| Browser | `npm run app:e2e` (14) | Real Chromium through the whole journey, failing on any console error or 5xx, then cleaning up every plan it made |
| Typecheck | `npm run typecheck` | Engine + API + app compile |

`npm run verify` = typecheck + all tests + all database checks. Currently
**28 + 90 + 22 checks, all green**.

Beyond the suites, two deliberate stress checks were run during development:
a **3,600-plan fuzz** (5 diets × 4 kitchens × 3 durations × 5 budgets × 3 slot
sets × 4 goals) which must produce zero validation errors, and a **table of
per-diet capacity** proving every diet has at least 8 visible dishes in every
slot after all filters.

---

## 8. Running it

```bash
# 1. Install (root uses npm workspaces; the app has its own tree)
npm install
npm --prefix apps/mobile install

# 2. Build engine + API
npm run build

# 3. Data: generate the SQL from the TS tables, verify it on real Postgres
npm run seed:sql --workspace=@tiffin-logic/planner-engine
npm run db:verify

# 4. API on :3001 (needs apps/api/.env with SUPABASE_URL + SERVICE_ROLE_KEY,
#    otherwise it runs in memory and says so in the boot log)
npm run api:start

# 5. App in a browser on :4000 (static build + proxy to the API)
npm --prefix apps/mobile run build:web
npm --prefix apps/mobile run serve

# 6. Prove it
npm run verify
npm run app:e2e
npm run demo        # engine scenarios straight from the terminal
```

Applying to a live Supabase project:

```bash
export PGPASSWORD=$(cat apps/api/.db-password)
psql "host=…pooler.supabase.com user=postgres.<ref> dbname=postgres" \
  -v ON_ERROR_STOP=1 -f database/migrations/2026-12-06-ingredient-flags.sql
psql "host=…pooler.supabase.com user=postgres.<ref> dbname=postgres" \
  -v ON_ERROR_STOP=1 -f database/seed.sql     # idempotent, ~7 min over the pooler
```

---

## 9. Design decisions worth knowing

1. **The engine is a library, not a service.** No I/O, no framework, no database
   client. That's what makes the money maths testable in milliseconds and
   impossible for the API to disagree with.
2. **Numbers have exactly one home.** `plans.snapshot` is the engine's output
   verbatim; the app formats strings, it never adds rupees. The AI's prose is
   sanitised of ₹ figures and calories before it reaches a user.
3. **Diet rules are data, not branches.** Six boolean flags per ingredient mean
   the TypeScript filter and the SQL audit read the same truth — a hand-kept id
   list is how the old Jain check silently missed new root vegetables.
4. **Filters are whitelists.** A recipe is a candidate only if it positively
   passes; a dish is only ever served if it's in the engine's filtered pool.
5. **Honesty over polish.** Over budget is reported with the smallest way out.
   A photo of a fridge returns 503 rather than pretending it read the photo.
   A small pool discloses its repeats. A half-configured database refuses to boot.
6. **Guests are first-class**, and their plans now survive sign-up instead of
   evaporating at the account wall.
7. **Cost model matches reality**: food eaten vs shopping bill vs staples left
   over. Telling someone ₹605 was "spent" when they had to buy ₹1,948 of packets is
   the kind of lie that makes a budgeting app useless.

---

## 10. Where it stands / what's not there

Verified working: 150 ingredients · 222 recipes · live Supabase project ·
118 automated tests + 22 database checks + 14 browser steps.

Known gaps, honestly stated:

- **AI needs a key for the long tail.** Without `AI_API_KEY` you get the
  deterministic parser — same guardrails, less flexible phrasing.
- **Fridge photos aren't read** (no vision model); stock is typed.
- **No email verification or password reset** (no SMTP); users are pre-confirmed.
- **Per-member portions** aren't modelled: a household builds one people-count.
- **Prices are a Dec-2026 snapshot**, not a feed; `price_corrections` exists but
  the admin review queue behind it isn't built.
- **`ratings`, `videos`, `subscriptions`, `pantry` tables exist but are unused** —
  they're the schema for the next slices (feedback loop, batch YouTube fetch,
  billing, per-user stock).
