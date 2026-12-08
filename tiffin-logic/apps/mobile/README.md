# Tiffin Logic app (Expo)

The user-facing app: enter a budget, get a week of meals you can afford and cook.
Expo SDK 58 · React Native 0.88 · React 19 · TypeScript.

```bash
npm install
npm run web          # dev server with hot reload (needs the API on :3001)
npm run build:web    # static export → web-build/
npm run serve        # serve web-build + proxy the API on :4000
npm test             # 106 unit tests (validation, errors, navigation, plan maths, loader, no-emoji guard)
npm run e2e          # headless browser run of the whole journey
npm start            # Expo Go / dev client for iOS + Android
```

**Start here:** [`docs/APP_WALKTHROUGH.md`](docs/APP_WALKTHROUGH.md) walks through
the journey screen by screen, with screenshots, loading and error states,
validation rules and the design rules.

## The look

The UI is a modern Indian food journal with a friendly planning companion. It
uses five colours (and tints of them), one icon family (Phosphor) and no emoji.
All tokens live in `src/theme/`.

| Token | Value | Used for |
| --- | --- | --- |
| paper (Porcelain) | `#FDFFFC` | every screen background |
| ink (Ink Black) | `#011627` | headings, body |
| red (Punch Red) | `#E71D36` | primary actions |
| teal (Light Sea Green) | `#2EC4B6`, text `#0F7A70` | "fits budget", progress, selected chips |
| amber (Amber Glow) | `#FF9F1C`, text `#B86A06` | highlights, brush labels, doodle ticks |

Space follows a 4-point scale with 20-point screen margins. Inputs and cards
share a 14-point corner radius. Buttons are 54 or 44 points tall.

Type is three families, all bundled in `assets/fonts/` and loaded through
`expo-font` in `src/app/fonts.ts` (no network at runtime, so nothing comes from a CDN):

- **Fraunces** (SemiBold/Bold) — screen titles and dish names. Instanced from the
  Google variable font at `wght 600/700, opsz 72, SOFT 20, WONK 1`.
- **Mukta** (Regular → Bold) — UI and body copy.
- Money uses **Mukta Bold with tabular figures**, so columns of rupees line up
  without a monospace face. (IBM Plex Mono is still bundled but no longer used
  for prices.)

Hand-drawn details are drawn in code, not shipped as images: `Sparkle` (three
fanned ticks beside a title), `WavyRule` (a hand-inked divider), `Brush` (the
amber strip behind "About ₹48 per meal"), `MiniIcon` (calendar/clock from Views).

Photography lives in `assets/food/` — 22 bundled JPEGs, collected from the web
(Pexels, Flickr and Wikimedia Commons via Openverse) and centre-cropped to 4:3.
Licences are listed in [`assets/food/CREDITS.md`](assets/food/CREDITS.md). Swap
in your own shots by replacing the files; `src/constants/food.ts` maps a recipe to a photo
by keyword, so nothing else needs to change.

## Where the numbers come from

**Nothing in this app calculates money or nutrition.** Every ₹, calorie and gram
is rendered from the API response, which comes from `@tiffin-logic/planner-engine`.
The only arithmetic here is display-level: the width of the budget bar, the
average per-day protein, and the difference between two engine figures when the
chat reports what a change saved.

That rule is why the swap screen asks the server for `cost_per_person_inr` per
dish instead of pricing recipes on the device.

## Screens

The journey, in order. [`docs/APP_WALKTHROUGH.md`](docs/APP_WALKTHROUGH.md) has a
screenshot of each.

| Screen | File | What it does |
| --- | --- | --- |
| Welcome | `src/screens/WelcomeScreen/` | Introduces Plan, Shop and Cook; one button (**Make my plan**, or **Open my week** once a plan exists); reopens your last plan on launch |
| Planner | `src/screens/PlannerScreen/` | A 5-step wizard (budget, who is eating, kitchen, diet and goal, review) with checks on every field and a live "About ₹N per meal" |
| Building | `src/screens/BuildingScreen/` | Loader with 4 named stages and a minimum display time; plain-language failure page with **Try again** |
| Week | `src/screens/PlanScreen/` | Budget figures, a Plan/Shop/Cook journey card with **Next step**, day rows; a day sheet to open, mark cooked or swap each meal |
| Recipe | `src/screens/RecipeScreen/` | Scaled ingredients and steps, **Start cooking**, **Mark cooked** |
| Cook mode | `src/screens/CookScreen/` | One step at a time in large type; finishing marks the meal cooked and returns to the Week |
| Swap | `src/screens/SwapScreen/` | Alternatives sorted by cheapest, most protein or quickest, each showing its price difference |
| Shop | `src/screens/GroceryScreen/` | Aisles with subtotals; ticks saved on the device; basket progress; hide bought; share |
| Chat | `src/screens/AiScreen/` | Change the week in words; shows a typing indicator, a cost-impact card and a retry that keeps your text |
| Pantry | `src/screens/PantryScreen/` | Search and add, add by typing, changes shown immediately and undone if saving fails, "Rebuild my week" prompt |
| Me | `src/screens/ProfileScreen/` | Kitchen, pantry, reminders, plan history (open, repeat, delete with confirmation), settings |
| Sign in | `src/screens/SignInScreen/` | Field checks, password reveal, strength meter, plain-language server errors |
| Household | `src/screens/HouseholdScreen/` | Invite by email, confirmation before removing or leaving |

