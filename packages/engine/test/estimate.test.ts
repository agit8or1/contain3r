/**
 * Cost dashboard (construction estimating milestone 9). Every rate and price is a SYNTHETIC test
 * figure, not a market price; the expected values are worked by hand in the comments.
 *
 * The design: two 40' high cubes side by side, a 12 x 8 ft passage cut through both walls by
 * plasma (directive §19): 192 sf of steel, 25 labour-hours, 8 plasma-cutter hours, 384 lb of scrap.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type ContractorPrice, type Design, type RateLine } from '@contain3r/model/v4';
import { compareEstimates, computeTakeoffV2, estimateRevision, priceMaterial, projectEstimate, type PriceBook, type ProductPrice } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-22T12:00:00Z');
const R = (id: string, r: Omit<RateLine, 'id' | 'diy' | 'include' | 'priceClass'> & Partial<RateLine>): RateLine => ({ id, diy: false, include: true, priceClass: 'estimate', ...r });
function passage(widthFt = 12): Design {
  const d = emptyDesign('pair', NOW);
  const L = d.levels[0]!.id;
  d.entities.a = { id: 'a', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 0, rot: 0, label: 'North' };
  d.entities.b = { id: 'b', kind: 'container', levelId: L, spec: '40hc', cx: 0, cy: 2438, rot: 0, label: 'South' };
  d.entities.j = { id: 'j', kind: 'join', levelId: L, a: 'a', b: 'b', status: 'preliminary-engineering', removal: { offsetMm: 6096 - (widthFt / 2) * FT, widthMm: widthFt * FT, sillMm: 0, headMm: 8 * FT } };
  d.takeoff = { slots: { 'cut.method': 'cut.plasma' }, overrides: { 'cut.plasma': { cut_lfph: 10, tipLife_lf: 40, grind_lfph: 20, discLife_lf: 50, panelWeight_psf: 2, crewSize: 2, handling_hr: 0.5 } } };
  d.rates = {
    c: R('c', { category: 'container', unit: 'ea', items: ['container.40hc'], rateCents: 400_000, priceClass: 'quote' }),
    l: R('l', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting', 'labor.edge-grinding', 'labor.panel-handling'], rateCents: 6_000 }),
    e: R('e', { category: 'equipment', unit: 'hr', items: ['equipment.plasma-cutter'], rateCents: 2_500 }),
    s: R('s', { category: 'disposal', unit: 'lb', items: ['disposal.steel-scrap'], rateCents: 10 }),
    m: R('m', { category: 'mobilization', unit: 'lump', rateCents: 50_000, priceClass: 'allowance' }),
    t: R('t', { category: 'contingency', unit: 'percent', percentBp: 1_000, percentOf: 'costs' }),
  };
  return d;
}
const est = (doc: Design, prices: PriceBook | null = null) => projectEstimate({ doc, takeoff: computeTakeoffV2(doc), prices, now: NOW });
const cat = (e: ReturnType<typeof est>, id: string) => e.categories.find((c) => c.id === id)!;
const sum = (xs: { cents: number }[]) => xs.reduce((s, x) => s + x.cents, 0);

describe('project estimate (hand-checked)', () => {
  const e = est(passage());
  it('containers 2 × $4,000 = $8,000; cutting 25 h × $60 + 8 h × $25 + 384 lb × $0.10 = $1,738.40', () => {
    expect(cat(e, 'containers')).toMatchObject({ materialCents: 800_000, totalCents: 800_000 });
    expect(cat(e, 'cutting')).toMatchObject({ labourCents: 150_000, equipmentCents: 20_000, otherCents: 3_840, totalCents: 173_840 });
    expect(cat(e, 'delivery').totalCents).toBe(50_000);
  });
  it('contingency 10 % of $10,238.40 = $1,023.84; total $11,262.24, the rate library’s own total', () => {
    expect(cat(e, 'contingency').totalCents).toBe(102_384);
    expect(e.totals.totalCents).toBe(1_126_224);
    expect(e.rates.totalCents).toBe(1_126_224);
  });
  it('quotes are known ($8,000); estimates and allowances are kept apart', () => {
    expect(e.knownCents).toBe(800_000);
    expect(e.allowanceCents).toBe(326_224);
    expect(e.byClass.allowance).toBe(50_000);
  });
  it('unpriced items are listed, never $0 in silence, and the estimate is incomplete', () => {
    expect(e.complete).toBe(false);
    expect(e.unpriced.map((u) => u.key)).toContain('insulation.spray-foam');
    expect(e.toPrice - e.priced).toBe(e.unpriced.length);
    expect(e.missing.map((m) => m.code)).toEqual(expect.arrayContaining(['unpriced', 'engineering', 'scope', 'budget']));
  });
  it('by container: each its own box and half the passage, $4,000 + $869.20', () => {
    expect(e.byContainer.map((c) => [c.label, c.cents])).toEqual([['North', 486_920], ['South', 486_920], ['Not tied to a container', 152_384]]);
  });
  it('by opening: the passage carries the whole cutting cost', () => {
    expect(e.byOpening[0]).toMatchObject({ key: 'j', cents: 173_840, label: 'Wall removal, North to South' });
  });
  it('every breakdown adds up to the total', () => {
    for (const rows of [e.byContainer, e.byRoom, e.byOpening, e.byPhase, e.byTrade]) expect(sum(rows)).toBe(e.totals.totalCents);
    expect(e.categories.reduce((s, c) => s + c.totalCents, 0)).toBe(e.totals.totalCents);
    const t = e.totals;
    expect(t.materialCents + t.labourCents + t.equipmentCents + t.contractCents + t.otherCents).toBe(t.totalCents);
  });
  it('living area is both interiors, and the cost per square foot follows', () => {
    // typical 40' high cube interior 12,032 x 2,352 mm = 304.6 sf each
    expect(e.livingSf).toBeCloseTo((2 * 12_032 * 2_352) / 92_903.04, 0);
    expect(e.perLivingSfCents).toBe(Math.round(1_126_224 / e.livingSf));
  });
});

const foam = (o: Partial<ProductPrice> = {}): ProductPrice => ({ itemKey: 'insulation.spray-foam', offerId: 'o1', productName: 'Synthetic foam kit', quantity: 2_000, unit: 'bf', packs: 4, purchased: 2_000, sellUnit: 'kit', packPriceCents: 70_000, extendedCents: 280_000, source: 'supplier-api', ...o });

describe('approved product prices on a changed quantity', () => {
  it('the same quantity keeps the checked price', () => expect(priceMaterial(foam(), 2_000, 'bf', 'o1')).toMatchObject({ cents: 280_000, repriced: false }));
  it('2,001 bf ÷ 500 per kit = 5 kits × $700 = $3,500, marked as repriced', () => expect(priceMaterial(foam(), 2_001, 'bf', 'o1')).toMatchObject({ cents: 350_000, packs: 5, repriced: true }));
  it('another approved offer, unit or sheet-layout purchase is unpriced, not guessed', () => {
    expect(priceMaterial(foam(), 2_000, 'bf', 'o2').cents).toBeNull();
    expect(priceMaterial(foam(), 2_000, 'sf', 'o1').cents).toBeNull();
    expect(priceMaterial(foam({ purchased: null }), 2_001, 'bf', 'o1').cents).toBeNull();
    expect(priceMaterial(foam({ extendedCents: null, packPriceCents: null }), 2_000, 'bf', 'o1').cents).toBeNull();
  });
});

describe('no price is counted twice', () => {
  const withProduct = (d: Design) => {
    d.materials = { 'container.40hc': { itemKey: 'container.40hc', productId: 'p', offerId: 'o', productName: 'Synthetic box', approvedAt: NOW.toISOString() } };
    return d;
  };
  const book: PriceBook = { checkedAt: NOW.toISOString(), items: { 'container.40hc': foam({ itemKey: 'container.40hc', offerId: 'o', quantity: 2, unit: 'ea', packs: 2, purchased: 2, sellUnit: 'ea', packPriceCents: 450_000, extendedCents: 900_000, source: 'quote' }) } };
  it('an approved product’s price replaces the unit price on the same item', () => {
    const e = est(withProduct(passage()), book);
    expect(cat(e, 'containers').totalCents).toBe(900_000);
    expect(e.rates.lines.find((l) => l.id === 'c')!.status).toBe('product-priced');
  });
  it('without a checked price the unit price counts', () => {
    const b: PriceBook = { ...book, items: { 'container.40hc': { ...book.items['container.40hc']!, extendedCents: null, packPriceCents: null } } };
    expect(cat(est(withProduct(passage()), b), 'containers').totalCents).toBe(800_000);
  });
  it('owner-supplied containers cost nothing and still add up', () => {
    const d = withProduct(passage());
    d.rates!.o = R('o', { category: 'owner-materials', unit: 'ea', items: ['container.40hc'] });
    const e = est(d, book);
    expect(cat(e, 'containers').totalCents).toBe(0);
    expect(e.totals.totalCents).toBe(e.rates.totalCents);
    expect(e.lines.find((l) => l.itemKey === 'container.40hc')!.status).toBe('owner');
  });
  it('a contractor’s price covers its trade’s hours: they are not missing', () => {
    const d = passage();
    delete d.rates!.l;
    delete d.rates!.e;
    expect(est(d).unpriced.some((u) => u.key === 'labor.steel-cutting')).toBe(true);
    const steel: ContractorPrice = { id: 'st', trade: 'steel', basis: 'quote', amountCents: 300_000, includesMaterials: true, include: true };
    d.contractors = { st: steel };
    const e = est(d);
    expect(e.unpriced.some((u) => u.key === 'labor.steel-cutting')).toBe(false);
    expect(cat(e, 'cutting')).toMatchObject({ contractCents: 300_000 });
    expect(e.totals.totalCents).toBe(e.rates.totalCents);
  });
});

describe('comparing two designs', () => {
  const a = est(passage(12));
  const b = est(passage(8));
  const c = compareEstimates(a, b);
  it('the narrower passage: 2 × (8 + 8) × 2 = 64 lf of cut, 128 sf, 256 lb', () => {
    // hours: cutting 6.4 crew-h × 2, grinding 3.2 × 2, handling 1 → 20.2 labour-h; plasma 6.4 h
    // $1,212 + $160 + $25.60 = $1,397.60: $340.80 less, and 10 % contingency $34.08 less
    expect(cat(b, 'cutting').totalCents).toBe(139_760);
    expect(c.deltaCents).toBe(-37_488);
    expect(c.percent).toBeCloseTo((-37_488 / 1_126_224) * 100, 6);
  });
  it('groups add up to the change; unchanged items are left out', () => {
    expect(c.groups.reduce((s, g) => s + g.cents, 0)).toBe(c.deltaCents);
    expect(c.groups.find((g) => g.id === 'labour')!.cents).toBe(-28_800 - 4_000);
    expect(c.items.some((i) => i.key === 'item:container.40hc')).toBe(false);
    expect(c.complete).toBe(false);
  });
  it('a design compared with itself has no change', () => expect(compareEstimates(a, a)).toMatchObject({ items: [], deltaCents: 0, engineeringAdded: [], engineeringRemoved: [] }));
  it('a third container: + $4,000 and its share of the contingency, more floor', () => {
    const d = passage();
    d.entities.x = { id: 'x', kind: 'container', levelId: d.levels[0]!.id, spec: '40hc', cx: 0, cy: 20_000, rot: 0 };
    const y = compareEstimates(a, est(d));
    expect(y.deltaCents).toBe(440_000);
    expect(y.afterSf).toBeCloseTo(a.livingSf * 1.5, 3);
    expect(y.unpricedChanges).toBeGreaterThan(0);
  });
});

it('a revision keeps the totals and the pack prices of that day', () => {
  const e = est(passage());
  const r = estimateRevision(e, null, 'r1', 'First', NOW);
  expect(r).toMatchObject({ id: 'r1', at: '2026-12-22T12:00:00.000Z', totalCents: 1_126_224, complete: false });
  expect(Object.values(r.byCategory).reduce((s, x) => s! + x!, 0)).toBe(r.totalCents);
  expect(r.unitPrices).toBeUndefined();
});
