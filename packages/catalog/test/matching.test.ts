/**
 * Material matching: takeoff quantities → products, packs and prices, with approval.
 * Products, offers and prices are SYNTHETIC; the arithmetic is checked by hand in comments.
 */
import { describe, expect, it } from 'vitest';
import {
  categoriesFor,
  ITEM_CATEGORIES,
  matchItem,
  matchItems,
  possibleSavingCents,
  PRICE_SOURCES,
  type Candidate,
  type CategoryPath,
  type MatchContext,
} from '../src/index.js';
import { NOW, obs, offer, product, ver } from './fixtures.js';

// gypsum board: one sheet covers 32 sf (4×8); two suppliers
const board = product({
  id: 'gb',
  category: 'envelope/drywall',
  manufacturer: 'Synthetic Gypsum',
  name: '1/2 in board 4x8',
  model: 'G-48',
});
const sheet = (id: string, supplierId: string, extra = {}) =>
  offer({
    id,
    productId: 'gb',
    supplierId,
    supplierSku: id.toUpperCase(),
    sellUnit: { unit: 'ea', coverage: { value: 32, unit: 'sf' }, verification: ver() },
    ...extra,
  });
const oA = sheet('oa', 'sA');
const oB = sheet('ob', 'sB');
const noCover = offer({ id: 'oc', productId: 'gb', supplierId: 'sC', sellUnit: { unit: 'ea' } }); // ea without coverage → cannot convert sf
const pA = obs({ id: 'pa', offerId: 'oa', packPriceCents: 1_500 });
const pB = obs({ id: 'pb', offerId: 'ob', packPriceCents: 1_400 });
const qB = obs({
  id: 'qb',
  offerId: 'ob',
  basis: 'quote',
  source: { kind: 'supplier-quote', ref: 'Synthetic quote' },
  expiresAt: '2027-01-01T00:00:00Z',
  packPriceCents: 1_450,
});

const byCat = (list: Candidate[]) => (c: CategoryPath) => list.filter((x) => x.product.category === c);
const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
  candidates: byCat([
    { product: board, offer: oA },
    { product: board, offer: oB },
    { product: board, offer: noCover },
  ]),
  prices: [pA, pB],
  now: NOW,
  priceOpts: { priorities: PRICE_SOURCES },
  ...over,
});
const drywall = { itemKey: 'drywall.gypsum-board', label: 'Gypsum board', unit: 'sf' as const, quantity: 1_500 };