Navigation is a small reducer in `src/logic/journey.ts`, with no router
dependency. It is a stack with forward, back and fade transitions, tabs that
reset the stack, and protection against double taps. App-wide state (plan,
pantry, ticks, cooked meals, settings) lives in `src/providers/AppStateProvider/`. Toasts come
from `src/providers/FeedbackProvider/`.

The pure logic has no React Native imports and is unit-tested:

- `src/logic/validation.ts`: every input rule;
- `src/logic/errors.ts`: every error message;
- `src/logic/plan.ts`: plan and grocery views, loader pacing.

## The shape of a screen

Every screen is built from `src/components/` — one kit, no per-screen
styling languages:

```
Layout     Screen, TopBar, BottomBar, Card, Sheet (Escape closes on web), TabBar
Type       Display, H1-H3 (Fraunces) / Body, Small, Caption, Label (Mukta), Money
Actions    PrimaryButton (red brush, loading text), SecondaryButton, TextLink, Tap
Inputs     Field (focus, error, reveal), Chip, Stepper, Toggle, TickBox, FieldRow
Loading    useBusy(active, label) -> full-screen FoodLoader overlay (src/providers/BusyProvider/); FullLoader
States     Banner, ErrorNote, ErrorState, Empty
Feedback   useFeedback().notify(message, tone): a single queued toast
Art        BrushShape, Sparkle, Squiggle, BowlPhoto, food clip-art
```

### Tablets and the web

Bigger screens are not a stretched phone. They keep the same type sizes,
colours, shapes and art, but the layout changes (`src/logic/responsive.ts`,
`useLayout()`):

| Width | Navigation | Pages |
| --- | --- | --- |
| < 600 (phone) | floating glass tab bar | one column, as designed |
| 600 to 1023 (tablet) | `SideNav` rail: icon over label | one reading column (640) |
| 1024 and up (web) | `SideNav` sidebar with the wordmark | as tablet |
| 960 and up | | two columns via `Columns`: Week (days + money panel), Shop (receipt + tools), Recipe (photo card + method), Me (settings + history), Welcome (copy + art) |

- `Screen wide` lets a two-column page grow to `wideMax`.
- `Screen focus` turns a step-by-step flow (planner, sign in, wrap-up) into a
  centred card with its footer inside.
- `Sheet` becomes a centred dialog.
- Red buttons are capped at 420 wide.

`Tap` puts layout styles (flex, width, margins) on the pressable and visual
styles on the animated inner view. That way `style={{ flex: 1 }}` on a button
works in a row.

On the web, anything that sits above an absolutely positioned brush or blob is
wrapped in `Above`. Without it, the browser paints the shape over the icon.

**Loading has one look.** Anything that waits calls `useBusy(active, label)`.
That shows the food line drawing (`src/components/illustrations/FoodLoader/`, redrawn from
`assets/loading/Restaurant Food Loading.svg`) on a full-screen overlay, with
the label underneath. `PrimaryButton` and `SecondaryButton` do this themselves
when `loading` is set, using `loadingTitle` as the label.

- No component draws its own spinner.
- The SVG's built-in animation (SMIL) does not play in react-native-svg, so the
  same timing is driven in code (`src/logic/loader.ts`). That makes it work the
  same on iOS, Android and web.

`Photo` renders a `require()`d asset, which is why the app has no runtime image
requests and works inside a sandboxed preview with no network.

## Pantry

`PantryScreen` writes to `PUT /pantry` once you're signed in (guests keep theirs in
app memory, and it travels with the next plan). The planner already accepted a
`pantry` map, so stock you own is subtracted from the shopping bill before it is
calculated — the e2e test asserts exactly that against the stored plan.

