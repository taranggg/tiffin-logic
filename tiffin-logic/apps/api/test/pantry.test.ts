import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InMemoryPantryRepository } from '../src/pantry/in-memory-pantry.repository.js';
import { PantryService } from '../src/pantry/pantry.service.js';

const alice = 'user-alice';
const bob = 'user-bob';

function makeService() {
  return new PantryService(new InMemoryPantryRepository());
}

/**
 * The pantry is what stops the planner buying a second kilo of rice. These
 * tests pin the two things that matter: rows are per-person, and only real
 * ingredients from the price table ever get stored.
 */
describe('pantry', () => {
  it('starts empty and saves what you send', async () => {
    const pantry = makeService();
    expect(await pantry.list(alice)).toEqual([]);

    await pantry.replace(alice, { items: [{ ingredient_id: 'rice', qty_g: 1000 }] });
    const rows = await pantry.list(alice);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ingredient_id: 'rice', qty_g: 1000 });
    // Names come from the ingredient table, never from the client.
    expect(rows[0].name).toMatch(/rice/i);
    expect(rows[0].shop_section).toBeTruthy();
  });

  it('replaces rather than accumulates — the app sends what the screen shows', async () => {
    const pantry = makeService();
    await pantry.replace(alice, {
      items: [
        { ingredient_id: 'rice', qty_g: 1000 },
        { ingredient_id: 'onion', qty_g: 500 },
      ],
    });
    await pantry.replace(alice, { items: [{ ingredient_id: 'rice', qty_g: 250 }] });

    const rows = await pantry.list(alice);
    expect(rows.map((r) => r.ingredient_id)).toEqual(['rice']);
    expect(rows[0].qty_g).toBe(250);
  });

  it('is scoped to one person', async () => {
    const pantry = makeService();
    await pantry.replace(alice, { items: [{ ingredient_id: 'rice', qty_g: 1000 }] });
    expect(await pantry.list(bob)).toEqual([]);
  });

  it('drops zero grams instead of storing an empty row', async () => {
    const pantry = makeService();
    await pantry.replace(alice, {
      items: [
        { ingredient_id: 'rice', qty_g: 0 },
        { ingredient_id: 'onion', qty_g: 300 },
      ],
    });
    expect((await pantry.list(alice)).map((r) => r.ingredient_id)).toEqual(['onion']);
  });

  it('refuses ingredients that are not in the price table', async () => {
    const pantry = makeService();
    await expect(
      pantry.replace(alice, { items: [{ ingredient_id: 'unicorn_tears', qty_g: 100 }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('removes one item and reports an unknown removal', async () => {
    const pantry = makeService();
    await pantry.replace(alice, { items: [{ ingredient_id: 'rice', qty_g: 1000 }] });

    await pantry.remove(alice, 'rice');
    expect(await pantry.list(alice)).toEqual([]);
    await expect(pantry.remove(alice, 'rice')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reads free text into real ingredients, and says what it did not understand', () => {
    const pantry = makeService();
    const parsed = pantry.parse('1 kg rice, paneer, and some unicorn tears');

    const ids = parsed.matched.map((m) => m.ingredient_id);
    expect(ids).toContain('rice');
    expect(ids).toContain('paneer');
    // Nothing invented: everything matched exists in the table.
    for (const match of parsed.matched) expect(match.name).toBeTruthy();
    expect(parsed.unmatched).toContain('unicorn');
  });
});
