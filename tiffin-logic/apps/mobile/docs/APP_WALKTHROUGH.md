# Tiffin Logic app: the journey, screen by screen

This document follows one person through the app, from opening it for the
first time to cooking their first meal. For each screen it covers:

- what the screen is for;
- what it shows while it waits;
- what it checks before sending anything;
- how it tells you that something happened or went wrong.

The last sections cover the design rules every screen follows, and how to run
the app and its tests.

Screenshots are from the web build at a 390 x 844 phone size. They are in
[`docs/walkthrough/`](walkthrough/).

---

## The loader

![Loader overlay](walkthrough/00-loader-overlay.png)

Whenever the app waits on something, it shows the same thing: a food line
drawing over the whole screen, with one sentence saying what is happening
("Opening the recipe…", "Swapping the dish and re-costing your week…").

- The drawing comes from `assets/loading/Restaurant Food Loading.svg`. Six
  dishes are sketched in turn: each stroke draws in, holds, then wipes away.
- There are no small spinners on buttons, rows or lists, and no placeholder
  rows. A button that started some work just locks until it finishes.
- **Quick work doesn't flash:** work that finishes in under 0.18 s never shows
  the overlay.
- **No flicker:** once the overlay appears, it stays at least 0.7 s.
- **Overlapping work:** when two things load at once, one overlay shows the
  newest sentence.
- **Above everything:** the overlay also sits on top of open sheets.
- **Reduce motion:** if the phone has it on, the drawing shows finished
  instead of animating.

The splash screen ("Setting the table…") and the Building screen use the same
drawing at a larger size.

---

## The journey at a glance

```
Welcome
  -> Plan your meals (5 short steps)
       1 Budget   2 Who is eating   3 Kitchen   4 Diet and goal   5 Review
  -> Building your plan (loader with 4 named stages)
  -> Your week  ----------------------------------------------+
       |-> Day sheet -> Recipe -> Cook mode -> Done -> Week    |
       |-> Day sheet -> Swap a meal -> Week                    |
       +-> Next step card -> Shop / Cook                       |
                                                               |
  Tabs, always one tap away once a week exists:                |
    Week | Shop | Chat | Pantry | Me  <------------------------+
                                  |-> Sign in / Create account
                                  |-> My household
```

The app always shows one of three stages: **Plan, Shop, Cook**. The Welcome
screen introduces them, and the Week screen tracks them in a strip:

1. **Plan**: done once the week is built.
2. **Shop**: tick off grocery items as you buy them.
3. **Cook**: mark meals cooked.

The strip's "Next step" button always takes you to whatever comes next, so
nobody has to work out where to go.

Back always means "the screen I came from":

- The top-left arrow and Android's back button both follow the same history.
- Tabs start fresh: tapping a tab clears the history behind it.
- Finishing Cook mode goes straight back to the Week, skipping the recipe in
  between.

---

## 1. Welcome

![Welcome](walkthrough/01-welcome.png)

**Job:** say what the app does and offer one way in.

- One red button. First-timers see **Make my plan**. If a week already exists,
  it changes to **Open my week**.
- The three steps (Plan, Shop, Cook) are shown as a small strip, so the
  journey is clear before it starts.
- On launch, the app quietly reopens your last plan. While it does, the
  loader overlay says "Opening your week…", so it never looks frozen.
- The Hindi toggle is honest. Hindi is not built yet, so tapping it shows a
  short "Hindi is on its way" message instead of doing nothing.

## 2. Plan your meals (five steps)

The old planner was one long form. It is now a short wizard. Every step has:

- the "Step X of 5" counter and progress dashes in the corner;
- the same footer: a live **About ₹N per meal** label next to **Next**.

| Step | Screenshot | Asks for |
| --- | --- | --- |
| 1 Budget | ![](walkthrough/02-step1.png) | Amount in ₹ (quick chips: 500 to 2,500) and how long (3 days to 2 weeks) |
| 2 Who is eating | ![](walkthrough/03-step2.png) | Which meals, and adults and children (steppers) |
| 3 Kitchen | ![](walkthrough/04-step3.png) | What you cook with (stove, pressure cooker, and so on) |
| 4 Diet and goal | ![](walkthrough/05-step4.png) | Veg, egg, non-veg, Jain or vegan; balanced, high protein, and so on |
| 5 Review | ![](walkthrough/06-review.png) | Everything on one page, laid out like the original mockup; any row can be changed |

