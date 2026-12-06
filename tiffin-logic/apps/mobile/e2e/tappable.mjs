/**
 * Tap audit: on every screen we can reach, find each control (buttons, links,
 * radios, checkboxes, anything with a testID that responds to presses) and
 * check that a finger landing on its centre actually hits it, i.e. nothing
 * else (a decorative layer, a hero image, a negative margin) sits on top.
 *
 *   node server.mjs &   (API on :3001)
 *   node e2e/tappable.mjs
 *
 * Exits 1 and prints each covered control with what is covering it.
 */
import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.APP_URL ?? 'http://localhost:4000';
const executablePath =
  process.env.CHROME_PATH ??
  join(homedir(), 'Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const tid = (id) => page.locator(`[data-testid="${id}"]`).first();
const see = (id, timeout = 20_000) => tid(id).waitFor({ state: 'visible', timeout });

/** Every visible control on the page whose centre is covered by something else. */
async function covered() {
  return page.evaluate(() => {
    const sel = '[role="button"],[role="link"],[role="radio"],[role="checkbox"],[role="switch"],[role="tab"],button,a,input,textarea';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || Number(cs.opacity) === 0) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue; // off-screen: scroll later
      let hit = document.elementFromPoint(x, y);
      if (!hit || el === hit || el.contains(hit) || hit.contains(el)) continue;
      // Behind a floating bar mid-scroll is fine if scrolling brings it clear.
      el.scrollIntoView({ block: 'center' });
      const r2 = el.getBoundingClientRect();
      hit = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2);
      if (!hit || el === hit || el.contains(hit) || hit.contains(el)) continue;
      const name = el.getAttribute('aria-label') || el.dataset.testid || el.textContent?.trim().slice(0, 40) || el.tagName;
      const by = hit.getAttribute('aria-label') || hit.dataset?.testid || hit.className?.toString().slice(0, 40) || hit.tagName;
      out.push(`${name}  <- covered by ${by}`);
    }
    return out;
  });
}

/** Scroll through the screen's scroller so off-screen controls are checked too. */
async function auditScreen(label) {
  const found = new Set();
  for (let i = 0; i < 8; i++) {
    for (const c of await covered()) found.add(c);
    const moved = await page.evaluate(() => {
      const s = [...document.querySelectorAll('div')].find((d) => {
        const cs = getComputedStyle(d);
        return /(auto|scroll)/.test(cs.overflowY) && d.scrollHeight > d.clientHeight + 4 && d.getBoundingClientRect().height > 200;
      });
      if (!s) return false;
      const before = s.scrollTop;
      s.scrollBy(0, s.clientHeight * 0.6);
      return s.scrollTop !== before;
    });
    if (!moved) break;
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => document.querySelectorAll('div').forEach((d) => (d.scrollTop = 0)));
  console.log(`${found.size ? 'FAIL' : 'ok  '}  ${label}${found.size ? '\n        ' + [...found].join('\n        ') : ''}`);
  return found.size;
}

let bad = 0;
const screens = (process.env.SCREENS ?? '').split(',').filter(Boolean);
const want = (s) => !screens.length || screens.includes(s);

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE, { waitUntil: 'networkidle' });

// First launch may open on the intro; skip through it if so.
if (await tid('screen-intro').isVisible().catch(() => false)) {
  if (want('intro')) bad += await auditScreen('intro');
  await tid('intro-skip').click();
}
await see('screen-welcome');
if (want('welcome')) bad += await auditScreen('welcome');

// Sign-in from Welcome, and its back button must actually go back.
await page.getByLabel('Sign in').first().click();
await see('screen-signin');
if (want('signin')) bad += await auditScreen('signin');
await tid('back').click();
try {
  await see('screen-welcome', 3000);
  console.log('ok    signin back button returns to welcome');
} catch {
  console.log('FAIL  signin back button does nothing');
  bad++;
  await page.goBack().catch(() => {});
  await page.goto(BASE, { waitUntil: 'networkidle' });
}

// The planner, every step.
await tid('make-plan').click();
await see('screen-planner');
for (let s = 0; s < 12; s++) {
  if (want('planner')) bad += await auditScreen(`planner step ${s + 1}`);
  if (await tid('planner-build').isVisible().catch(() => false)) break;
  const next = tid('planner-next');
  if (!(await next.isVisible().catch(() => false))) break;
  await next.click();
  await page.waitForTimeout(350);
}
await tid('planner-build').click();
await see('screen-week', 40_000);
if (want('week')) bad += await auditScreen('week');

// The week wrap-up, reached from the Today card.
await tid('open-wrap').click();
await see('screen-wrap');
if (want('wrap')) bad += await auditScreen('wrap');
await tid('back').click();
await see('screen-week');

for (const [tab, screen] of [
  ['shop', 'screen-grocery'],
  ['chat', 'screen-chat'],
  ['pantry', 'screen-pantry'],
  ['me', 'screen-profile'],
]) {
  await tid(`tab-${tab}`).click();
  await see(screen).catch(() => {});
  if (want(tab)) bad += await auditScreen(tab);
}

if (errors.length) {
  console.log('page errors:\n  ' + errors.join('\n  '));
  bad++;
}
await browser.close();
console.log(bad ? `\n${bad} problem(s)` : '\nevery control is reachable');
process.exit(bad ? 1 : 0);
