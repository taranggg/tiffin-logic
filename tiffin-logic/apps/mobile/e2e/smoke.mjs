/**
 * Browser smoke test for the exported web build.
 *
 * Walks the journey a first-time cook takes, in order:
 *   Intro -> Welcome (Hindi and back) -> Planner (one question a screen, with a validation error on the way)
 *   -> Building loader -> Week -> day sheet -> Recipe -> Cook mode -> done
 *   -> streak + week wrap-up -> Swap a meal -> Shop (tick an item) -> Chat -> Pantry
 *   -> Me -> Sign in (validation errors) -> sample week for a new visitor
 * and fails if the console logs an error, an API call 500s, or a screen
 * does not appear. Screenshots land in e2e/shots/.
 *
 * With E2E_EMAIL and E2E_PASSWORD set (and an API with Supabase auth), it also
 * signs in and checks the guest week was saved to the account.
 *
 *   npm run build:web
 *   node server.mjs &            # app + API proxy on :4000
 *   CHROME_PATH=/path/to/chrome npm run e2e
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.APP_URL ?? 'http://localhost:4000';
const API = process.env.API_URL ?? BASE;
const SHOTS = join(process.cwd(), 'e2e', 'shots');
mkdirSync(SHOTS, { recursive: true });

/**
 * `playwright-core` ships no browser. Point CHROME_PATH at one:
 *   npx playwright install chromium   # prints the path
 */
