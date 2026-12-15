/** Delivered cost of approved products per supplier. SYNTHETIC terms and rates; arithmetic in comments. */
import { describe, expect, it } from 'vitest';
import { deliveredCost, deliveryQuoteSchema, matchItems, PRICE_SOURCES, taxRateSchema, type SupplierTerms } from '../src/index.js';
import { NOW, obs, offer, product, ver } from './fixtures.js';

const board = product({ id: 'gb', category: 'envelope/drywall' });
const trim = product({ id: 'tr', category: 'finishes/trim' });
const per = (unit: 'sf' | 'lf', value: number) => ({ unit: 'ea' as const, coverage: { value, unit }, verification: ver() });
const oA = offer({ id: 'oa', productId: 'gb', supplierId: 'sA', sellUnit: per('sf', 32) });
const oB = offer({ id: 'ob', productId: 'tr', supplierId: 'sB', sellUnit: per('lf', 8) });
const prices = [obs({ id: 'pa', offerId: 'oa', packPriceCents: 1_500 }), obs({ id: 'pb', offerId: 'ob', packPriceCents: 900 })];
const ctx = {
  candidates: (c: string) => (c === 'envelope/drywall' ? [{ product: board, offer: oA }] : c === 'finishes/trim' ? [{ product: trim, offer: oB }] : []),
  prices,
  now: NOW,
  priceOpts: { priorities: PRICE_SOURCES },
  approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' }, 'trim.baseboard': { productId: 'tr', offerId: 'ob' } },
};
// board: 1,280 sf / 32 = 40 sheets × $15.00 = $600.00 (supplier A)
// baseboard: 120 lf / 8 = 15 pieces × $9.00 = $135.00 (supplier B)
const items = [
  { itemKey: 'drywall.gypsum-board', label: 'Board', unit: 'sf' as const, quantity: 1_280 },
  { itemKey: 'trim.baseboard', label: 'Baseboard', unit: 'lf' as const, quantity: 120 },
];
const src = { kind: 'user' as const, ref: 'Synthetic terms' };
const delivery = (sid: string, over = {}) => deliveryQuoteSchema.parse({ id: `d-${sid}`, supplierId: sid, feeCents: 7_500, basis: 'user', observedAt: '2026-12-01T00:00:00Z', source: src, synthetic: true, ...over });
const tax = taxRateSchema.parse({ id: 't', jurisdiction: 'Synthetic county', rateBasisPoints: 750, effectiveFrom: '2026-01-01', source: src, synthetic: true }); // 7.5 %
const terms = (a: Partial<SupplierTerms> = {}, b: Partial<SupplierTerms> = {}) =>
  new Map<string, SupplierTerms>([
    ['sA', { supplierId: 'sA', supplierName: 'Supplier A', delivery: delivery('sA'), taxDelivery: true, ...a }],
    ['sB', { supplierId: 'sB', supplierName: 'Supplier B', delivery: delivery('sB', { feeCents: 2_500, leadTimeDays: 3 }), taxDelivery: false, ...b }],
  ]);
const { results } = matchItems(items, ctx);

describe('delivered cost of approved products', () => {
  it('one order per supplier with delivery and tax', () => {
    const d = deliveredCost(results, terms(), tax, NOW);
    // A: 600.00 + 75.00 delivery; tax 7.5 % on 675.00 (delivery taxed) = 50.625 → 50.63; total 725.63
    // B: 135.00 + 25.00 delivery; tax 7.5 % on 135.00 = 10.125 → 10.13 (Math.round of 1012.5 cents); total 170.13
    expect(d.orders.map((o) => [o.supplierName, o.subtotalCents, o.deliveryCents, o.taxCents, o.totalCents])).toEqual([
      ['Supplier A', 60_000, 7_500, 5_063, 72_563],
      ['Supplier B', 13_500, 2_500, 1_013, 17_013],
    ]);
    expect(d).toMatchObject({ subtotalCents: 73_500, deliveryCents: 10_000, taxCents: 6_076, totalCents: 89_576, gaps: [] });
    expect(d.orders[1]!.leadTimeDays).toBe(3);
  });
  it('free delivery over a threshold, and pickup', () => {
    const d = deliveredCost(results, terms({ delivery: delivery('sA', { freeOverCents: 50_000 }) }), tax, NOW);
    expect(d.orders[0]).toMatchObject({ deliveryCents: 0, taxCents: 4_500, totalCents: 64_500 }); // 600 × 7.5 % = 45.00
    const p = deliveredCost(results, terms(), tax, NOW, { pickup: true });
    expect(p).toMatchObject({ deliveryCents: 0, taxCents: 5_513, totalCents: 79_013, pickup: true }); // 45.00 + 10.13
  });
  it('unknown delivery terms or tax leave the total open, never zero', () => {
    const noTerms = deliveredCost(results, terms({}, { delivery: null }), tax, NOW);
    expect(noTerms.orders[1]).toMatchObject({ deliveryCents: null, totalCents: null });
    expect(noTerms.totalCents).toBeNull();
    expect(noTerms.gaps).toContain('Supplier B: no delivery quote on record');
    const noTax = deliveredCost(results, terms(), null, NOW);
    expect(noTax).toMatchObject({ taxCents: null, totalCents: null, subtotalCents: 73_500, deliveryCents: 10_000 });
    expect(noTax.gaps.some((g) => /tax not included/.test(g))).toBe(true);
    const expired = deliveredCost(results, terms({ delivery: delivery('sA', { expiresAt: '2026-12-05T00:00:00Z' }) }), tax, NOW);
    expect(expired.gaps).toContain('Supplier A: the delivery quote has expired');
    const below = deliveredCost(results, terms({}, { delivery: delivery('sB', { minOrderCents: 20_000 }) }), tax, NOW);
    expect(below.gaps.some((g) => /below the supplier's delivery minimum of \$200.00/.test(g))).toBe(true);
  });
  it('approved items without a price or no longer offered keep the total open', () => {
    const unpriced = matchItems(items, { ...ctx, prices: [prices[0]!] }).results;
    const d = deliveredCost(unpriced, terms(), tax, NOW);
    expect(d.orders[1]).toMatchObject({ subtotalCents: null, totalCents: null });
    expect(d.totalCents).toBeNull();
    const gone = matchItems(items, { ...ctx, approved: { ...ctx.approved, 'trim.baseboard': { productId: 'tr', offerId: 'zz' } } }).results;
    const g = deliveredCost(gone, terms(), tax, NOW);
    expect(g).toMatchObject({ unavailable: ['trim.baseboard'], totalCents: null });
    expect(g.orders).toHaveLength(1);
    expect(deliveredCost([], terms(), tax, NOW)).toMatchObject({ orders: [], totalCents: null, subtotalCents: 0 });
  });
});
