# Tiffin Logic API (NestJS)

Thin, honest HTTP layer over `@tiffin-logic/planner-engine`. The API never
calculates prices or nutrition itself — it calls the engine, so the app and the
server always agree on every rupee and gram.

```bash
npm run api:dev      # from repo root — builds engine, then nest start --watch
npm run api:start    # production build + run on :3001
npm test             # engine + API tests — hermetic, never touch .env or the network
npm run test:live --workspace=@tiffin-logic/api   # also runs the live Supabase test (reads .env)
```

Open `http://localhost:3001/health` — if it answers `{"status":"ok"}`, you're up.

## Project layout

```
src/
  main.ts               bootstrap: .env, helmet, CORS, body limit, shutdown hooks
  app.module.ts         wires config, rate limiting, error filter, request ids, feature modules
  app.setup.ts          configureApp(): the ValidationPipe (shared by main and e2e tests)
  config/               loadConfig() + ConfigModule (APP_CONFIG, SUPABASE_CLIENT tokens)
  common/
    supabase/           SupabaseRestClient — the one PostgREST/Auth client (timeouts, typed errors)
    filters/            AllExceptionsFilter — one JSON error shape, no 5xx detail leaks
    middleware/         RequestIdMiddleware — X-Request-Id + access log
  modules/
    <feature>/          auth, health, recipes, ingredients, households, plans, pantry, ai
      <feature>.module.ts / .controller.ts / .service.ts
      dto/              request validation (class-validator), with an index.ts barrel
      repositories/     <feature>.repository.ts interface + in-memory + supabase adapters
      index.ts          the module's public surface — import from here, not from deep paths
test/                   vitest + supertest (in-memory e2e and unit)
```

Every folder exports through an `index.ts`; cross-module imports go through it.

## Endpoints

