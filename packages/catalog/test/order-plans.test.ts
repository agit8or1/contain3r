/** One supplier or several. SYNTHETIC products, prices, terms and rate; arithmetic in comments. */
import { describe, expect, it } from 'vitest';
import { deliveryQuoteSchema, matchItems, orderPlans, PRICE_SOURCES, taxRateSchema, type SupplierTerms } from '../src/index.js';
import { NOW, obs, offer, product, ver } from './fixtures.js';

const board = product({ id: 'gb', category: 'envelope/drywall' });
const trim = product({ id: 'tr', category: 'finishes/trim' });
const trim2 = product({ id: 'tr2', category: 'finishes/trim' });
const per = (unit: 'sf' | 'lf', value: number) => ({ unit: 'ea' as const, coverage: { value, unit }, verification: ver() });
const offers = [
  offer({ id: 'oa', productId: 'gb', supplierId: 'sA', sellUnit: per('sf', 32) }),
  offer({ id: 'ob', productId: 'gb', supplierId: 'sB', sellUnit: per('sf', 32) }),
  offer({ id: 'ta', productId: 'tr2', supplierId: 'sA', sellUnit: per('lf', 8) }),
  offer({ id: 'tb', productId: 'tr', supplierId: 'sB', sellUnit: per('lf', 8) }),
];
const items = [
  { itemKey: 'drywall.gypsum-board', label: 'Board', unit: 'sf' as const, quantity: 1_280 }, // 40 sheets
  { itemKey: 'trim.baseboard', label: 'Baseboard', unit: 'lf' as const, quantity: 120 }, // 15 pieces
];
const src = { kind: 'user' as const, ref: 'Synthetic terms' };
const tax = taxRateSchema.parse({ id: 't', jurisdiction: 'Synthetic county', rateBasisPoints: 1000, effectiveFrom: '2026-01-01', source: src, synthetic: true });
const supplier = (id: string, feeCents: number | null): [string, SupplierTerms] => [id, { supplierId: id, supplierName: id, taxDelivery: false, delivery: feeCents === null ? null : deliveryQuoteSchema.parse({ id: `d-${id}`, supplierId: id, feeCents, basis: 'user', observedAt: '2026-12-01T00:00:00Z', source: src, synthetic: true }) }];
const results = (limit = 5, without: string[] = []) =>
  matchItems(items, {
    limit,
    candidates: (c: string) => offers.filter((o) => !without.includes(o.id)).map((o) => ({ offer: o, product: [board, trim, trim2].find((p) => p.id === o.productId)! })).filter((x) => x.product.category === c),
    // board: A $15.00, B $16.00; trim: A $12.00 (other product), B $9.00
    prices: [['oa', 1_500], ['ob', 1_600], ['ta', 1_200], ['tb', 900]].map(([id, c]) => obs({ id: `p${id}`, offerId: id as string, packPriceCents: c as number })),
    now: NOW,
    priceOpts: { priorities: PRICE_SOURCES },
    approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' }, 'trim.baseboard': { productId: 'tr', offerId: 'tb' } },
  }).results;
const plans = (a: number | null, b: number | null, r = results(), opts = {}) => orderPlans(r, new Map([supplier('sA', a), supplier('sB', b)]), tax, NOW, opts);

describe('one supplier or several', () => {
  it('a second delivery can cost more than the lower prices save', () => {
    const p = plans(7_500, 7_500);
    // approved: 600 + 135 = 735, delivery 150, tax 73.50 → 958.50
    // all B: 640 + 135 = 775, delivery 75, tax 77.50 → 927.50; all A: 600 + 180 = 780, 75, 78 → 933.00
    expect(p.map((x) => [x.id, x.cost.totalCents, x.savesCents])).toEqual([['approved', 95_850, null], ['one:sB', 92_750, 3_100], ['one:sA', 93_300, 2_550]]);
    expect(p[1]!.otherProducts).toEqual([]);
    expect(p[2]!.otherProducts).toEqual(['trim.baseboard']);
  });
  it('with cheap delivery the split stays the cheapest, and it is the approved one: not shown twice', () => {
    const p = plans(500, 500);
    expect(p.map((x) => x.id)).toEqual(['approved', 'one:sB', 'one:sA']);
    expect(p.slice(1).every((x) => x.savesCents! < 0)).toBe(true);
  });
  it('unknown delivery terms leave a plan open, never free', () => {
    const b = plans(7_500, null).find((x) => x.id === 'one:sB')!;
    expect(b.cost.totalCents).toBeNull();
    expect(b.savesCents).toBeNull();
  });
  it('pickup has no delivery charge', () => expect(plans(null, null, results(), { pickup: true })[0]!.cost.totalCents).toBe(80_850)); // 735 × 1.1
  it('a supplier without one of the items says so and has no total', () => {
    const a = plans(7_500, 7_500, results(5, ['ta'])).find((x) => x.id === 'one:sA')!;
    expect(a.uncovered).toEqual(['trim.baseboard']);
    expect(a.cost.totalCents).toBeNull();
  });
  it('a supplier beyond the short list is still compared', () => {
    const r = results(1);
    expect(r[0]!.options).toHaveLength(1);
    expect(plans(7_500, 7_500, r).map((x) => x.id)).toEqual(['approved', 'one:sB', 'one:sA']);
  });
  it('nothing approved, nothing compared; same input, same answer', () => {
    expect(orderPlans([], new Map(), tax, NOW)).toEqual([]);
    expect(plans(7_500, 7_500)).toEqual(plans(7_500, 7_500));
  });
});
