/**
 * Draws the app icon, Android adaptive icon layers, splash image and favicon
 * from vector source, then renders them to PNG with Playwright's Chromium.
 *
 *   node scripts/brand-assets.mjs
 *
 * Tiffin Buddy here is a straight port of <MascotArt mood="wave"> from
 * src/components/illustrations/Mascot/Mascot.tsx, so the icon and the in-app
 * character always match. If Buddy is redrawn there, update mascot() below.
 * The SVG sources are also written to assets/brand/ for design tools.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => join(root, 'assets', f);

const C = {
  ink: '#011627',
  paper: '#FDFFFC',
  white: '#FFFFFF',
  red: '#E71D36',
  redDark: '#B8132A',
  amber: '#FF9F1C',
  amberDark: '#B86A06',
  amberSoft: '#FFEACB',
  steelLine: '#C9CED3',
};

/** Tiffin Buddy waving, in his 120×150 drawing box. `id` keeps gradient ids unique. */
function mascot(id = 'tb') {
  const rim = (y) => `<rect x="25" y="${y - 3.5}" width="70" height="7" rx="3.5" fill="url(#${id}-rim)" stroke="${C.ink}" stroke-width="2"/>`;
  const eye = (cx, cy) => `<ellipse cx="${cx}" cy="${cy}" rx="3.4" ry="4.2" fill="${C.ink}"/><circle cx="${cx + 1.2}" cy="${cy - 1.6}" r="1.3" fill="${C.white}"/>`;
  const glove = (x, y) => `
    <circle cx="${x}" cy="${y}" r="6.2" fill="${C.white}" stroke="${C.ink}" stroke-width="1.8"/>
    <path d="M${x - 2.2} ${y - 5} L ${x - 2.2} ${y - 1.4} M${x + 1.6} ${y - 5.4} L ${x + 1.6} ${y - 1.6}" stroke="${C.ink}" stroke-width="1.1" stroke-linecap="round"/>
    <ellipse cx="${x - 5.4}" cy="${y + 1}" rx="2.4" ry="1.8" fill="${C.white}" stroke="${C.ink}" stroke-width="1.4"/>`;
  const arm = (d, [x, y]) => `<path d="${d}" stroke="${C.ink}" stroke-width="3.6" fill="none" stroke-linecap="round"/>${glove(x, y)}`;
  const handle = 'M42 40 L 42 16 Q 42 10, 48 10 L 72 10 Q 78 10, 78 16 L 78 40';
  return `
  <defs>
    <linearGradient id="${id}-steel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8E979F"/><stop offset="0.16" stop-color="#E9ECEE"/><stop offset="0.38" stop-color="#C2C8CD"/>
      <stop offset="0.58" stop-color="#F5F7F8"/><stop offset="0.82" stop-color="#B4BBC1"/><stop offset="1" stop-color="#7F8890"/>
    </linearGradient>
    <linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7F8890"/><stop offset="0.3" stop-color="#F5F7F8"/><stop offset="0.7" stop-color="#C7CDD2"/><stop offset="1" stop-color="#7F8890"/>
    </linearGradient>
    <pattern id="${id}-gingham" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
      <rect width="6" height="6" fill="${C.white}"/>
      <rect width="3" height="6" fill="${C.red}" opacity="0.6"/>
      <rect width="6" height="3" fill="${C.red}" opacity="0.6"/>
    </pattern>
  </defs>
  <ellipse cx="60" cy="145" rx="28" ry="3" fill="${C.ink}" opacity="0.12"/>
  <path d="M49 125 L 46 136 M71 125 L 74 136" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
  <path d="M37 140 Q 37 133, 45 133 L 49 133 Q 54 133, 54 138 L 54 141 L 37 141 Z" fill="${C.red}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M37 140 Q 37 136, 41.5 135 L 41.5 141 Z" fill="${C.white}"/>
  <rect x="36" y="140" width="19" height="3.6" rx="1.8" fill="${C.white}" stroke="${C.ink}" stroke-width="1.4"/>
  <path d="M66 138 Q 66 133, 71 133 L 75 133 Q 83 133, 83 140 L 83 141 L 66 141 Z" fill="${C.red}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M83 140 Q 83 136, 78.5 135 L 78.5 141 Z" fill="${C.white}"/>
  <rect x="65" y="140" width="19" height="3.6" rx="1.8" fill="${C.white}" stroke="${C.ink}" stroke-width="1.4"/>
  <path d="${handle}" stroke="${C.ink}" stroke-width="7" fill="none" stroke-linejoin="round"/>
  <path d="${handle}" stroke="${C.steelLine}" stroke-width="3.6" fill="none" stroke-linejoin="round"/>
  <rect x="50" y="7" width="20" height="6" rx="3" fill="${C.amberDark}" stroke="${C.ink}" stroke-width="1.6"/>
  <path d="M31 40 C 31 29, 89 29, 89 40 Z" fill="url(#${id}-steel)" stroke="${C.ink}" stroke-width="2"/>
  <rect x="28.5" y="38" width="63" height="88" rx="12" fill="url(#${id}-steel)" stroke="${C.ink}" stroke-width="2.4"/>
  <rect x="35" y="46" width="4.5" height="74" rx="2" fill="${C.white}" opacity="0.55"/>
  ${rim(40)}${rim(75)}${rim(103)}
  ${eye(51, 55)}${eye(69, 55)}
  <ellipse cx="42.5" cy="62.5" rx="4.2" ry="2.6" fill="${C.red}" opacity="0.38"/>
  <ellipse cx="77.5" cy="62.5" rx="4.2" ry="2.6" fill="${C.red}" opacity="0.38"/>
  <path d="M53 62 Q 60 72, 67 62 Z" fill="${C.ink}" stroke="${C.ink}" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M56.4 66.6 Q 60 70, 63.6 66.6 Q 60 64.8, 56.4 66.6 Z" fill="${C.red}"/>
  <path d="M27.5 106 Q 60 115, 92.5 106 L 92.5 116 Q 60 125, 27.5 116 Z" fill="url(#${id}-gingham)" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M26 109 L 12 101 L 16 115 Z" fill="url(#${id}-gingham)" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M26 113 L 14 123 L 24 124 Z" fill="url(#${id}-gingham)" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>
  <circle cx="27" cy="111" r="4.8" fill="${C.red}" stroke="${C.ink}" stroke-width="1.6"/>
  ${arm('M31 84 C 24 90, 22 100, 24 106', [24, 108])}
  ${arm('M89 82 C 98 74, 104 62, 102 50', [102, 47])}`;
}

