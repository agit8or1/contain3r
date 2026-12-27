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
    // structural members by the section the user entered (MATERIAL-ESTIMATING.md §22)
    expect(categoriesFor('steel.member.hss-4x4x1-4')).toMatchObject({ categories: expect.arrayContaining(['structural/tube']) });
    expect(categoriesFor('steel.plate.pl-1-2')).toEqual({ categories: ['structural/plate'] });
    expect(categoriesFor('steel.structural-weight')).toMatchObject({ none: expect.stringMatching(/measurement/) });
    expect(categoriesFor('weld.container-joining.site')).toMatchObject({ none: expect.stringMatching(/per foot of weld/) });
    expect(categoriesFor('welding.wire')).toEqual({ categories: ['structural/welding'] });
    // door and window units by type, place and size (MATERIAL-ESTIMATING.md §13); older keys have no size
    expect(categoriesFor('opening.door-exterior')).toMatchObject({ none: expect.stringMatching(/no type and size/) });
    expect(categoriesFor('opening.door')).toMatchObject({ none: expect.stringMatching(/no type and size/) });
    expect(categoriesFor('opening.door.exterior.36x80')).toEqual({ categories: ['doors/exterior-entry'] });
    expect(categoriesFor('opening.door.interior.30x80')).toEqual({ categories: ['doors/interior-prehung'] });
    expect(categoriesFor('opening.barn-door.interior.36x80')).toEqual({ categories: ['doors/barn'] });
    expect(categoriesFor('opening.window.36x48')).toMatchObject({ categories: expect.arrayContaining(['windows/single-hung']) });
  });

  it('1,500 sf of drywall: 47 sheets, cheapest eligible priced offer recommended, nothing approved', () => {
    const r = matchItem(drywall, ctx());
    // 1500 / 32 = 46.875 → 47 sheets; B: 47 × $14.00 = $658.00; A: 47 × $15.00 = $705.00
    expect(r.status).toBe('suggested');
    expect(r.recommended).toMatchObject({ offerId: 'ob', packs: 47, purchased: 1_504, overage: 4, packPriceCents: 1_400, extendedCents: 65_800 }); // 47 × 32 = 1504 sf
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

  it('item requirements: only products that meet them are eligible; unknown data never passes', () => {
    const spec = (key: string, value: number, unit?: 'in') => ({ key, value, ...(unit ? { unit } : {}), verification: ver() });
    const fiveEighths = product({ id: 'g58', category: 'envelope/drywall', model: 'G58', specs: [spec('thickness', 0.625, 'in'), spec('fire-rating-minutes', 60)] });
    const half = product({ id: 'g12', category: 'envelope/drywall', model: 'G12', specs: [spec('thickness', 0.5, 'in')] });
    const sheetOf = (id: string, pid: string) => offer({ id, productId: pid, supplierId: 'sA', sellUnit: { unit: 'ea', coverage: { value: 32, unit: 'sf' }, verification: ver() } });
    const o58 = sheetOf('o58', 'g58');
    const o12 = sheetOf('o12', 'g12');
    const c = ctx({
      candidates: () => [
        { product: fiveEighths, offer: o58 },
        { product: half, offer: o12 },
      ],
      prices: [obs({ id: 'p58', offerId: 'o58', packPriceCents: 1_800 }), obs({ id: 'p12', offerId: 'o12', packPriceCents: 1_200 })],
    });
    const req = { ranges: [{ key: 'thickness', min: 0.625, unit: 'in' as const }, { key: 'fire-rating-minutes', min: 60 }], certifications: [], minLevel: 'user' as const, why: 'Type X at the unit separation' };
    // without requirements the cheaper 1/2 in board is recommended
    expect(matchItem(drywall, c).recommended?.productId).toBe('g12');
    const r = matchItem({ ...drywall, requirement: req }, c);
    // 1500/32 → 47 × $18.00 = $846.00
    expect(r.recommended).toMatchObject({ productId: 'g58', extendedCents: 84_600, requirement: 'meets' });
    const h = r.options.find((o) => o.productId === 'g12')!;
    expect(h).toMatchObject({ eligible: false, requirement: 'fails' });
    expect(h.checks.map((x) => [x.what, x.result])).toEqual([['thickness', 'fails'], ['fire-rating-minutes', 'unknown']]);
    // an approved product that does not meet a requirement added later is flagged, not replaced
    const a = matchItem({ ...drywall, requirement: req }, { ...c, approved: { 'drywall.gypsum-board': { productId: 'g12', offerId: 'o12' } } });
    expect(a.status).toBe('approved-problem');
    expect(a.approvedProblem).toMatch(/does not meet the requirements: thickness 0.5 in \(need 0.625…∞ in/);
    // nothing meets: reported, never recommended
    const none = matchItem({ ...drywall, requirement: { ...req, ranges: [{ key: 'thickness', min: 1, unit: 'in' as const }] } }, c);
    expect(none).toMatchObject({ status: 'no-eligible-candidate', recommended: null });
    expect(none.reason).toMatch(/2 fail, 0 need verified data/);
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