"Add by voice" is a text box, not a microphone: the words go to
`POST /pantry/parse`, which runs the same matcher the assistant uses ("1 kg rice,
paneer" → `rice`, `paneer`) and returns anything it didn't understand instead of
silently dropping it. "Scan fridge" is honest about not being wired up yet.

## Sharing with family

Invites are by email: the family-plan screen shows who is waiting to join, and the
invite activates the first time that email signs in. A shared plan keeps its
`household_id`, so it appears in every member's history with the same prices,
the same shopping list, and swap rights for anyone in the family. The creator
alone can delete it.

## Sessions

`src/providers/AuthProvider/` restores the session on boot and re-checks it
with the server (`GET /auth/me`) rather than trusting the disk.

- **Storage**: on phones the session lives in the OS keychain / keystore
  (`expo-secure-store`, via `src/services/sessionStorage.ts`); the web falls
  back to localStorage. Sessions saved by older builds are moved over once.
- **Refresh**: access tokens are short-lived. When a request gets a 401, the
  API client (`src/api/client.ts`) asks the provider to trade the refresh token
  for a new session (one refresh shared by every request that failed at the
  same moment) and replays the request. Only if the refresh is rejected does
  the user drop back to guest mode.
- **Offline launch**: if the server can't be reached at launch, the stored
  session is kept rather than signing the user out.
- **Sign-out** clears the session, the plan on screen and the account's pantry.

## Configuration

```bash
# apps/mobile/.env (optional; see .env.example)
EXPO_PUBLIC_API_URL=http://192.168.1.5:3001   # for a phone on your LAN
```

Defaults: same-origin on web (the `server.mjs` proxy handles it, including
`/pantry`), and on native, port 3001 on the host Metro was loaded from (the dev
machine's LAN IP), so emulators and physical phones on the same network reach
the API without setup. Set `EXPO_PUBLIC_API_URL` to point anywhere else.

## Tests

**Unit tests:** `npm test` runs Vitest over `tests/`.

- 106 tests, in Node, in under a second.
- They cover validation, error wording, the journey reducer, plan and grocery
  maths, formatting, and a guard that fails if an emoji appears anywhere in
  `src/`.

**Browser journey:** `npm run e2e` (`e2e/smoke.mjs`) drives Chromium through the
full guest journey:

1. Welcome.
2. Planner, including a budget validation error.
3. Building.
4. Week, then the day sheet.
5. Recipe, Cook mode, and done.
6. Swap.
7. Grocery tick.
8. Chat.
9. Pantry add.
10. Profile, then sign-in validation.

It fails on any console error or 5xx and deletes the plans it created. Set
`CHROME_PATH` to a Chromium binary. Set `E2E_EMAIL` and `E2E_PASSWORD` to add
the signed-in step. Screenshots land in `e2e/shots/`.

## Asking for changes in words

`Ask for a change` on the plan screen opens a plain chat: six suggestion chips
cover the common requests, and anything typed goes to `POST /ai/chat` (or
`/ai/fridge` for "use what I have"). The screen shows the assistant's sentence
**plus** the changes that were applied and anything the guardrail refused, and the
week's total updates in place — the reply never supplies its own arithmetic.

Building a week before you have an account is a supported path, not a demo: plan
ids are kept in `AsyncStorage` and the profile screen claims them on your first
visit after signing in ("2 plans from before you signed in are now saved").

## Known gaps (honest list)

- **No password reset / email verification** — the account flow works, but a
  forgotten password currently means a fresh account.
- **Fridge photos aren't read** — the Pantry screen says so instead of pretending;
  reading food from a photo needs a vision model.
- **No price corrections UI** — kind, but inert. Every price is the seeded Ranchi
  table; a "that's not what I paid" flow is not wired to the API yet.
- **"Mark cooked" and grocery ticks are kept on the device** (per plan), not on
  the server, so they do not follow you to another phone yet.
- **"Edit prices" from the mockup is "Hide bought"**: prices come only from the
  engine, so the app has no price-editing screen.
- **No offline mode** — the app needs the API. The engine *could* run on-device
  (it's pure TypeScript), which is the natural next step for patchy data.
- **No localisation** — the `English | हिंदी` toggle on Welcome says "on its way";
  ingredient and recipe names already carry `hindi_name`.
- **Video links are searches, not videos** — inventing YouTube ids is against the
  spec, so the recipe strip opens a search for that dish.
- **One household per person, max 8, no roles beyond owner/member** — and a shared
  plan carries one people-count, not per-member portions.
- **Photography is licensed web imagery**, credited in `assets/food/CREDITS.md`.
  Replace it with your own shots before shipping commercially.
