# Tiffin Logic

**Budget-first Indian meal planner.** Enter your budget and kitchen, get a week of
meals you can actually afford and cook, with the shopping list done for you.

## Status: MVP — Engine ✅ · API ✅ · Live Supabase ✅ · Expo app ✅ · Accounts ✅ · Households ✅ · AI edits ✅

Three pieces: a **planner engine** (pure TypeScript, all the maths), a **NestJS
API** over a **live Supabase project**, and an **Expo app**. Every number a user
sees — price, total, protein, calories — is produced by the engine, never by AI
text (spec guardrail).

| Spec requirement | Where it lives |
| --- | --- |
| Budget split by slot weights (1.0 / 1.5 / 0.5 / 1.5) | `packages/planner-engine/src/core/cost.ts` → `slotTargetsInr` |
| Cost formula `Σ grams/1000 × price/kg × people × portion` | `cost.ts` → `recipeCostInr` |
| Nutrition from IFCT 2017 per 100 g | `nutrition.ts` → `recipeNutritionPerServing` |
| Filter: diet, appliances (all owned), slot, time, allergens | `filter.ts` |
| Jain / vegan / veg per-ingredient diet safety check | `filter.ts` → `recipeBreaksDiet` |
| Scoring: cost vs target, goal fit, cuisine, rating, overlap | `scoring.ts` |
| Greedy builder + 5-round repair loop + upgrade loop | `planner.ts` |
| Honest over-budget report with smallest fixes | `planner.ts` → `buildBudgetFeedback` |
| Grocery list rounded to pack sizes, pantry = ₹0 | `grocery.ts` |
| Swap a meal with instant recalculation | `planner.ts` → `swapMeal` |
| Prep tips from `prep_ahead` | `planner.ts` → `buildPrepTips` |
| AI shortlist (~40/slot) for phase 2 | `planner.ts` → `buildShortlists` |

### Seed data (Phase 0, complete)

- **150 ingredients** with IFCT-approximate nutrition, **Ranchi retail prices
  (₹/kg, as of 6 Dec 2026)**, pack sizes, Hindi names and shop sections —
  `src/data/ingredients.ts`. Each price carries the shop/mandi/quoted source it
  came from; all-India Price Monitoring Cell figures were used as the baseline
  and adjusted to what Ranchi shops were charging.
- **237 approved recipes** across breakfast / lunch / evening snack / dinner,
  veg / egg / non-veg / Jain / vegan, stove / pressure cooker / microwave /
  airfryer / oven / mixer / toaster / kettle / rice cooker / sandwich maker /
  idli steamer / wet grinder — `src/data/recipes.ts`.
  Slots: 81 breakfast · 99 lunch · 82 evening snack · 107 dinner (a dish can
  serve more than one slot). Diets: 115 veg · 45 vegan · 44 Jain · 15 egg ·
  18 non-veg.
- Priced from one table, so **every rupee the app shows is engine-computed**
  (`price_per_kg × grams / 1000`, rounded to pack sizes for the shopping bill).

Data quality is enforced, not asserted:

| Guarantee | How it is checked |
| --- | --- |
| No recipe references a missing ingredient | `npm run db:verify` (FK, PGlite) + build-time audit |
| Every ingredient has nutrition, a Ranchi price and pack sizes | `db:verify` |
| Jain = no onion, garlic or root vegetable | boolean flags (`is_root_vegetable`, `is_allium`) audited in SQL, not a hand-kept id list |
| Vegan = no dairy, egg, meat or honey | `contains_dairy / contains_egg / contains_meat / contains_honey` flags audited in SQL |
| Every diet can actually fill a fortnight | capacity check in `db:verify` (Jain 10–24 per slot, vegan 12–18, veg 59–83) |
| A plan is never produced with an invalid meal | 3,600-plan fuzz across diets × kitchens × budgets × durations → 0 errors |

`database/seed.sql` is generated, never hand-edited: `npm run seed:sql`
reads the TS tables and rewrites it (150 ingredients · 222 recipes ·
1,452 recipe-ingredient rows). Where each price came from, and what the diet
flags guarantee, is written down in [`database/DATA.md`](database/DATA.md).

**How it is built, end to end** — stack, build order, the five planning phases,
how a request travels, and the testing layers: [`WALKTHROUGH.md`](WALKTHROUGH.md).

