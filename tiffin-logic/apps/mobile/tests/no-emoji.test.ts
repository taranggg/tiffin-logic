import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Design rule: the app speaks in icons, never emoji. This guard fails the
 * build if an emoji (or an arrow glyph that some phones render as one) slips
 * into any screen, component or copy file.
 */
const ROOT = join(__dirname, '..');
const BANNED = /[\p{Extended_Pictographic}←-⇿✀-➿️]/u;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|json)$/.test(name) ? [path] : [];
  });
}

describe('no emoji in the UI', () => {
  const sources = [...files(join(ROOT, 'src')), join(ROOT, 'index.ts')];

  it('scans a real set of files', () => {
    expect(sources.length).toBeGreaterThan(20);
  });

  it.each(sources.map((f) => [relative(ROOT, f), f]))('%s', (_name, file) => {
    // Comments are for developers (and use arrows freely); only shipped text counts.
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    const offending = code
      .split('\n')
      .map((line) => line.replace(/(^|[^:'"`])\/\/.*$/, '$1'))
      .map((line, i) => ({ line: i + 1, text: line }))
      .filter(({ text }) => BANNED.test(text));
    expect(offending).toEqual([]);
  });
});