**Validation.** Every rule matches the server, so the app never sends a
request it knows will fail.

- Budget must be from ₹100 to ₹50,000.
- At least one meal, one adult and one appliance must be picked.
- Plans can cover 12 adults and 8 children at most.
- An error appears under its field, in red and in plain words.

  ![Budget error](walkthrough/02-step1-error.png)

- Errors wait until you have touched a field or pressed Next, so a fresh form
  is never shouting at you.
- Pressing Next on a step with a problem gives the form a small shake and
  stays on that step.
- **Build my plan** checks every step. If something is wrong, it jumps back to
  the first step with a problem.

**A friendly warning before you spend time.** If the budget works out very low
per meal (under ₹12), the step shows an amber note. It explains that the plan
will repeat simple dishes and lets you carry on anyway. It is a heads-up, not
a block.

## 3. Building your plan

![Building](walkthrough/07-building.png)

**Job:** make the wait feel like progress, not a freeze.

- The food line drawing, a progress bar, and four named stages that tick off
  one by one:
  1. Checking today's market prices.
  2. Picking dishes.
  3. Balancing protein.
  4. Writing your grocery list.
- The loader stays up for at least about 2.6 seconds, so a fast server does
  not make it flash.
- If the server is slow, the last stage holds until the plan arrives.
- The request is sent exactly once per attempt. Going back cancels it
  cleanly.
- **If it fails**, you get a full-page message in plain words. Each failure
  has its own wording:
  - offline: "You seem to be offline";
  - timeout: "That took too long. Your answers are safe";
  - server error: "Something went wrong on our side".

  Below the message are **Try again** and **Change my answers**. Nothing you
  typed is lost.
- **On success**, it opens the Week and shows the toast "Your week is ready".

## 4. Your week

| Top | Scrolled |
| --- | --- |
| ![Week](walkthrough/08-week.png) | ![Week scrolled](walkthrough/08b-week-scroll.png) |

**Job:** show where the money went, and where you are in the week.

- Money comes first:
  - "₹822 of ₹1,000", plus a teal "₹178 left" badge;
  - a budget bar;
  - protein per day, kcal per day, and number of people.
- **Over budget?** A banner says by how much, with a button to "Ask Plan Chat"
  for a cheaper week. The app never hides this.
- **Journey card:** Plan, Shop and Cook, with counts (0/28 bought, 0/21
  cooked) and a **Next step** button.
- **Day by day:** each day row shows its weekday, its dishes, its cost, and a
  badge once its meals are cooked. Tap a day to open its sheet.

### Day sheet

![Day sheet](walkthrough/09-day-sheet.png)

Every meal of the day appears with its photo, price and time. Each one offers
three actions:

- **open** the recipe (chevron);
- **mark cooked** (tick);
- **swap** the dish (arrows).

Marking a meal cooked updates the Week straight away and is saved on the
device.

## 5. Recipe and Cook mode

| Recipe | Cook mode | Done |
| --- | --- | --- |
| ![Recipe](walkthrough/10-recipe.png) | ![Cook](walkthrough/11-cook.png) | ![Done](walkthrough/12-cook-done.png) |

- **Recipe:**
  - shows which day and meal it belongs to;
  - ingredients are scaled to your household;
  - steps are numbered;
  - links to a YouTube search for the dish.
  
  While it loads, the loader overlay says "Opening the recipe…". If loading fails,
  a friendly error appears with **Try again**.
- **Start cooking** opens Cook mode:
  - one step at a time, in large type, with a progress bar;
  - an ingredients list a tap away;
  - **Back** and **Next step** buttons sized for messy hands.
- **Finish** marks the meal cooked in your week and shows a small
  celebration. **Back to my week** returns to the Week, not to the recipe.

## 6. Swap a meal

![Swap](walkthrough/12b-swap.png)

- The screen shows what is on your plate now and its price.
- Below it are alternatives that suit your diet and kitchen. You can sort them
  by **Cheapest**, **Most protein** or **Quickest**.
- Each option shows how much more or less it costs, using the engine's price.
  The app never calculates prices itself.
