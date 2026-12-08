# Run Tiffin Logic on your own machine

Everything here runs on a laptop. There is no Docker and no cloud requirement —
you can start the whole thing **without any account**, and add Supabase later when
you want sign-in and plans that survive a restart.

- [0. What you need](#0-what-you-need)
- [1. Unzip and install](#1-unzip-and-install)
- [2. Environment variables](#2-environment-variables)
- [3. Database (only for the Supabase mode)](#3-database-only-for-the-supabase-mode)
- [4. Start the API](#4-start-the-api)
- [5. Start the app](#5-start-the-app)
- [6. Prove it works](#6-prove-it-works)
- [7. Run it on your phone](#7-run-it-on-your-phone)
- [8. Troubleshooting](#8-troubleshooting)

---

## 0. What you need

| Tool | Version | Why |
| --- | --- | --- |
| **Node.js** | **22 LTS** (≥ 22.13). Node 24 also fine. | Expo 58 refuses to build on Node 20 and warns loudly. `node -v` to check. |
| **npm** | 10+ (ships with Node) | the repo uses npm workspaces |
| **Git** | optional | only if you want to pull updates |
| **Supabase account** | optional | needed for accounts + saved plans; free tier is enough |
| **Chrome / Edge / Chromium** | optional | only for the automated browser test (`npm run app:e2e`) |

The project is three pieces:

```
packages/planner-engine   pure TypeScript maths — prices, portions, grocery rounding
apps/api                  NestJS HTTP API on :3001 (uses the engine)
apps/mobile               Expo app (React Native + web) on :4000
```

`apps/mobile` is **not** an npm workspace — it installs separately on purpose
(React Native's dependency graph breaks when hoisted).

---

## 1. Unzip and install

```bash
cd tiffin-logic
npm run setup
```

That one command runs three things:

```bash
npm install                      # engine + API dependencies (root workspaces)
npm run build                    # compiles the engine, then the API → apps/api/dist
npm --prefix apps/mobile install # Expo app dependencies
```

> **Heads-up about the zip:** if the archive you downloaded includes
> `apps/api/.env` or `apps/api/.db-password`, those are *my* keys — delete them
> and make your own from step 2. `.env` is meant to be local-only.

---

## 2. Environment variables

Exactly **one** env file is required, and it is optional at first.

### `apps/api/.env` — the API

```bash
cp apps/api/.env.example apps/api/.env      # Windows: copy apps\api\.env.example apps\api\.env
```

Open it and pick a mode.

**Mode A — no Supabase (fastest way to see it running).**
Leave `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` empty. The API starts with an
in-memory store: you can build plans, swap meals, open grocery lists, set the
pantry and use "ask for a change" as a guest. Plans disappear when the API
restarts and **sign-in is disabled** (there is nothing to authenticate against).

**Mode B — with Supabase (accounts, saved history, persistent pantry).**
Fill both values from your project: **Supabase dashboard → Project Settings → API**.

```ini
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role secret>
```

| Variable | Required? | Default | What it does |
| --- | --- | --- | --- |
| `PORT` | no | `3001` | API port |
| `SUPABASE_URL` | for Mode B | — | project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | for Mode B | — | **server-only** secret key; never put this in the app |
| `AUTH_ALLOW_UNVERIFIED_SIGNUP` | no | `false` | `false` = new accounts confirm their email with an emailed code (needs custom SMTP and *Confirm email* on in Supabase). `true` = accounts are pre-confirmed through the Admin API, for setups without email delivery |
| `AI_API_KEY` | no | unset | any OpenAI-compatible key. **Unset is a supported mode** — chat edits are answered by the deterministic intent parser with the same guardrails |
| `AI_BASE_URL` | no | `https://api.openai.com/v1` | endpoint for the model |
| `AI_MODEL` | no | `gpt-4o-mini` | model name |
| `AI_DAILY_LIMIT` | no | `40` | metered chat requests per user per day |

Fill **both** Supabase values or **neither**. One without the other is a startup
error on purpose: a half-configured API that silently fell back to memory would
lose people's plans.

### `apps/mobile/.env` — the app (usually not needed)

```bash
cp apps/mobile/.env.example apps/mobile/.env
```

| When you run… | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| `npm run app:web` (build + serve on :4000) | **leave it unset** — `server.mjs` proxies the API same-origin, which is what makes the browser preview work |
| `npm run app:dev` + press `w` (hot-reload web on :8081) | `http://localhost:3001` (CORS is enabled on the API) |
| Expo Go on a phone | `http://<your-computer-LAN-IP>:3001` — on a phone `localhost` means the phone |

---

## 3. Database (only for the Supabase mode)

Skip this entirely if you chose Mode A. The schema is plain Postgres, so you can
use Supabase's SQL editor or `psql`.

### Option 1 — SQL editor (no tools to install)

In the dashboard: **SQL Editor → New query**, paste and run, **in this order**:

1. `database/schema.sql` — 19 tables, indexes and RLS policies (idempotent: safe to re-run)
2. `database/seed.sql` — 150 ingredients with IFCT nutrition + Ranchi prices, 222 recipes, 1,452 recipe-ingredient rows (also idempotent)
3. `database/migrations/2026-12-06-households.sql`
4. `database/migrations/2026-12-06-ingredient-flags.sql`
5. `database/migrations/2026-12-07-household-rls-recursion.sql` — fixes the
   household policies, which made Postgres refuse every signed-in read of
   `household_members`, `plans` and `household_invites` with "infinite
   recursion detected in policy". (The API uses the service role, which skips
   RLS, so it did not notice; any client reading with a user token did.)
   A fresh `schema.sql` already includes this fix.
6. `database/migrations/2026-12-08-profile-details.sql` — account setup
   (name, phone, diets, allergies, budget, `onboarded_at`, …) on `profiles`.
   Without it `PUT /profile` fails. A fresh `schema.sql` already has these columns.

> A brand-new Supabase project already has an `auth` schema, which is what
> `schema.sql` expects. If you run it against plain Postgres instead, stub
> `auth.uid()` first — `tools/db-verify.mts` shows exactly how.

### Option 2 — psql over the session pooler

The direct host (`db.<ref>.supabase.co`) is **IPv6-only** and will hang on most
home connections. Use the pooler shown in **Project Settings → Database**:

```bash
psql "postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres" \
  -f database/schema.sql -f database/seed.sql \
  -f database/migrations/2026-12-06-households.sql \
  -f database/migrations/2026-12-06-ingredient-flags.sql \
  -f database/migrations/2026-12-07-household-rls-recursion.sql \
  -f database/migrations/2026-12-08-profile-details.sql
```

Check it worked: `select count(*) from recipes;` → **222**, `select count(*) from ingredients;` → **150**.

### Email codes: sign-in and sign-up confirmation

- **Email code tab:** people enter their email, get a code, and the code signs them in (a new email gets an account).
- **Password sign-up:** the new account must confirm its email with a code before it can sign in (`AUTH_ALLOW_UNVERIFIED_SIGNUP=false`).

The API calls Supabase's `/auth/v1/otp`, `/auth/v1/signup`, `/auth/v1/resend` and `/auth/v1/verify` (`type: "email"`). Supabase creates, stores, expires **and emails** the codes. There is no mail key in this repo. Supabase setup:

1. **Authentication → Emails → SMTP Settings:** custom SMTP is required, because Supabase locks the templates and only emails its own team without it. Without a domain, use a Gmail account: host `smtp.gmail.com`, port `465`, username = the Gmail address, password = a Google **App Password** (needs 2-Step Verification). Gmail caps sending at roughly 500 a day.
2. **Authentication → Emails → Templates:** put `{{ .Token }}` in **both** *Magic link or OTP* (sign-in) and *Confirm signup* (new accounts). Without it people get a link instead of a code.
3. **Authentication → Providers → Email:** turn **Confirm email** on, and keep **Email OTP length** equal to `LIMITS.otpLength` in `apps/mobile/src/logic/validation.ts` (currently **8**; the app auto-submits at that length).
4. **Authentication → Rate Limits:** raise *emails sent per hour*.

**Later, with a domain:** switch SMTP to [Resend](https://resend.com) (verify the domain's DNS records, create an API key; host `smtp.resend.com`, port `465`, username `resend`, password = the API key). No code change.

The API allows 5 code requests per IP every 10 minutes, and Supabase also waits about 60 s before it will send another code to the same address.

---

## 4. Start the API

```bash
npm run api:start     # builds the engine + API, then runs it (use this the first time)
# or, for watch mode while you edit code:
npm run api:dev
```

```
[AppModule] Persistence: Supabase Postgres (plans survive restarts)   ← Mode B
[AppModule] Persistence: in-memory (plans are lost on restart)        ← Mode A
[AppModule] Auth: Supabase · signup pre-confirmed                     ← Mode B
[AppModule] Auth: disabled (guest mode only)                          ← Mode A
Tiffin Logic API listening on http://0.0.0.0:3001
```

Smoke-test it:

```bash
curl -s localhost:3001/health
# Windows PowerShell: Invoke-RestMethod http://localhost:3001/health
```

```json
{ "status": "ok", "persistence": "supabase" }
```

---

## 5. Start the app

```bash
npm run app:web
```

That builds the web bundle and serves it on **http://localhost:4000** together
with a proxy to the API (that is why the browser needs no env var). Open it and
you should land on **"Good food. Within budget."**

Other ways to run the same app:

```bash
npm run app:dev                 # Expo dev server, hot reload; press w / i / a
npm --prefix apps/mobile start  # same thing, from inside the app folder
```

---

## 6. Prove it works

From the repo root:

```bash
npm run typecheck    # TypeScript across engine, API and app
npm test             # 28 engine tests + 97 API tests
npm run db:verify    # schema + seed against a real Postgres engine (no Docker, no cloud)
                     # skip if you skipped step 3 — it is self-contained anyway
npm run app:e2e      # 14-step browser walkthrough of all eight screens
```

`npm run app:e2e` needs the API **and** `npm run app:web` running, plus a
Chromium. `playwright-core` ships no browser, so either

```bash
npx playwright install chromium
CHROME_PATH=/path/to/chrome npm run app:e2e         # macOS/Linux
set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe && npm run app:e2e   # Windows
```

It deletes every plan it creates, removes its guest plans, empties the test pantry
and dissolves its test household, so it is safe to run against your own Supabase
project. It does leave two test accounts behind (`e2e.tiffin@…` and
`e2e.other@…`) — delete them under **Authentication → Users** if you want a
pristine project.

---

## 7. Run it on your phone

```bash
# 1. find your computer's LAN IP
#    macOS/Linux: ipconfig getifaddr en0   |   ip addr show
#    Windows:     ipconfig  → IPv4 Address

# 2. point the app at it
echo 'EXPO_PUBLIC_API_URL=http://192.168.1.5:3001' > apps/mobile/.env

# 3. start Expo and scan the QR with Expo Go
npm run app:dev
```

The API already listens on `0.0.0.0`, so the phone can reach it. Allow Node
through the OS firewall the first time.

---

## 8. Troubleshooting

| Symptom | Cause → fix |
| --- | --- |
| `Node.js (v20…) is outdated and unsupported` on export | Install Node 22 LTS; Expo 58 requires ≥ 22.13 |
| API exits with *"Supabase is half-configured"* | You filled one of the two Supabase values. Fill both, or blank both |
| App shows *"Could not reach the Tiffin Logic server"* | API isn't running, or the app points at the wrong host. `curl localhost:3001/health` |
| Sign-in says *"Sign-in is not configured on this server"* | You're in Mode A. Add the Supabase vars and restart the API |
| Plan history is empty after restart | Mode A keeps plans in memory; that's expected |
| Sign-up fails with a 4xx about email confirmation | Set `AUTH_ALLOW_UNVERIFIED_SIGNUP=true` (or confirm the email) |
| Browser dev server (`app:dev`, :8081) can't load plans | Set `EXPO_PUBLIC_API_URL=http://localhost:3001` in `apps/mobile/.env` |
| `EADDRINUSE :3001` / `:4000` | Another process owns the port. Stop it, or pass a different `PORT` |
| `psql` hangs connecting to the database | You used the IPv6-only `db.<ref>.supabase.co` host — use the session pooler |
| `npm run app:e2e` → "browser was not found" | Set `CHROME_PATH`, or `npx playwright install chromium` |
| Prices or recipes look empty | `seed.sql` wasn't loaded. `select count(*) from recipes;` should be 222 |

---

## Command cheat-sheet

| Command | What it does |
| --- | --- |
| `npm run setup` | install everything + build engine and API |
| `npm run build` | compile engine → API (`apps/api/dist`) |
| `npm run api:dev` / `npm run api:start` | API on :3001 (watch / production build) |
| `npm run app:web` | build the app and serve it on :4000 with the API proxy |
| `npm run app:dev` | Expo dev server (hot reload, phone via Expo Go) |
| `npm run app:install` | just the app's dependencies |
| `npm run demo` | four planning scenarios printed in the terminal, no server needed |
| `npm test` | engine + API test suites |
| `npm run db:verify` | schema/seed/constraint checks on a real Postgres (PGlite) |
| `npm run typecheck` | TypeScript across all three packages |
| `npm run verify` | typecheck + tests + database checks |
| `npm run app:e2e` | 14-step browser walkthrough (needs :4000 + :3001 + Chromium) |

Full product/architecture context: [`WALKTHROUGH.md`](WALKTHROUGH.md). App
design system and screens: [`apps/mobile/README.md`](apps/mobile/README.md). API
routes: [`apps/api/README.md`](apps/api/README.md).