## The app

![Weekly plan](apps/mobile/docs/walkthrough/08-week.png)

The app is one guided journey, **Plan, Shop, Cook**, fed by the live API:

1. Welcome.
2. A 5-step planner.
3. A "cooking up your plan" loader.
4. Your week, then each day's meals.
5. Recipe, then step-by-step Cook mode.

Shop, Chat, Pantry and Me are tabs one tap away. Every screen checks input
before sending it, shows a loader with words while it waits, and confirms what
happened with a toast. Failures are explained in plain language. There is no
emoji anywhere; icons are Phosphor.

The full screen-by-screen walkthrough, with screenshots, is
[`apps/mobile/docs/APP_WALKTHROUGH.md`](apps/mobile/docs/APP_WALKTHROUGH.md).

```bash
npm run app:install          # one-time
npm run app:web              # build + serve on http://localhost:4000
npm run app:e2e              # headless browser run of the whole journey (12 steps)
npm run app:dev              # Expo dev server for iOS/Android
```

![Grocery list](apps/mobile/docs/walkthrough/13-grocery.png)

![All eight screens](docs/ui-screens.png)

The design system, the font/image pipeline and the per-screen notes live in
[`apps/mobile/README.md`](apps/mobile/README.md). Photography is licensed web
imagery, credited in
[`apps/mobile/assets/food/CREDITS.md`](apps/mobile/assets/food/CREDITS.md).

Screenshots of the journey:
[`apps/mobile/docs/walkthrough/`](apps/mobile/docs/walkthrough/). Unit tests run
with `npm test` inside `apps/mobile` (106 tests).

## Accounts

Signup, sign-in and session restore run against **Supabase Auth**. Plans built
while signed in are saved to the account and shown in **My plans**; guests can
still build and share a plan without an account (guest plans are readable by id,
never listed).

Ownership is enforced server-side: another signed-in user gets **404**, not 403 —
we don't confirm that an id exists.

```
POST /auth/signup   POST /auth/signin   POST /auth/refresh   GET /auth/me
GET  /plans         (requires auth — your history)
POST /plans         (optional auth — guest plan, or saved to you)
```

## Households (one plan for the family)

One account creates a household and invites family **by email** — the invite is
accepted the first time that email signs in, so you can add someone before they
have ever installed the app. `POST /plans { household_id }` shares a week: it then
appears in every member's **My plans**, flagged `FAMILY PLAN`, and any member can
swap a meal (the engine re-costs it for everyone). Guests and non-members can't
write into a household, and a member who leaves loses access immediately. Any member can swap a meal; only the
creator can delete the shared plan.

```
GET    /households/mine              (also accepts pending invites, null if none)
POST   /households                   (create — idempotent, returns yours if any)
POST   /households/invites {email}   (owner only, max 8 people per household)
DELETE /households/invites/:id       (withdraw an invite)
DELETE /households/members/:userId   (owner only)
DELETE /households/mine              (member leaves / owner dissolves)
```

Household plans are scoped exactly like personal ones: a stranger gets **404**,
the owner keeps the plan if the household dissolves (`plans.household_id` is
`on delete set null`), and only the owner can invite or remove people.

**One deliberate MVP compromise:** users are created pre-confirmed through the
Supabase Admin API, because Supabase's built-in mailer only reaches project team
members and is rate-limited to a couple of emails an hour. Flip
`AUTH_ALLOW_UNVERIFIED_SIGNUP=false` once real SMTP (Resend/SES) exists — one
flag, one method.

## AI, without the AI doing the maths

Phase 2's headline feature is a chat box: *"make it cheaper"*, *"no onion this
week"*, *"we only have a stove now"*, *"I have paneer and rice at home"*. Ask in
your own words and the week is re-planned.

The guardrail from the spec is structural, not a promise in a prompt:

| Rule | How it is enforced |
| --- | --- |
| AI never invents prices, nutrition or links | The model returns an **intent** (swap this meal to one of these shortlisted dishes / re-plan with these inputs). It never returns a number. Every rupee, gram and calorie in the reply is computed by the engine *after* the change and appended by the API. Prose containing `₹` or a calorie figure is stripped (`sanitiseReply`). |
| AI only picks from engine shortlists | `buildShortlists()` output is handed to the provider, and the returned `recipe_id` is re-validated against that same shortlist. Off-shortlist or diet-unsafe dishes are refused with an explanation. |
| AI cannot break the input contract | A rebuild is clamped: budget ₹50–₹2,00,000, 1–30 days, 1–20 people, known appliances/diets/goals only, invented ingredient ids dropped. |
| Fishing for free AI | Metered per user per day (`AI_DAILY_LIMIT`, default 40), counted in `ai_usage`; the 41st call is a 429 that says so. |
| Ownership | Chat, fridge and transcript all require an account and the same plan access rules as the rest of the API (owners, household members; everyone else 404). |

**No model key? It still works.** `AI_API_KEY` unset selects a deterministic
intent parser that understands the common phrasings (budget, "sasta", Jain/no
onion, appliances, people, days, goals, quick meals, dish names, pantry
sentences, Hindi ingredient names). With `AI_API_KEY` + `AI_BASE_URL` +
`AI_MODEL` set, an OpenAI-compatible model sits on top of the *same validated
intent format* and falls back to the parser on any error or malformed JSON.
Either way the engine is the only thing that produces a number.

**Fridge photo:** the endpoint accepts text today ("paneer, rice, dal" →
pantry, used before you shop again). A photo returns **503** with the honest
reason — reading it needs a vision model this build doesn't have — instead of
guessing at ingredients.

Pantry support is real engine behaviour, not decoration, and it now has a home in
the app: **07 Pantry** writes to `GET/PUT /pantry` (auth required) and the planner
subtracts that stock before the shopping bill is calculated. `scoreRecipes` now
bonus-weights recipes covered by stock you already own (`pantryCoverage`), so
"I have rice and dal" changes *which dishes* come back, and the money already
spent is never charged twice.

## Live backend

| | |
| --- | --- |
| Supabase project | `tiffin-logic` · `bwzdxlerenbyhkkuehqk` · **ap-south-1 (Mumbai)** |
| Dashboard | https://supabase.com/dashboard/project/bwzdxlerenbyhkkuehqk |
| Seeded | 150 ingredients · 150 IFCT nutrition rows · 150 Ranchi prices · 222 recipes · 1,452 recipe-ingredients |
| Security | RLS on all 19 tables (20 policies) — reference data read-only to the public, plans scoped to their owner or household |
| API | `http://localhost:3001` — `GET /health` reports `"persistence":"supabase"` |

Verified end to end: a plan created before an API restart reads back byte-identical
after it, the swap endpoint updates the stored plan, and anon-key write attempts
against prices/recipes are rejected by RLS. The seed in the live project is the
same 150 ingredients / 222 recipes as the repo (`GET /recipes` returns 222,
`GET /ingredients` returns 150).

Credentials live in `apps/api/.env` + `apps/api/.db-password` (both gitignored).

## Run it

**First time on a fresh machine?** Follow [`SETUP.md`](SETUP.md) — prerequisites,
the two env files, database seeding, run commands and a troubleshooting table.
Short version:

```bash
npm run setup     # install root + app dependencies, build engine + API
npm run app:web   # app on http://localhost:4000 (API proxy included)
```

Everything below assumes `npm install` + `npm run build` have been run.

```bash
npm test          # 125 tests — 28 engine + 97 API (1 live-DB test skipped offline)
npm run demo      # 4 scenarios: spec example, hostel student, family, impossible budget
npm run verify    # typecheck + all tests + 22 database checks (real Postgres, no Docker)
npm run db:verify # schema + seed against a real Postgres engine (PGlite)
npm run api:dev   # NestJS API on http://localhost:3001
npm run app:web   # Expo app (web build) on http://localhost:4000
```

### API quick check

```bash
curl -s localhost:3001/health
curl -s -X POST localhost:3001/plans -H 'Content-Type: application/json' -d '{
  "budget_inr": 1000, "duration_days": 7, "slots": ["breakfast","dinner"],
  "adults": 1, "children": 0, "appliances": ["stove"], "diet": "veg"
}' | jq '{meals: (.meals|length), budget}'
```

Live endpoints: `POST /plans`, `GET /plans`, `GET /plans/:id`,
`POST /plans/:id/swap`, `GET /recipes`, `GET /recipes/:id`,
`GET /ingredients`, `GET /health`. Full contract in
[`apps/api/README.md`](apps/api/README.md).