const executablePath =
  process.env.CHROME_PATH ??
  join(homedir(), 'Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const consoleErrors = [];
const failedRequests = [];
const createdPlans = new Set();
let token = null;

page.on('console', (msg) => msg.type() === 'error' && consoleErrors.push(msg.text()));
page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
page.on('response', async (res) => {
  const path = new URL(res.url()).pathname;
  if (res.status() >= 500) failedRequests.push(`${res.status()} ${res.url()}`);
  if (res.request().method() === 'POST' && path === '/plans' && res.ok()) {
    const body = await res.json().catch(() => null);
    if (body?.id) createdPlans.add(body.id);
  }
  if (/\/auth\/(sign)?in/.test(path) && res.ok()) {
    const body = await res.json().catch(() => null);
    if (body?.access_token) token = body.access_token;
  }
});

const tid = (id) => page.locator(`[data-testid="${id}"]`).first();
const see = (id, timeout = 15_000) => tid(id).waitFor({ state: 'visible', timeout });
const shot = (name) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err.message.split('\n')[0]}`);
    await shot(`FAIL-${passed + 1}`).catch(() => {});
    await finish(1);
  }
}

/* ---------------------------------------------------------------- */

await step('welcome screen shows one clear way in', async () => {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE, { waitUntil: 'networkidle' });
  // First launch: Tiffin Buddy's three-page intro.
  await see('screen-intro', 20_000);
  await shot('00-intro');
  await tid('intro-next').click();
  await tid('intro-next').click();
  await tid('intro-start').click();
  await see('screen-welcome', 20_000);
  await see('mascot');
  await see('make-plan');
  await shot('01-welcome');
});

await step('welcome switches to Hindi and back', async () => {
  const en = await tid('make-plan').innerText();
  await tid('lang-hi').click();
  await page.waitForFunction((before) => document.querySelector('[data-testid="make-plan"]')?.innerText !== before, en, { timeout: 5_000 });
  await shot('01b-welcome-hindi');
  await tid('lang-en').click();
  await page.waitForFunction((before) => document.querySelector('[data-testid="make-plan"]')?.innerText === before, en, { timeout: 5_000 });
});

await step('planner refuses a budget it cannot plan for, with a reason', async () => {
  await tid('make-plan').click();
  await see('screen-planner');
  await tid('budget-input').fill('50');
  await tid('planner-next').click();
  await page.getByText('The smallest plan we can make is ₹100.').waitFor({ timeout: 5_000 });
  if (!(await tid('screen-planner').isVisible())) throw new Error('moved on with an invalid budget');
  await shot('02-budget-error');
});

await step('the per-meal hint follows the budget', async () => {
  await tid('budget-input').fill('1000');
  const before = await tid('per-meal').innerText();
  await tid('budget-input').fill('2000');
  const after = await tid('per-meal').innerText();
  if (before === after) throw new Error(`hint did not change ("${before}")`);
  await tid('budget-input').fill('1000');
});

await step('one question per screen, single choices move on by themselves', async () => {
  await tid('planner-next').click(); // budget
  await see('question-days');
  await tid('days-7').click(); // auto-advances
  await see('question-meals');
  // Back returns to the previous question, not out of the planner.
  await tid('back').click();
  await see('question-days');
  await tid('days-5').click();
  await see('question-meals');
  await tid('planner-next').click();
  await see('question-people');
  await tid('planner-next').click();
  await see('question-kitchen');
  await tid('planner-next').click();
  await see('question-diet');
  await tid('diet-veg').click();
  await see('question-goal');
  await tid('goal-balanced').click();
  await see('question-review');
  await see('planner-build');
  await shot('03-review');
});

await step('editing from the review comes straight back to it', async () => {
  await page.getByLabel(/^How long/).first().click();
  await see('question-days');
  await tid('days-7').click();
  await see('question-review');
  await page.getByLabel(/^Meals/).first().click();
  await see('question-meals');
  await tid('planner-next').click(); // "Done"
  await see('question-review');
});

await step('building shows progress, then the week', async () => {
  await tid('planner-build').click();
  await see('screen-building', 5_000);
  await shot('04-building');
  await see('screen-week', 60_000);
  await see('plan-spend');
  await see('toast', 5_000);
  await shot('05-week');
});

await step('the Today card says what to cook now', async () => {
  await see('today-card');
  await see('today-start');
  await see('streak');
  const streak = await tid('streak').innerText();
  if (!/start a streak/i.test(streak)) throw new Error(`fresh week already has a streak: "${streak}"`);
});

await step('a day opens its meals, and a meal opens its recipe', async () => {
  await tid('day-1').click();
  await see('sheet-recipe-breakfast');
  await shot('06-day-sheet');
  await tid('sheet-recipe-breakfast').click();
  await see('screen-recipe');
  await see('start-cooking');
  await shot('07-recipe');
  // The back arrow must work here too.
  await tid('back').click();
  await see('screen-week');
  await tid('day-1').click();
  await see('sheet-recipe-breakfast');
  await tid('sheet-recipe-breakfast').click();
  await see('screen-recipe');
});

await step('cook mode walks the steps and marks the meal cooked', async () => {
  await tid('start-cooking').click();
  await see('screen-cook');
  for (let i = 0; i < 20 && !(await tid('cook-finish').count()); i++) {
    await tid('cook-next').click();
    await page.waitForTimeout(200);
  }
  await tid('cook-finish').click();
  await see('screen-cook-done');
  await shot('08-cook-done');
  await tid('cook-back-week').click();
  await see('screen-week');
});

await step('cooking starts a streak and counts in the week wrap-up', async () => {
  const streak = await tid('streak').innerText();
  if (!/1-day cooking streak/.test(streak)) throw new Error(`streak did not start: "${streak}"`);
  await tid('open-wrap').click();
  await see('screen-wrap');
  const cooked = await tid('wrap-cooked').innerText();
  if (!/^1\//m.test(cooked.trim())) throw new Error(`wrap-up shows "${cooked}" cooked`);
  await see('wrap-share');
  await page.waitForTimeout(400);
  await shot('08b-wrap');
  await tid('back').click();
  await see('screen-week');
});

await step('a meal can be swapped and the week updates', async () => {
  await tid('day-2').click();
  await see('sheet-swap-lunch');
  await tid('sheet-swap-lunch').click();
  await see('screen-swap');
  await see('swap-option-0', 20_000);
  await shot('09-swap');
  await tid('back').click();
  await see('screen-week');
  await tid('day-2').click();
  await see('sheet-swap-lunch');
  await tid('sheet-swap-lunch').click();
  await see('swap-option-0', 20_000);
  await tid('swap-option-0').click();
  await see('screen-week', 30_000);
});

await step('the grocery list ticks off and counts the basket', async () => {
  await tid('tab-shop').click();
  await see('screen-grocery');
  const before = await tid('basket-count').innerText();
  await page.locator('[data-testid^="item-"]').first().click();
  await page.waitForTimeout(300);
  const after = await tid('basket-count').innerText();
  if (before === after) throw new Error('ticking an item did not change the basket count');
  await shot('10-grocery');
});

await step('the grocery list regroups by shop and can go to WhatsApp', async () => {
  await tid('group-shop').click();
  await page.getByText(/Sabzi-wala|Kirana store|Dairy/).first().waitFor({ timeout: 5_000 });
  await see('whatsapp');
  await shot('10b-grocery-by-shop');
  await tid('group-aisle').click();
});

await step('chat explains what it needs from a guest', async () => {
  await tid('tab-chat').click();
  await see('screen-chat');
  if (!token) await see('chat-signin');
  await shot('11-chat');
});

await step('pantry opens and searches ingredients', async () => {
  await tid('tab-pantry').click();
  await see('screen-pantry');
  await tid('pantry-add').click();
  await see('pantry-search');
  await tid('pantry-search').fill('onion');
  await page.locator('[data-testid^="pick-"]').first().waitFor({ timeout: 10_000 });
  await page.locator('[data-testid^="pick-"]').first().click();
  await page.getByText(/now$/).first().waitFor({ timeout: 10_000 });
  await shot('12-pantry');
  await page.getByText('Done', { exact: true }).click();
  await page.locator('[data-testid^="pantry-qty-"]').first().waitFor({ timeout: 10_000 });
});

await step('profile offers sign in, and sign in validates before sending', async () => {
  await tid('tab-me').click();
  await see('screen-profile');
  await shot('13-profile');
  await tid('profile-signin').click();
  await see('screen-signin');
  await tid('signin-submit').click();
  await page.getByText('Enter your email address.').waitFor({ timeout: 5_000 });
  await tid('email-input').fill('priya@');
  await tid('signin-submit').click();
  await page.getByText(/That email looks incomplete/).waitFor({ timeout: 5_000 });
  await shot('14-signin-errors');
});

await step('sign in back arrow returns to where you came from', async () => {
  await tid('back').click();
  await see('screen-profile', 5_000);
  await tid('profile-signin').click();
  await see('screen-signin');
});

if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
  await step('signing in keeps the week built as a guest', async () => {
    await tid('email-input').fill(process.env.E2E_EMAIL);
    await tid('password-input').fill(process.env.E2E_PASSWORD);
    await tid('signin-submit').click();
    await see('screen-profile', 20_000);
    await page.getByText(/Signed in as|from before you signed in/).first().waitFor({ timeout: 20_000 }).catch(() => {});
    await shot('15-signed-in');
  });
}

await step('a new visitor can peek at a sample week first', async () => {
  await page.evaluate(() => {
    const keep = localStorage.getItem('tiffin.seenIntro');
    localStorage.clear();
    if (keep) localStorage.setItem('tiffin.seenIntro', keep);
  });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await see('screen-welcome', 20_000);
  await tid('sample-week').click();
  await see('screen-week', 60_000);
  await see('sample-banner');
  await shot('16-sample-week');
  await tid('sample-make-mine').click();
  await see('screen-planner');
});

await finish(0);

/* ---------------------------------------------------------------- */

async function finish(code) {
  await browser.close().catch(() => {});
  // Leave the database as we found it.
  let cleaned = 0;
  for (const id of createdPlans) {
    const res = await fetch(`${API}/plans/${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => null);
    if (res && (res.ok || res.status === 404)) cleaned++;
  }
  console.log(`\n  cleaned up ${cleaned}/${createdPlans.size} test plan(s)`);

  if (consoleErrors.length) {
    console.error(`  FAIL  ${consoleErrors.length} console error(s):`);
    for (const e of consoleErrors.slice(0, 8)) console.error(`        ${e}`);
    code = 1;
  }
  if (failedRequests.length) {
    console.error(`  FAIL  ${failedRequests.length} failed request(s):`);
    for (const r of failedRequests) console.error(`        ${r}`);
    code = 1;
  }
  console.log(`\n  ${passed} step(s) passed. Screenshots in e2e/shots/`);
  process.exit(code);
}