- Tapping **Pick**:
  1. locks the list and shows the loader ("Swapping the dish and re-costing
     your week…"), so you cannot double-swap;
  2. re-costs the whole week;
  3. returns to the Week with a toast, for example "Swapped. Your week is now
     ₹790 (was ₹822)".

## 7. Shop (grocery list)

![Grocery](walkthrough/13-grocery.png)

- Items are grouped by aisle, the way a market is laid out. Each aisle shows
  a subtotal, and each item its weight and price.
- Ticks are saved on the device for this plan, so closing the app does not
  lose your progress.
- A progress bar counts what is in your basket. The Shop tab badge shows how
  many items are left to buy.
- **Hide bought** removes ticked items from the list. **Clear ticks**
  un-ticks everything and confirms with a toast.
- **Share** sends a plain-text list (no symbols that turn into emoji) to
  WhatsApp, SMS and other apps through the phone's share sheet. On the web it
  copies to the clipboard. Either way you get a toast confirming it.
- Ticking the last item shows "Shopping done! Time to cook", and the Week's
  journey card moves on to Cook.

## 8. Plan Chat

![Chat](walkthrough/14-chat.png)

- Ask for changes in your own words, for example "make dinners cheaper" or
  "more protein", or tap a suggestion chip.
- Guests see a clear sign-in prompt explaining why chat needs an account.
- While Plan Chat is working, the loader says "Plan Chat is re-planning your
  week…". Messages are
  limited to 300 characters, with a counter.
- **If a send fails**, your text goes back into the box, and the error offers
  **Try again**.
- **Daily limit reached?** The app says so in plain words: "your plan is
  unchanged, resets tomorrow".
- Every answer shows a **cost impact** card (old total, new total, and the
  saving), with the numbers taken from the engine.

## 9. Pantry

![Pantry](walkthrough/15-pantry.png)

- **Add item:** search for an ingredient, pick a quantity (250 g, 500 g, 1 kg
  or 2 kg), then tap +. The row confirms with "500 g now".
- **Add by voice (typed for now):**
  1. Type "1 kg rice, paneer".
  2. The server works out the ingredients.
  3. Anything it did not understand comes back to you instead of being
     silently dropped.
- **Saving:**
  - Changes appear on screen immediately, with a "Saving… / Saved" marker.
  - If saving fails, the change is undone and you are told why.
  - Guests are told their pantry lasts "for this visit only".
- Once your pantry changes, a banner offers **Rebuild my week**, so the next
  plan uses what you already have.

## 10. Me (profile), sign in, household

| Profile | Sign in | Sign-in errors |
| --- | --- | --- |
| ![Profile](walkthrough/16-profile.png) | ![Sign in](walkthrough/17-signin.png) | ![Errors](walkthrough/18-signin-errors.png) |

- **Profile:**
  - who you are;
  - your kitchen (tap to change it in the planner);
  - your pantry;
  - a **Reminders** toggle, saved on the device;
  - **My plans**, your history. Tap a plan to reopen it, or **Repeat** to
    rebuild it with today's prices. **Delete** asks you to confirm first.
- **Sign in / create account:**
  - fields are checked when you leave them and again on submit;
  - errors appear under the field;
  - a show/hide password button, and a strength meter when signing up;
  - server errors are rewritten in plain words. For example, an email that
    already has an account switches you to sign in.
  - After signing in you return to where you were, and plans you built as a
    guest are saved to your account.
- **Household:**
  - invite family members by email;
  - the email is checked, and duplicates are caught before sending;
  - removing someone or leaving asks you to confirm first.

---

## Feedback: how the app answers every tap

| Situation | What you see |
| --- | --- |
| A tap on any button or row | A small press-in spring, so the tap clearly registered |
| Waiting on the server | The full-screen food loader with a sentence about what is happening, or the Building screen for plans. No small spinners anywhere. (Pantry autosave just says "Saving…" / "Saved" in the corner, so tapping + and - stays quick) |
| Something worked | A toast at the bottom, with an icon and a close button (success, info, warning, offline or error) |
| A field is wrong | A red line under that field, plus a gentle shake on submit |
| The request failed | A plain-language title and sentence, with **Try again** when retrying can help |
| You are offline | A specific offline message; your input is kept |
| The server is slow | Requests time out after 20 s, or 45 s for planning and chat. The timeout is reported as "That took too long", not a crash |
| Nothing here yet | A friendly empty state with an illustration and a single next action |

All error wording lives in one place,
[`src/logic/errors.ts`](../src/logic/errors.ts). Screens never show raw server
text such as "Request failed (502)".

## Design rules (why screens look consistent)

All tokens are in [`src/theme/`](../src/theme/tokens.ts). Every component in
[`src/components/`](../src/components/index.ts) uses only these
tokens.

- **Five colours only**, plus tints of them:

  | Colour | Hex | Used for |
  | --- | --- | --- |
  | Ink | #011627 | text |
  | Porcelain | #FDFFFC | background |
  | Sea green | #2EC4B6 | positive states, progress, selection |
  | Punch red | #E71D36 | actions |
  | Amber | #FF9F1C | highlights |

- **Spacing:** a 4-point scale. Every screen's side margin is 20.
- **Type:**
  - Fraunces for titles and dish names;
  - Mukta for everything else;
  - money in Mukta Bold with even-width digits, so columns of rupees line up.
- **Shape:**
  - inputs and cards share one corner radius (14);
  - chips and buttons are pills;
  - buttons are 54 or 44 tall, never anything else.
- **Icons:** one icon family (Phosphor), one size per role, one weight.
- **No emoji anywhere.** A unit test scans every source file and fails the
  build if an emoji, or an arrow character that phones draw as one, gets into
  the UI.
- **Content width:** on wide screens, content stops at 560 px and is centred,
  so the web version reads like the phone version.

---

## Running it

```bash
cd apps/mobile
npm install

npm run web            # dev server (needs the API on :3001)
npm run build:web      # static export -> web-build/
npm run serve          # web-build + API proxy on :4000
npm start              # Expo Go / dev client for iOS and Android
```

## Tests

### Unit tests (`npm test`)

106 tests in [`tests/`](../tests). They run in Node in under a second and need
no simulator or server.

| File | Covers |
| --- | --- |
| `validation.test.ts` | Each planner rule and its edges, which wizard step owns each error, the per-meal preview and its "tight" grades, email and password rules, password strength, chat length, pantry clamping |
| `errors.test.ts` | Every failure mapped to its plain-language message: offline, timeout, 401 (sign-in versus session), 403, 404 by context, existing account, 429 (chat versus elsewhere), short versus noisy 4xx text, 5xx, and arbitrary thrown values |
| `journey.test.ts` | Navigation: the welcome to week flow, ignoring double taps, back stopping at the root, tabs resetting history, returning to the week after cooking, which screens show the tab bar, and when the stage moves from Shop to Cook |
| `plan.test.ts` | Weekday from the plan date, grouping meals by day and slot, the next uncooked meal, per-person averages, the budget bar's limits, grocery aisles and subtotals (engine prices only), the share text (no emoji), the Building loader's pacing |
| `format.test.ts` | Rupees with Indian grouping, weights, "1 week" versus "5 days", people labels, turning an email into a display name |
| `loader.test.ts` | The loader's timing (draw, hold, wipe, all six dishes, looping), the overlay's minimum display time, and which sentence it shows |
| `no-emoji.test.ts` | Scans every file in `src/` and `src/app/fonts.ts` for emoji |

```
 Test Files  7 passed (7)
      Tests  106 passed (106)
```

### Browser journey (`npm run e2e`)

[`e2e/smoke.mjs`](../e2e/smoke.mjs) drives a real browser through the journey
above and fails on any console error or server error. It deletes the plans it
creates when it finishes.

```
  ok    welcome screen shows one clear way in
  ok    planner refuses a budget it cannot plan for, with a reason
  ok    the per-meal hint follows the budget
  ok    all five steps lead to a review
  ok    building shows progress, then the week
  ok    a day opens its meals, and a meal opens its recipe
  ok    cook mode walks the steps and marks the meal cooked
  ok    a meal can be swapped and the week updates
  ok    the grocery list ticks off and counts the basket
  ok    chat explains what it needs from a guest
  ok    pantry opens and searches ingredients
  ok    profile offers sign in, and sign in validates before sending
```

Set `CHROME_PATH` to a Chromium binary. Set `E2E_EMAIL` and `E2E_PASSWORD`
(with an API that has Supabase auth) to add the signed-in step.

## Known limits

- **"Edit prices"** from the mockup became **Hide bought** on the grocery
  screen. Prices come only from the planner engine, and the app does not
  invent or override them.
- **Hindi** and **scanning a fridge photo** are clearly marked "coming
  soon". They do not pretend to work.
- Signed-in flows (chat, saved pantry, history, household) were checked
  against the code and the error paths. The local test API ran without
  authentication, so the browser run covers the guest journey.