/** Buddy placed so his 120×150 box is `h` tall and centred on (cx, cy). */
const placeMascot = (cx, cy, h, id) => {
  const s = h / 150;
  return `<g transform="translate(${cx - 60 * s} ${cy - 75 * s}) scale(${s})">${mascot(id)}</g>`;
};

/** The three amber "sparkle" strokes from the design language. */
const sparkle = (x, y, s, color, rot = 0) => `
  <g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" stroke="${color}" stroke-width="2.8" stroke-linecap="round" fill="none">
    <path d="M5 9 L 9 2"/><path d="M9 13 L 17 8"/><path d="M9 19 L 18 19"/>
  </g>`;

const svg = (body, size = 1024) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${body}</svg>`;

const redField = `
  <defs>
    <radialGradient id="bg" cx="0.3" cy="0.2" r="1">
      <stop offset="0" stop-color="#F23A50"/><stop offset="0.6" stop-color="${C.red}"/><stop offset="1" stop-color="#C9152C"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>`;

/** Amber "plate" with a soft inner ring, the warm sun Buddy stands in front of. */
const plate = (cx, cy, r) => `
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.amber}"/>
  <circle cx="${cx}" cy="${cy}" r="${r * 0.86}" fill="none" stroke="#FFB84D" stroke-width="${r * 0.035}"/>`;

const ASSETS = {
  // iOS + store icon: full bleed, no transparency.
  'icon.png': svg(`${redField}${plate(512, 530, 360)}${sparkle(150, 150, 7, C.amberSoft, -10)}${placeMascot(512, 520, 780, 'i')}`),
  // Android adaptive icon: background layer, then Buddy kept inside the 66% safe circle.
  'android-icon-background.png': svg(`${redField}${plate(512, 512, 300)}`),
  'android-icon-foreground.png': svg(placeMascot(512, 506, 620, 'f')),
  // Android 13 themed icon: a single-colour tiffin silhouette (the system tints it).
  'android-icon-monochrome.png': svg(`
    <g transform="translate(512 512) scale(13) translate(-16 -16)" fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 7 C 10 2, 22 2, 22 7" stroke-width="2.2"/>
      <rect x="6" y="7" width="20" height="6.5" rx="2" fill="#FFFFFF" stroke-width="1.6"/>
      <rect x="6" y="14.5" width="20" height="6.5" rx="2" stroke-width="2"/>
      <rect x="6" y="22" width="20" height="6.5" rx="2" fill="#FFFFFF" stroke-width="1.6"/>
    </g>`),
  // Splash: Buddy on the amber plate, transparent around it (the splash background is Porcelain).
  'splash-icon.png': svg(`${plate(512, 512, 300)}${sparkle(170, 170, 4.6, C.amber, -6)}${placeMascot(512, 500, 600, 's')}`),
};

/** Browser-tab art: at 16–32 px the full body is a speck, so crop in on Buddy's face. */
const tabArt = (id) => `
  <defs><clipPath id="${id}-sq"><rect width="1024" height="1024" rx="230"/></clipPath></defs>
  <g clip-path="url(#${id}-sq)">${redField}${plate(512, 560, 430)}${placeMascot(512, 800, 1500, id)}</g>`;
const fullIcon = ASSETS['icon.png'];

/** Web: favicons, home-screen icons and the PWA manifest icons, served from public/. */
const WEB = {
  'assets/favicon.png': [svg(tabArt('w')), 48], // Expo turns this into favicon.ico
  'public/favicon-32.png': [svg(tabArt('w')), 32],
  'public/favicon.svg': [svg(tabArt('w')), 0], // written as-is, scales to any tab size
  'public/apple-touch-icon.png': [fullIcon, 180],
  'public/icon-192.png': [fullIcon, 192],
  'public/icon-512.png': [fullIcon, 512],
};

await mkdir(out('brand'), { recursive: true });
await mkdir(join(root, 'public'), { recursive: true });
// Falls back to any Chromium already in Playwright's cache if this version's build isn't installed.
async function launch() {
  try {
    return await chromium.launch();
  } catch {
    const { readdir } = await import('node:fs/promises');
    const { homedir } = await import('node:os');
    const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
    const builds = (await readdir(cache)).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const b of builds) {
      const exe = join(cache, b, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing');
      try {
        return await chromium.launch({ executablePath: exe });
      } catch {
        /* try the next one */
      }
    }
    throw new Error('No Chromium found: run `npx playwright install chromium`.');
  }
}
const browser = await launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function render(source, size, path) {
  // Draw at the target size so small icons are rasterised from vector, not downscaled.
  const sized = source.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.locator('svg').screenshot({ path, omitBackground: true });
}
for (const [file, source] of Object.entries(ASSETS)) {
  await writeFile(out(join('brand', file.replace('.png', '.svg'))), source);
  await render(source, 1024, out(file));
  console.log('wrote', file);
}
for (const [file, [source, size]] of Object.entries(WEB)) {
  if (size === 0) await writeFile(join(root, file), source);
  else await render(source, size, join(root, file));
  console.log('wrote', file);
}
await browser.close();