describe('material matching', () => {
  it('every built-in takeoff item has a category or a stated reason', () => {
    for (const [k, v] of Object.entries(ITEM_CATEGORIES)) {
      const c = categoriesFor(k);
      if (Array.isArray(v)) expect('categories' in c && c.categories.length).toBeTruthy();
      else expect('none' in c && c.none.length > 10).toBe(true);
    }
    expect(categoriesFor('custom.thing')).toMatchObject({ none: expect.stringMatching(/No product category/) });
    expect(categoriesFor('container.40hc')).toEqual({ categories: ['containers/iso', 'containers/modified'] });
    expect(categoriesFor('container.skin-walls')).toMatchObject({ none: expect.stringMatching(/measurement/) });
    expect(categoriesFor('opening.door-exterior')).toMatchObject({
      none: expect.stringMatching(/one opening at a time/),
    });
  });

  it('1,500 sf of drywall: 47 sheets, cheapest eligible priced offer recommended, nothing approved', () => {
    const r = matchItem(drywall, ctx());
    // 1500 / 32 = 46.875 → 47 sheets; B: 47 × $14.00 = $658.00; A: 47 × $15.00 = $705.00
    expect(r.status).toBe('suggested');
    expect(r.recommended).toMatchObject({ offerId: 'ob', packs: 47, packPriceCents: 1_400, extendedCents: 65_800 });
    expect(r.options.map((o) => o.offerId)).toEqual(['ob', 'oa', 'oc']);
    expect(r.options[2]).toMatchObject({ extendedCents: null, packs: null });
    expect(r.options[2]!.gaps.join(' ')).toMatch(/cannot convert/);
    expect(r.approved).toBeNull();
    expect(r.candidates).toBe(3);
  });

  it('preferred suppliers are recommended first when they have a usable price', () => {
    expect(matchItem(drywall, ctx({ preferredSuppliers: new Set(['sA']) })).recommended?.offerId).toBe('oa');
    expect(matchItem(drywall, ctx({ preferredSuppliers: new Set(['sC']) })).recommended?.offerId).toBe('ob'); // sC cannot convert units
  });

  it('prices follow the price-source priority', () => {
    // B has a file price $14.00 and a quote $14.50; default order: the quote → 47 × 14.50 = $681.50
    const r = matchItem(drywall, ctx({ prices: [pA, pB, qB] }));
    expect(r.options.find((o) => o.offerId === 'ob')).toMatchObject({ packPriceCents: 1_450, extendedCents: 68_150 });
    expect(r.options.find((o) => o.offerId === 'ob')!.price).toMatchObject({ source: 'quote', rank: 1 });
    const f = matchItem(drywall, ctx({ prices: [pA, pB, qB], priceOpts: { priorities: ['price-file'] } }));
    expect(f.options.find((o) => o.offerId === 'ob')).toMatchObject({ packPriceCents: 1_400, extendedCents: 65_800 });
  });

  it('an approved product is used as is, even when another is cheaper', () => {
    const r = matchItem(drywall, ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' } } }));
    expect(r.status).toBe('approved');
    expect(r.approved).toMatchObject({ offerId: 'oa', extendedCents: 70_500 });
    expect(r.recommended?.offerId).toBe('ob'); // shown as a possible saving, never swapped in
    expect(possibleSavingCents(r)).toBe(4_700); // 70500 − 65800
    expect(matchItems([drywall], ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' } } })).summary).toMatchObject({ withLowerPrice: 1, possibleSavingsCents: 4_700 });
  });

  it('an approved product that lost its price or offer stays approved with the problem shown', () => {
    const noPrice = matchItem(
      drywall,
      ctx({ prices: [pB], approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'oa' } } }),
    );
    expect(noPrice.status).toBe('approved-problem');
    expect(noPrice.approved).toMatchObject({ offerId: 'oa', extendedCents: null });
    expect(noPrice.approvedProblem).toMatch(/No price/);
    const gone = matchItem(drywall, ctx({ approved: { 'drywall.gypsum-board': { productId: 'gb', offerId: 'zz' } } }));
    expect(gone).toMatchObject({ status: 'approved-problem', approved: null });
    expect(gone.approvedProblem).toMatch(/no longer available/);
  });

  it('engineering, labour and unknown items are not matched; custom approvals still work', () => {
    expect(matchItem({ itemKey: 'steel.removal-beam', label: 'Beam', unit: 'lf', quantity: 20 }, ctx()).status).toBe(
      'not-matchable',
    );
    expect(matchItem({ ...drywall, confidence: 'preliminary-engineering' }, ctx()).status).toBe('engineering');
    const custom = matchItem(
      { itemKey: 'custom.wall-board', label: 'Custom board', unit: 'sf', quantity: 64 },
      ctx({
        approved: { 'custom.wall-board': { productId: 'gb', offerId: 'oa' } },
        offerCandidate: (id) => (id === 'oa' ? { product: board, offer: oA } : undefined),
      }),
    );
    expect(custom).toMatchObject({ status: 'approved', approved: { offerId: 'oa', packs: 2, extendedCents: 3_000 } }); // 64/32 = 2 × $15
  });

  it('no candidates and no priced candidates are reported, never priced at zero', () => {
    expect(matchItem({ itemKey: 'paint.interior', label: 'Paint', unit: 'sf', quantity: 800 }, ctx()).status).toBe(
      'no-candidates',
    );
    const r = matchItem(drywall, ctx({ prices: [] }));
    expect(r.status).toBe('no-priced-candidate');
    expect(r.recommended).toBeNull();
    expect(r.options.every((o) => o.extendedCents === null)).toBe(true);
  });

  it('test data and real data are never mixed', () => {
    const real = { ...oA, id: 'or' };
    delete (real as { synthetic?: true }).synthetic;
    const r = matchItem(drywall, ctx({ candidates: () => [{ product: board, offer: real }] }));
    expect(r).toMatchObject({ status: 'no-candidates', candidates: 0 });
  });

  it('the summary totals approved priced lines only', () => {
    const { summary } = matchItems(
      [
        drywall,
        { itemKey: 'custom.x', label: 'x', unit: 'ea', quantity: 1 },
        { itemKey: 'paint.interior', label: 'Paint', unit: 'sf', quantity: 10 },
        { itemKey: 'trim.casing', label: 'Casing', unit: 'lf', quantity: 10 },
      ],
      ctx({
        prices: [pA, pB, qB],
        approved: {
          'drywall.gypsum-board': { productId: 'gb', offerId: 'ob' },
          'trim.casing': { productId: 'gb', offerId: 'oc' },
        },
      }),
    );
    expect(summary).toMatchObject({
      items: 4,
      approved: 2,
      priced: 1,
      approvedUnpriced: 1,
      suggested: 0,
      unmatched: 1,
      notMatchable: 1,
      approvedTotalCents: 68_150,
      sourceMix: { quote: 1 },
    });
    expect(matchItems([drywall], ctx()).summary.approvedTotalCents).toBeNull();
  });
});
