/** Frozen estimate and price check (directive §12). SYNTHETIC lines; arithmetic in comments. */
import { describe, expect, it } from 'vitest';
import { compareWithFrozen, freezeEstimate, matchItems, PRICE_SOURCES, type FrozenEstimate, type FrozenLine } from '../src/index.js';
import { NOW, obs, offer, product, ver } from './fixtures.js';

const line = (itemKey: string, over: Partial<FrozenLine> = {}): FrozenLine => ({
  itemKey, label: itemKey, productId: 'p', offerId: 'o', productName: 'P', quantity: 10, unit: 'sf', packs: 10, sellUnit: 'ea', packPriceCents: 100, extendedCents: 1_000, ...over,
});
const est = (lines: FrozenLine[], at = '2026-12-01T00:00:00.000Z'): FrozenEstimate => {
  const priced = lines.filter((l) => l.extendedCents !== null);
  return { frozenAt: at, totalCents: priced.length ? priced.reduce((s, l) => s + l.extendedCents!, 0) : null, lines: Object.fromEntries(lines.map((l) => [l.itemKey, l])) };
};

describe('compare with the frozen estimate', () => {
  it('classifies every line and totals only lines priced both times', () => {
    const before = est([
      line('same'),
      line('up'),
      line('down'),
      line('gone-price'),
      line('got-price', { packPriceCents: null, extendedCents: null }),
      line('never', { packPriceCents: null, extendedCents: null }),
      line('swap'),
      line('qty'),
      line('removed'),
    ]);
    const after = est([
      line('same'),
      line('up', { packPriceCents: 110, extendedCents: 1_100 }), // +$1.00
      line('down', { packPriceCents: 90, extendedCents: 900 }), // −$1.00
      line('gone-price', { packPriceCents: null, extendedCents: null }),
      line('got-price'),
      line('never', { packPriceCents: null, extendedCents: null }),
      line('swap', { offerId: 'o2', packPriceCents: 80, extendedCents: 800 }), // −$2.00
      line('qty', { quantity: 20, packs: 20, extendedCents: 2_000 }), // +$10.00
      line('added'),
    ]);
    const c = compareWithFrozen(before, after);
    const by = Object.fromEntries(c.lines.map((l) => [l.itemKey, l.change]));
    expect(by).toEqual({ same: 'unchanged', up: 'up', down: 'down', 'gone-price': 'now-missing', 'got-price': 'now-priced', never: 'still-missing', swap: 'product', qty: 'quantity', removed: 'removed', added: 'new' });
    expect(c.lines.find((l) => l.itemKey === 'up')).toMatchObject({ deltaCents: 100, packDeltaCents: 10 });
    expect(c.lines.find((l) => l.itemKey === 'swap')).toMatchObject({ deltaCents: -200, packDeltaCents: null });
    // 100 − 100 − 200 + 1000 = 800
    expect(c.summary).toMatchObject({ compared: 10, unchanged: 1, up: 1, down: 1, changed: 2, missing: 2, newlyPriced: 1, added: 1, removed: 1, deltaCents: 800 });
    // before: same, up, down, gone-price, swap, qty, removed = 7 × 1000; after: 1000+1100+900+1000+800+2000+1000
    expect(c.summary.beforeCents).toBe(7_000);
    expect(c.summary.afterCents).toBe(7_800);
  });
  it('a missing price is never filled from the frozen one', () => {
    const c = compareWithFrozen(est([line('a')]), est([line('a', { extendedCents: null, packPriceCents: null })]));
    expect(c.summary).toMatchObject({ afterCents: null, deltaCents: 0, missing: 1 });
  });
});

describe('freezeEstimate', () => {
  it('freezes approved lines only, with their price evidence', () => {
    const board = product({ id: 'gb', category: 'envelope/drywall' });
    const o = offer({ id: 'oa', productId: 'gb', sellUnit: { unit: 'ea', coverage: { value: 32, unit: 'sf' }, verification: ver() } });
    const ctx = { candidates: () => [{ product: board, offer: o }], prices: [obs({ id: 'pa', offerId: 'oa', packPriceCents: 1_500 })], now: NOW, priceOpts: { priorities: PRICE_SOURCES } };
    const items = [
      { itemKey: 'drywall.gypsum-board', label: 'Board', unit: 'sf' as const, quantity: 64 },
      { itemKey: 'insulation.rigid-board', label: 'Rigid', unit: 'sf' as const, quantity: 64 },
    ];
    const { results } = matchItems(items, { ...ctx, approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' } } });
    const f = freezeEstimate(results, NOW, '32246');
    expect(Object.keys(f.lines)).toEqual(['drywall.gypsum-board']); // the suggestion for rigid board is not frozen
    expect(f.lines['drywall.gypsum-board']).toMatchObject({ packs: 2, packPriceCents: 1_500, extendedCents: 3_000, priceSource: 'price-file', observationId: 'pa', observedAt: '2026-12-01T00:00:00Z' });
    expect(f).toMatchObject({ zip: '32246', totalCents: 3_000, frozenAt: NOW.toISOString() });
    expect(freezeEstimate([], NOW).totalCents).toBeNull();
  });
});