Demo scenario 1 is the spec's worked example: **₹1000, 7 days, breakfast +
dinner, 1 person → slot targets ₹57 / ₹86, live hint ₹71 per meal.** At the
Dec-2026 Ranchi prices the engine builds that week for **₹605 eaten, ₹43 per
meal** (shopping bill ₹1,948 because packs are 500 g–2 kg and the first week
buys whole packets; ₹1,343 of that stays in the kitchen as staples) and
honestly reports the ₹395 left over. For two people the same ₹1,000 buys
₹875 of food at ₹31 per meal. Home cooking is genuinely that cheap, and the
app says so instead of padding the plan.

## Repo layout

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

## Next steps (in spec order)

1. ~~Planner engine~~ ✅
2. ~~API (NestJS)~~ ✅ — plan build + swap + recipe/ingredient data, validated DTOs.
3. ~~Supabase persistence~~ ✅ — live project created (ap-south-1), schema + seed
   applied, API reading/writing it, RLS verified from the outside.
4. ~~App (Expo)~~ ✅ — planner form, plan view, swap, recipe page, grocery list,
   browser-verified end to end.
5. ~~Auth + plan history~~ ✅ — Supabase Auth, owned plans, "My plans", session
   restore across reloads.
6. ~~Households~~ ✅ — invite family by email, share one plan, swap as a member,
   leave/dissolve; enforced server-side and RLS-backed.
7. ~~Phase 2 AI~~ ✅ — chat edits, appliance adaptation and "use what I have"
   land as validated intents; the engine recalculates every number. Fridge
   **photo** reading needs a vision model (text works today).
8. ~~Phase 0 data~~ ✅ — 222 recipes / 150 ingredients with Ranchi retail prices
   collected Dec 2026, diet-flag audits in SQL and a capacity check that proves
   every diet can plan a fortnight.
9. ~~Guest → account~~ ✅ — a week built signed-out is kept: the app remembers the
   plan ids, `POST /plans/claim` attaches the unowned ones on sign-in, and a plan
   that already belongs to someone else is refused, never reassigned.

## Notes & honest limitations

- Nutrition values are **approximate** (IFCT 2017, cooking losses ignored) —
  the UI must label them as such; no medical claims for diabetic mode.
- Prices are a seed table dated **6 Dec 2026** — the UI shows that date, and
  `price_corrections` lets users flag a wrong price for admin review. Vegetable
  prices move weekly (they fell sharply after Cyclone Akvan), so treat the seed
  as a starting point rather than gospel.
- Variety is enforced **per slot**, not across the plan: a dish that suits both
  lunch and dinner may appear twice in each. When a kitchen's own pool is too
  small to honour "no dish more than twice" (e.g. a stove-only Jain week),
  the cap rises to what the pool allows and `validation.notes` says so out loud
  instead of failing silently or refusing to plan.
- `npm` workspaces are used for now; the spec's pnpm + Turborepo setup can
  replace them without changing any engine code.
- Plans persist to Supabase when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
  are set; otherwise they live in process memory and vanish on restart (the API
  says so loudly in its boot log rather than pretending).
- **Email verification is not enforced** in this build (no SMTP configured) and
  there is no password reset flow yet. Both are launch blockers for a public
  release, not for testing.
- **AI needs a key for the long tail**: without `AI_API_KEY` you get the
  deterministic parser — it covers common requests but won't understand unusual
  phrasing. The guardrails are identical either way.
- **Fridge photos aren't read** (no vision model here); stock is typed instead.
- **Households are flat and small**: one household per person, max 8 people,
  owner-only invites, and any member can swap or re-plan a shared week. Per-member
  portions (a child eating 0.6) and per-member "ate this" tracking come later —
  today the plan's people count is whatever the plan was built with.
- Sign-in is email + password. Phone OTP is the right long-term answer for this
  audience but needs an SMS provider.
- Two `@tiffinlogic.test` accounts exist in Supabase from the automated test run;
  they hold no data and can be deleted from the dashboard.
- The app is **online-only**. The engine is pure TypeScript, so running it
  on-device is feasible (and the right answer for patchy connectivity), but it
  isn't done.
