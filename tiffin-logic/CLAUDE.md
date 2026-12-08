# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Tiffin Logic is a budget-first Indian meal planner: a pure TypeScript **planner engine**, a **NestJS API** over Supabase, and an **Expo app** (iOS/Android/web). The git root is one level up; all project code lives in this `tiffin-logic/` folder. Node `>=20.12` (see `.nvmrc`).

## Commands

Run from this folder. The root uses npm workspaces for `packages/planner-engine` and `apps/api` only; `apps/mobile` has its own `package-lock.json` and is driven via `npm --prefix apps/mobile`.

```bash
npm run setup          # install root + app deps, build engine + API
npm run build          # engine first, then API (the API imports the engine's dist/)
npm test               # engine + API tests (vitest, hermetic)
npm run app:test       # mobile unit tests
npm run typecheck      # engine, API and mobile
npm run db:verify      # schema + seed + RLS checks on real Postgres via PGlite (no Docker)
npm run verify         # everything CI runs except the web build
npm run format         # prettier
npm run demo           # engine demo scenarios
npm run api:dev        # rebuilds engine, then NestJS watch mode on :3001
npm run app:web        # export web build + serve on :4000 with /api proxy to :3001
npm run app:dev        # Expo dev server
npm run app:e2e        # headless Chromium walkthrough (needs the web build + API running)
```

Single test file / test name (vitest), from the relevant package dir:

```bash
cd apps/api && npx vitest run test/ownership.test.ts -t "404"
cd packages/planner-engine && npx vitest run tests/diets.test.ts
cd apps/mobile && npx vitest run tests/plan.test.ts
```

- **After changing engine code, rebuild it** (`npm run build --workspace=@tiffin-logic/planner-engine`) before running API tests or typecheck — the API consumes `dist/`.
- API tests are hermetic by default (in-memory repositories, no AI key). `npm run test:live --workspace=@tiffin-logic/api` (`TEST_LIVE=1`) loads `apps/api/.env` and hits real Supabase. CI sets `TIFFIN_SKIP_DOTENV=1` so `.env` is never read.
- `database/seed.sql` is **generated** — never edit it by hand. Change `packages/planner-engine/src/data/*.ts`, then `npm run seed:sql --workspace=@tiffin-logic/planner-engine`, then `npm run db:verify`.

## Architecture

**Core guardrail: every number a user sees (price, total, protein, calories) is computed by the engine.** Neither the AI layer nor the app invents figures.

### planner-engine (`packages/planner-engine`)

Pure logic, zero I/O. `core/` holds cost, nutrition, filter (diet/appliance/slot/allergen safety), scoring, grocery (pack-size rounding, pantry = ₹0). `planner/` runs validate → greedy build → repair loop → upgrade loop → budget report, plus `swapMeal`, prep tips and `buildShortlists` (candidates the AI may pick from). `data/` contains the seed ingredient/recipe tables (IFCT nutrition, Ranchi prices). Diet safety (Jain/vegan) is driven by per-ingredient boolean flags (`is_allium`, `is_root_vegetable`, `contains_dairy`, …), not hand-kept id lists. Public API is `src/index.ts`.

### API (`apps/api`, NestJS 11, ESM — imports use `.js` suffixes)

- `config/` parses env into typed config and fails fast; it also exposes `SUPABASE_CLIENT`, which is `null` when `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` are unset.
- Each feature module (`modules/<name>/`) has `dto/`, `repositories/` and an `index.ts`. Repositories come in pairs — `InMemory*Repository` and `Supabase*Repository` — chosen by a `useFactory` on `SUPABASE_CLIENT`. Any new persisted feature needs both, behind a repository token.
- Supabase is accessed through `common/supabase/supabase-rest.client.ts` (REST, service-role key), not supabase-js.
- Ownership: a plan someone else owns returns **404, not 403**. Household members share access to household plans; guests' plans are readable by id but never listed; `POST /plans/claim` attaches unowned guest plans on sign-in.
- AI (`modules/ai`): the provider returns an **intent** (swap to a shortlisted recipe / re-plan with clamped inputs), never numbers. `rules.provider.ts` is a deterministic parser used when `AI_API_KEY` is unset and as fallback; `model.provider.ts` calls an OpenAI-compatible model. `sanitise-reply.ts` strips ₹/calorie figures from prose; the API appends engine-computed numbers. Usage is metered per user per day by tier. `providers/assistant.parser.ts` runs first and turns app requests (pantry, shopping list, cooked, favourites, navigation, settings, questions, new plan) into validated actions; server ones are applied in `AiService`, device ones are returned as `client_actions` and run by `screens/AiScreen/useClientActions.ts`.
- Plus (`modules/billing`): `BillingService` is the only place that decides Free vs Plus; locked requests are **402** `{ error: 'PlusRequired', feature }`. Checkout is test-only (`BILLING_TEST_PAYMENTS`). Test accounts: `npm run seed:test-accounts --workspace=@tiffin-logic/api`.
- Auth: Supabase Auth. Password sign-up confirms the email with an emailed code (`AUTH_ALLOW_UNVERIFIED_SIGNUP=false`, the default; `true` pre-confirms via the Admin API). Passwordless sign-in: `POST /auth/otp/send` + `/auth/otp/verify` (Supabase email OTP, delivered by the project's SMTP).

### Mobile (`apps/mobile`, Expo SDK 58, React 19)

Does **not** import the engine; it talks to the API through `src/api/` (client with timeouts + token refresh; types mirror the API). `src/logic/` is pure, React-free and unit-tested (journey, validation, plan views) — it only sums/copies engine figures. Global state lives in `src/providers/` (Auth, AppState, Busy, Feedback, Celebrate, Plus). Voice: `useVoice` uses Web Speech on web and `expo-speech-recognition` on iOS/Android (dev build only, not Expo Go); `useSpeak` uses `expo-speech`. The web build is served by `server.mjs`, which proxies API calls to `:3001`; the API URL is `EXPO_PUBLIC_API_URL` (`src/config/env.ts`).

### Database (`database/`)

`schema.sql` (idempotent, RLS on every table), generated `seed.sql`, dated re-runnable `migrations/`. `tools/db-verify.mts` applies them to PGlite and audits FKs, diet flags, per-diet capacity and RLS.

## Conventions

- **Barrel imports:** every folder exposes its public surface through `index.ts`; import from the folder, never a deep file. Components live at `components/<group>/<Component>/{Component.tsx,index.ts}`; screens at `screens/<Name>Screen/`; screens import the whole kit from `../../components`.
- **No emoji anywhere in the app** (icons are Phosphor). `apps/mobile/tests/no-emoji.test.ts` fails on emoji or arrow glyphs in `.ts/.tsx/.json` files.
- Nutrition is approximate (IFCT 2017) — no medical claims in UI copy.
- Further docs: `SETUP.md` (env files, troubleshooting), `WALKTHROUGH.md` (end-to-end design), `apps/api/README.md` (API contract), `apps/mobile/README.md` (design system), `database/DATA.md` (price sources, diet-flag guarantees).
