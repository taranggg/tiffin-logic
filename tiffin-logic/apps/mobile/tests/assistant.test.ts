import { describe, expect, it } from 'vitest';
import type { ExtraGroceryItem } from '../src/api';
import {
  applyBought,
  extrasSection,
  friendly,
  groceryShareText,
  lockedFeature,
  mergeExtras,
  removeExtrasByName,
  speakable,
} from '../src/logic';

const sugar: ExtraGroceryItem = {
  id: 'x-sugar',
  ingredient_id: 'sugar',
  name: 'Sugar',
  shop_section: 'Staples & Grains',
  qty_to_buy_g: 2000,
  packs: 2,
  pack_size_g: 1000,
  cost_inr: 96,
};
const soap: ExtraGroceryItem = {
  id: 'x-custom-dish-soap',
  ingredient_id: null,
  name: 'Dish Soap',
  shop_section: 'Other',
  qty_to_buy_g: 0,
  packs: 1,
  pack_size_g: 0,
  cost_inr: null,
};

describe('shopping-list extras', () => {
  it('adding the same item again replaces it instead of doubling it', () => {
    const merged = mergeExtras([sugar], [{ ...sugar, qty_to_buy_g: 1000, cost_inr: 48 }, soap]);
    expect(merged).toHaveLength(2);
    expect(merged.find((x) => x.id === 'x-sugar')?.qty_to_buy_g).toBe(1000);
  });

  it('removes by spoken name, singular or plural', () => {
    const { kept, removed } = removeExtrasByName([sugar, soap], ['dish soaps']);
    expect(removed.map((x) => x.id)).toEqual(['x-custom-dish-soap']);
    expect(kept.map((x) => x.id)).toEqual(['x-sugar']);
  });

  it('becomes one list section; unpriced items count as nothing, never a guess', () => {
    const section = extrasSection([sugar, soap]);
    expect(section?.subtotal).toBe(96);
    expect(section?.items.find((i) => i.name === 'Dish Soap')).toMatchObject({ unpriced: true, extra: true });
    expect(extrasSection([])).toBeNull();
  });

  it('shares unpriced extras without a fake weight or price', () => {
    const text = groceryShareText(
      [extrasSection([soap])!],
      7,
      (g) => `${g} g`,
      (n) => `Rs ${n}`,
    );
    expect(text).toContain('- Dish Soap\n');
  });
});

describe('ticks from the assistant', () => {
  const keys = ['onion', 'tomato', 'x-sugar'];
  it('ticks the plan item and its extra; ignores ids not on the list', () => {
    expect(applyBought({}, ['onion', 'sugar', 'paneer'], true, keys)).toEqual({ onion: true, 'x-sugar': true });
  });
  it('"untick everything" clears every key on the list', () => {
    expect(applyBought({ onion: true, tomato: true }, 'all', false, keys)).toEqual({});
  });
});

describe('Plus locks', () => {
  it('reads the locked feature from a 402', () => {
    expect(lockedFeature({ status: 402, feature: 'household' })).toBe('household');
    expect(lockedFeature({ status: 402 })).toBe('ai_more');
    expect(lockedFeature({ status: 404 })).toBeNull();
  });
  it('a 402 is explained as Plus, not as an error', () => {
    const f = friendly({ status: 402, message: 'Family sharing is part of Tiffin Logic Plus.' });
    expect(f.kind).toBe('plus');
    expect(f.retry).toBe(false);
  });
});

describe('spoken replies', () => {
  it('reads rupees as words', () => {
    expect(speakable('The week now comes to ₹1,250 for 21 meals')).toBe(
      'The week now comes to 1250 rupees for 21 meals',
    );
  });
});