### `POST /plans`
Builds a full plan from the planner form (spec's 10 questions; first 7 required).

```jsonc
// request
{
  "budget_inr": 1000,
  "duration_days": 7,
  "slots": ["breakfast", "dinner"],
  "adults": 1,
  "children": 0,
  "appliances": ["stove"],
  "diet": "veg",
  "goal": "balanced",              // optional: high_protein | weight_loss | muscle_gain | diabetic_friendly
  "pantry": { "atta": 2000 },      // optional: grams already at home → ₹0 cost
  "cuisines": ["north_indian"],    // optional preference
  "dislikes": ["karela"],          // optional
  "allergies": ["peanut"],         // optional hard filter
  "max_time_weekday_min": 25,      // optional
  "city": "Ranchi"                 // optional
}
```

```jsonc
// response (201) — PlanResult from the engine
{
  "id": "be2cab33-…",
  "created_at": "2026-12-05T22:12:50.868Z",
  "input": { /* defaults filled in */ },
  "meals": [{ "day": 1, "slot": "breakfast", "recipe_id": "soya_bhurji",
              "recipe_name": "Soya chunk bhurji", "servings": 1,
              "cost_inr": 13, "nutrition": { "kcal": 240, "protein_g": 27.4, … },
              "time_min": 20, "is_weekend": false }],
  "grocery_list": [{ "name": "Paneer", "shop_section": "Dairy & Eggs",
                     "qty_needed_g": 400, "qty_from_pantry_g": 0,
                     "qty_to_buy_g": 400, "packs": 2, "pack_size_g": 200,
                     "cost_inr": 152 }],
  "budget": {
    "fits_budget": true, "total_eaten_cost_inr": 318, "shopping_bill_inr": 891,
    "leftover_staples_inr": 573, "cost_per_day_inr": 45, "cost_per_meal_inr": 23,
    "money_left_inr": 682, "gap_inr": 0, "is_tight": false,
    "warnings": [], "suggestions": ["₹682 left over — you can upgrade a meal or two."]
  },
  "slot_targets_inr": { "breakfast": 57.14, "dinner": 85.71 },
  "daily_nutrition": [ /* per-day totals per person */ ],
  "prep_tips": [ /* from recipes' prep_ahead */ ],
  "shortlist_counts": { "breakfast": 9, "dinner": 9 },   // meals AI may pick from per slot
  "validation": { "all_meals_within_diet": true, "all_meals_cookable": true,
                  "all_slots_covered": true, "repeats_ok": true,
                  "errors": [],
                  // non-blocking disclosures, e.g. "Only 6 breakfast dishes fit
                  // this kitchen, so over 14 days some repeat up to 3 times."
                  "notes": [] }
}
```

### Auth

| Route | Auth | Behaviour |
| --- | --- | --- |
| `POST /auth/signup` | — | Creates a Supabase user, returns a session (see the SMTP note below) |
| `POST /auth/signin` | — | Email + password → access/refresh token |
| `POST /auth/refresh` | — | Exchange a refresh token |
| `GET /auth/me` | required | The current user |

Tokens are verified by asking Supabase (`/auth/v1/user`) rather than checking a
signature locally, so this service never holds the project's JWT secret. Results
are cached for 60 s per token to keep latency flat.

Two guards: `RequireAuthGuard` (401 without a token) and `OptionalAuthGuard`
(attaches the user when present, lets guests through).

**MVP compromise:** `POST /auth/signup` creates users *pre-confirmed* through the
Admin API, because Supabase's built-in mailer can't reach real inboxes. Set
`AUTH_ALLOW_UNVERIFIED_SIGNUP=false` once SMTP exists; `signUp()` then needs to
switch to the public `/auth/v1/signup` endpoint (one method, documented in
`supabase-auth.service.ts`).

### Profile — account setup (auth required)

Account creation ends with a short setup in the app (name, phone, city,
language, household, diets, allergies and dislikes, kitchen, cuisines, spice,
skill, goal, usual meals and weekly budget). The answers live in `profiles`
(one row per account) and prefill every new plan.

| Route | Auth | What it does |
| --- | --- | --- |
| `GET /profile` | required | The saved profile plus `email` and `onboarded`. An account that never finished setup gets defaults with `onboarded: false` (the app shows setup) |
| `PUT /profile` | required | Save the whole profile. The first save sets `onboarded_at`; later saves keep it. `400` on an unknown enum value or an `allergies`/`dislikes` entry that is not an ingredient id (the planner filters by id, so free text would filter nothing) |

### Households

One family, one plan. Invites are addressed to an **email**, not a user id, so
you can invite someone who hasn't signed up: the invite is consumed the first
time that email calls `GET /households/mine` or `POST /households`.

| Route | Auth | Behaviour |
| --- | --- | --- |
| `GET /households/mine` | required | Your household (member list, pending invites) or `null`; accepts pending invites as a side effect |
| `POST /households` | required | Create — idempotent, returns the existing one if you already have it |
| `POST /households/invites` | owner | `{ email }` → pending invite; `409` if already invited, `400` bad email/self, `400` over 8 people |
| `DELETE /households/invites/:id` | owner or invitee | Owner withdraws, or the invited person declines |
| `DELETE /households/members/:userId` | owner | Remove a member (owner can't remove themselves) |
| `DELETE /households/mine` | required | Member leaves; owner dissolves the household for everyone |

Rules: **one household per person** (unique index on `household_members.user_id`),
max 8 people counting pending invites, owner-only invite/remove. A second invite to the same person is
withdrawn automatically once they join somewhere, so no one accumulates dead
invitations.

### Pantry — what's already at home (auth required)

Pantry rows are `(user, ingredient, grams)`. They exist so the planner can cook
what you own before it puts anything on the shopping list: `POST /plans` already
accepted a `pantry` map, and now there's somewhere to keep it.

| Route | Auth | What it does |
| --- | --- | --- |
| `GET /pantry` | required | Your shelf: `ingredient_id`, `name`, `shop_section`, `qty_g` |
| `PUT /pantry` | required | Replace the whole pantry — the app sends exactly what the screen shows (`400` on an unknown ingredient, zero grams are dropped) |
| `POST /pantry/parse` | required | `{ text: "1 kg rice, paneer" }` → matched ingredients + `unmatched` words, using the same matcher the assistant uses (no model call) |
| `DELETE /pantry/:ingredientId` | required | Remove one item; `400` if it wasn't there |

Why replace instead of PATCH: the app always holds the full list it renders, so a
single idempotent write keeps the two sides in sync and makes retries harmless.

### AI (phase 2)

| Route | Auth | Behaviour |
| --- | --- | --- |
| `POST /ai/chat` | required | `{ plan_id?, message, context?: { today_day?, prices? } }` → `{ reply, plan, applied[], rejected[], client_actions[], pantry?, plus_required? }` |
| `POST /ai/fridge` | required, **Plus** | `{ plan_id, text }` → pantry re-plan; `{ image_base64 }` → **503** (no vision model) |
| `GET /ai/usage` | required | `{ used_today, limit, provider }` — `limit` follows the tier |
| `GET /ai/plans/:planId/messages` | required | Transcript from `chat_messages` (owner or household member) |

The contract is an **intent**, not prose: `swap_meal` (day, slot, recipe_id),
`rebuild` (partial `PlannerInput`), or `none`. `AiService` re-validates every
intent against `buildShortlists()` and clamps every input, then the engine
recomputes the plan; only then does the API write the reply, quoting figures it
got from the engine. Model prose containing `₹` or calories is stripped first.

Providers (`AI_PROVIDER` is chosen by env, not by request):

| Config | Provider | Notes |
| --- | --- | --- |
| no `AI_API_KEY` | `rules` | Deterministic parser — budget/"sasta", Jain/no-onion, appliances, people, days, goals, quick meals, dish names, pantry text, Hindi ingredient names |
| `AI_API_KEY` [+ `AI_BASE_URL`, `AI_MODEL`] | `model:<model>` | OpenAI-compatible JSON mode; falls back to `rules` on error or malformed JSON |

`AI_DAILY_LIMIT` (default 40) caps chat + fridge calls per user per day, counted
from `ai_usage`; over the cap is `429`. Tests cover the interesting attacks: an
invented dish, a real dish that breaks the diet, day 99, a ₹5 budget, an
invented ingredient id, and a model that tries to quote ₹99 — each is refused or
rewritten before it reaches a plan.

**The assistant: the whole app by chat.** `/ai/chat` is not only plan edits.
`providers/assistant.parser.ts` (deterministic, runs before any provider) splits
a message into clauses ("add rice to my pantry, then make it cheaper") and
claims the ones that are app actions; the rest go to the plan provider as before.

| Said | Action | Applied |
| --- | --- | --- |
| "add 2 kg rice and 500 g paneer to my pantry", "ran out of atta", "clear my pantry" | `pantry_add` / `pantry_remove` / `pantry_clear` | server (`pantry` table) |
| "make me a veg plan for ₹1200" (also with no `plan_id`) | `create_plan` | server — saved pantry and `context.prices` folded in |
| "what's for dinner today?", "how much is this plan?", "what's in my pantry?", "what can you do?" | `answer` | server — reply quotes engine figures only |
| "add 2 kg sugar and dish soap to my shopping list" | `grocery_add` | device — items priced by `quoteIngredient`; unknown items stay unpriced |
| "I bought onions", "untick everything", "remove sugar from the list" | `grocery_mark` / `grocery_remove` | device |
| "I cooked today's dinner" | `mark_cooked` | device (`context.today_day` resolves "today") |
| "save poha to favourites", "how do I make poha", "open my shopping list" | `favourite` / `navigate` | device |
| "turn off reminders", "switch to Hindi", "send the list on WhatsApp" | `settings` / `share_grocery` | device |

Every id is checked against the engine tables before it is returned, and
device actions come back in `client_actions` for the app to carry out.

### Plus (`modules/billing`)

| Route | Auth | Behaviour |
| --- | --- | --- |
| `GET /billing/plans` | — | prices + Plus feature list |
| `GET /billing/me` | required | `{ tier, features, limits: { ai_daily, saved_plans, max_days }, renews_at, store, test_payments }` |
| `POST /billing/checkout` | required | `{ period: 'monthly' \| 'yearly' }` → Plus. **Test payments only** (no money taken); **503** when `BILLING_TEST_PAYMENTS` is off |
| `POST /billing/cancel` | required | back to free |

| Feature id | Free | Plus | Enforced in |
| --- | --- | --- | --- |
| `ai_more` | 10 AI requests/day | 100 | `AiService` quota |
| `fridge_replan` | "I have X at home" saves to the pantry only | re-plans the week around it | `AiService`, `POST /ai/fridge` |
| `long_plans` | up to 7 days | 14 / 30 days | `PlansService.create` / `reapply` (guests too) |
| `unlimited_history` | 3 saved plans | unlimited | `PlansService.create` |
| `household` | can join when invited | can create and invite | `HouseholdsService` |
| `voice_replies` | — | spoken replies | app only |

A locked request is **402** `{ error: "PlusRequired", feature, message }`.
Entitlements fail closed: if the subscription row cannot be read, the account
is treated as free. A Plus row past `renews_at` counts as free.

`POST /grocery/quote` (public) `{ text, prices? }` → `{ items, unmatched }`:
shopping-list extras priced by the engine's pack-size rule.

**Shortlist vs pool.** A *model* may only choose dish ids from the engine
shortlist (`buildShortlists`, ~40 per slot) — anything else is refused. But when
the user names a dish themselves ("put poha on day 2"), it is honoured from the
engine's *filtered pool* for that slot — every dish that passes diet, appliance,
time and allergen filters, even if it ranks 13th and never made the shortlist.
That is still a whitelist, just the correct one: the engine's, not a ranking.

**Refusals are spoken.** Ask for chicken in a veg plan and the reply says
`Chicken is not part of a veg plan, so I have not added it. Say "make it non-veg"
if you want the whole week to include it.` — nothing changes, `rejected` records
why, and the diet is never quietly widened by matching the word "chicken" in a
sentence. Same for an appliance the kitchen doesn't have.

### `POST /plans/claim` — keep a guest week (auth required)

```json
{ "plan_ids": ["8f1c…"] }
→ { "claimed": ["8f1c…"], "already_yours": [], "skipped": [] }
```

Guest mode is a spec requirement, so people build a plan before they have an
account. The app keeps the ids locally and hands them over here after sign-in.

- Only **unowned** plans are attached — the SQL PATCH carries `user_id=is.null`,
  so a plan that already has an owner matches nothing.
- A plan owned by a different account comes back in `skipped`
  (`belongs to another account`) and is untouched. Claiming can never move a
  plan between accounts.
- Max 20 ids per call, deduped; unknown ids are reported, not silently ignored.
- The claimed plan is the engine's stored output — nothing is rebuilt, so the
  rupee figures are identical before and after.

### `GET /plans` — history (auth required)
Returns the caller's plans **plus any plan shared with their household**. Guests
get `401`.

### `GET /plans/:id` / `DELETE /plans/:id` / `POST /plans/:id/swap`
Ownership rules: guest plans are reachable by id (shareable links work in guest
mode), owned plans by their owner, shared plans by any member of the plan's
household. Everyone else receives **404**, not 403 — existence isn't confirmed.
`404` also means "no such plan". For a shared plan, members can read and swap;
only the creator can delete it (`403` for anyone else).

### `POST /plans` with `household_id`
Shares the new plan with a household. `403` if you aren't a member, `403` for
guests (sharing needs an account), `404` if the household doesn't exist. The
field is stored as `plans.household_id` (`on delete set null`, so a dissolved
household leaves the plan with its creator).

### `POST /plans/:id/swap`
Replace one meal; the engine recalculates cost, nutrition and budget in place.

```jsonc
{ "day": 1, "slot": "breakfast", "recipe_id": "upma" }
```

Returns the updated plan (including `budget.fits_budget`), so the app can warn
"this swap takes you ₹40 over — accept?" Exactly what the spec asks for.

### `GET /recipes?diet=veg&slot=breakfast&appliance=stove`
Approved recipes only — used to populate swap pickers and browse lists.

### `GET /recipes/:id`
Recipe page data: ingredients with shops/prices, `cost_per_person_inr`,
`nutrition_per_serving`. The app scales servings itself from these numbers.

### `GET /ingredients`, `GET /ingredients/:id`
The Ranchi price + IFCT table. Show a "prices as of" date in the UI and let
users submit corrections (spec: price corrections go to `price_corrections`
and reach the table only after admin review).

## Errors
Every error has one shape, and carries the request id that is also sent back
in the `X-Request-Id` header (send your own to trace a call end to end):

```json
{ "statusCode": 404, "error": "Not Found", "message": "Plan not found: …",
  "path": "/plans/…", "timestamp": "…", "requestId": "…" }
```

5xx responses say only "Something went wrong on our side"; the details and the
stack go to the server log under the same request id. Upstream (Supabase)
failures surface as **503**, never as Supabase's own error text.

Validation failures return **400** with Nest's field-level message array.
Every numeric and list field is bounded (budget, days, people, pantry size…).
Input is `whitelist`-ed — unknown fields are rejected rather than ignored, so
client/app drift shows up immediately instead of silently.

## Environment

`apps/api/.env` is loaded automatically at boot (Node's built-in
`process.loadEnvFile`, no dotenv dependency); real env vars win over the file.
Copy `.env.example` when setting up a new machine.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | 3001 | listen port |
| `NODE_ENV` | development | `production` trusts one proxy hop |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | — | both or neither; https required off localhost |
| `AUTH_ALLOW_UNVERIFIED_SIGNUP` | true | see the SMTP note |
| `CORS_ORIGINS` | any | comma-separated allow-list for browsers |
| `BODY_LIMIT` | 2mb | JSON body cap |
| `RATE_LIMIT_TTL_MS` / `RATE_LIMIT_MAX` | 60000 / 120 | global per-IP limit |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_DAILY_LIMIT` | — | optional model-backed chat |
| `FREE_AI_DAILY_LIMIT` / `PLUS_AI_DAILY_LIMIT` | 10 / 100 | assistant requests per day by tier |
| `FREE_SAVED_PLANS` / `FREE_MAX_DAYS` | 3 / 7 | free-tier limits |
| `BILLING_TEST_PAYMENTS` | on outside production | checkout grants Plus without payment; off (and refused) in production unless `true` |

Bad values (a non-numeric port, a zero limit, plain-http Supabase) stop the
boot with a `ConfigError` naming the variable.

## Production hardening
- **helmet** security headers; `x-powered-by` off.
- **Rate limits** (`@nestjs/throttler`): global, plus 10/min on auth, 30/min on
  plan creation, 20/min on AI. `/health` is exempt.
- **Timeouts**: every Supabase call aborts after 10 s → 503.
- **Graceful shutdown**: SIGTERM closes the server cleanly.
- **Token cache** for auth is bounded (1000 entries) and purges expired tokens.

## Persistence

Two interchangeable repositories behind one `PlansRepository` interface
(`src/modules/plans/repositories/`):

| Backend | When | Behaviour |
| --- | --- | --- |
| `InMemoryPlansRepository` | no Supabase env vars | dev/tests/offline; lost on restart |
| `SupabasePlansRepository` | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` set | survives restarts |

Boot logs which one is live and `GET /health` reports `persistence`.

The Supabase adapter writes the engine's `PlanResult` verbatim into
`plans.snapshot` (authoritative read path), plus `plan_meals` / `grocery_items`
projection rows for queries. Projection failures (reference data not seeded)
log a warning instead of failing the user's plan.

Half-configured Supabase (one env var, not the other) makes the API refuse to
boot rather than silently fall back to memory and lose plans.

## AI internals worth knowing
- `src/modules/ai/providers/rules.provider.ts` — the no-key provider. Dish names are matched with
  bracketed notes stripped ("Jain poha (no onion/garlic)" must not read as a
  request for onion) and ties resolved deterministically (exact id, then cheapest).
- `src/modules/pantry/pantry-matcher.ts` — "rice" must not silently credit "Flattened rice (poha)".
  Each matched word resolves to one ingredient: exact id, then name that starts
  with it. Wrong stock would understate the shopping bill.
- `plans.service.ts#reapply()` — rebuilds a saved plan **in place**, keeping its
  id, owner and household, so a chat edit revises the week instead of forking it.

## Still not here yet
- **Email verification / password reset**: users are pre-confirmed (see the SMTP
  note) and there is no reset flow.
- **Per-member portions**: a shared plan is built for one people-count; it does
  not yet model "father 1.0, child 0.6, grandmother 0.8" separately per member.
- **YouTube**: videos are batch-fetched into the `videos` table, never fetched
  live per user request (spec: quota + "no invented links").
