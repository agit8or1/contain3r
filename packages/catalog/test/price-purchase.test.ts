import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { calculatePurchase, currentPrice, deliveryQuoteSchema, describePrice, money, orderTotal, packPriceFor, perPackIn, priceChange, priceHistory, priceObservationSchema, priceState, taxRateSchema, isCurrentAt } from '../src/index.js';
import type { SourceKind } from '../src/index.js';
import { NOW, obs, offer, ver } from './fixtures.js';

const src = (kind: SourceKind, extra = {}) => ({ kind, ref: `Synthetic ${kind}`, ...extra });

describe('price observations (ADR 0016)', () => {
  it('each basis requires its own evidence', () => {
    const base = { id: 'q', offerId: 'o1', packPriceCents: 100, observedAt: '2026-12-01T00:00:00Z' };
    const ok = (o: object) => priceObservationSchema.safeParse({ ...base, ...o }).success;
    expect(ok({ basis: 'quote', source: src('supplier-quote'), expiresAt: '2027-01-01T00:00:00Z' })).toBe(true);
    expect(ok({ basis: 'quote', source: src('supplier-quote') })).toBe(false); // no validity
    expect(ok({ basis: 'quote', source: src('user'), expiresAt: '2027-01-01T00:00:00Z' })).toBe(false);
    expect(ok({ basis: 'live', source: src('supplier-feed', { retrievedAt: '2026-12-01T00:00:00Z' }), adapter: 'a', expiresAt: '2026-12-02T00:00:00Z', zip: '32202' })).toBe(true);
    expect(ok({ basis: 'live', source: src('supplier-feed'), adapter: 'a', expiresAt: '2026-12-02T00:00:00Z' })).toBe(false);
    expect(ok({ basis: 'user', source: src('user') })).toBe(false); // who entered it
    expect(ok({ basis: 'user', source: src('user'), enteredBy: 'me' })).toBe(true);
    expect(ok({ basis: 'invoice', source: src('invoice') })).toBe(false);
    expect(ok({ basis: 'invoice', source: src('invoice', { documentId: 'f1' }) })).toBe(true);
    expect(ok({ basis: 'reference', source: src('licensed-dataset') })).toBe(false);
    expect(ok({ basis: 'reference', source: src('licensed-dataset'), expiresAt: '2027-12-31T00:00:00Z' })).toBe(true);
    expect(ok({ basis: 'allowance', source: src('legacy') })).toBe(true);
    expect(ok({ basis: 'catalog', source: src('catalog-import'), expiresAt: '2026-11-01T00:00:00Z' })).toBe(false); // expiry before observation
    expect(ok({ basis: 'catalog', source: src('catalog-import'), breaks: [{ minPacks: 5, packPriceCents: 90 }, { minPacks: 5, packPriceCents: 80 }] })).toBe(false);
    expect(ok({ basis: 'catalog', source: src('catalog-import'), packPriceCents: 1.5 })).toBe(false); // integer cents
  });
  it('historical is derived: expired, superseded, invoices, allowances', () => {
    const a = obs({ id: 'a' });
    const b = obs({ id: 'b', observedAt: '2026-12-10T00:00:00Z', packPriceCents: 11_000 });
    expect(priceState(a, NOW, [a, b])).toBe('superseded');
    expect(priceState(b, NOW, [a, b])).toBe('current');
    expect(priceState(b, new Date('2026-12-05'), [a, b])).toBe('expired'); // not yet valid
    expect(priceState(a, new Date('2026-12-05'), [a, b])).toBe('current'); // b in the future doesn't supersede
    expect(priceState(obs({ expiresAt: '2026-12-12T00:00:00Z' }), NOW)).toBe('expired');
    expect(priceState(obs({ basis: 'allowance', source: src('legacy') }), NOW)).toBe('not-a-price');
    expect(priceState(obs({ basis: 'invoice', source: src('invoice', { documentId: 'f' }) }), NOW)).toBe('expired');
  });
  it('describePrice always carries basis, date, source and state', () => {
    const d = describePrice(obs({ basis: 'quote', source: src('supplier-quote', { ref: 'Quote Q-1' }), expiresAt: '2027-01-01T00:00:00Z' }), NOW);
    expect(d.text).toBe('Dated supplier quote · 2026-12-01 · Quote Q-1 · expires 2027-01-01 · SYNTHETIC TEST DATA');
    expect(describePrice(obs({ expiresAt: '2026-12-02T00:00:00Z' }), NOW).text).toMatch(/expired 2026-12-02/);
    const al = describePrice(obs({ basis: 'allowance', source: src('legacy') }), NOW);
    expect(al.isPrice).toBe(false);
    expect(al.label).toMatch(/not a price/);
    const a = obs({ id: 'a' });
    expect(describePrice(a, NOW, [a, obs({ id: 'b', observedAt: '2026-12-05T00:00:00Z' })]).text).toMatch(/superseded/);
  });
  it('currentPrice prefers quotes, then live, then newest; never allowances', () => {
    const cat = obs({ id: 'c' });
    const q = obs({ id: 'q', basis: 'quote', source: src('supplier-quote'), expiresAt: '2027-01-01T00:00:00Z', packPriceCents: 9_000 });
    const al = obs({ id: 'al', basis: 'allowance', source: src('legacy'), packPriceCents: 1 });
    expect(currentPrice('o1', [cat, q, al], NOW)?.id).toBe('q');
    expect(currentPrice('o1', [al], NOW)).toBeNull();
    expect(currentPrice('o1', [cat, q], NOW, { minBasis: ['catalog'] })?.id).toBe('c');
    expect(currentPrice('o2', [cat], NOW)).toBeNull();
  });
  it('history and change alerts', () => {
    const a = obs({ id: 'a', packPriceCents: 10_000 });
    const b = obs({ id: 'b', observedAt: '2026-12-10T00:00:00Z', packPriceCents: 12_500 });
    const h = priceHistory('o1', [b, a, obs({ id: 'al', basis: 'allowance', source: src('legacy') })], NOW);
    expect(h.map((x) => [x.observation.id, x.state])).toEqual([['a', 'superseded'], ['b', 'current']]);
    expect(priceChange('o1', [a, b], NOW)).toMatchObject({ deltaCents: 2_500, pct: 0.25 });
    expect(priceChange('o1', [a], NOW)).toBeNull();
    expect(priceChange('o1', [], NOW)).toBeNull();
    expect(priceChange('o1', [obs({ id: 'z', packPriceCents: 0 }), obs({ id: 'y', observedAt: '2026-12-10T00:00:00Z', packPriceCents: 5 })], NOW)?.pct).toBe(0);
  });
  it('price breaks pick the best break reached', () => {
    const o = { packPriceCents: 1000, breaks: [{ minPacks: 10, packPriceCents: 900 }, { minPacks: 50, packPriceCents: 800 }] };
    expect(packPriceFor(o, 9)).toBe(1000);
    expect(packPriceFor(o, 10)).toBe(900);
    expect(packPriceFor(o, 75)).toBe(800);
    expect(packPriceFor({ packPriceCents: 1000, breaks: [{ minPacks: 50, packPriceCents: 800 }, { minPacks: 10, packPriceCents: 900 }] }, 60)).toBe(800);
  });
});

describe('purchase calculation', () => {
  const sheet = offer({ sellUnit: { unit: 'sheet', coverage: { value: 32, unit: 'sf' }, verification: ver() } });
  it('area → sheets with waste and whole-pack rounding', () => {
    const p = calculatePurchase({ required: { value: 300, unit: 'sf' }, waste: { factor: 0.1, source: { kind: 'user', ref: 'project waste policy' } }, offer: sheet, price: obs({ packPriceCents: 2_895 }), now: NOW });
    expect(p.withWaste.value).toBe(330);
    expect(p.packsExact).toBe(10.3125);
    expect(p.packs).toBe(11);
    expect(p.purchased).toEqual({ value: 352, unit: 'sf' });
    expect(p.overage).toEqual({ value: 22, unit: 'sf' });
    expect(p.extendedCents).toBe(31_845);
    expect(p.steps.join('\n')).toMatch(/waste 10\.0%/);
    expect(p.gaps.map((g) => g.kind)).toEqual(['synthetic']);
  });
  it('minimums, increments and breaks', () => {
    const o = offer({ minOrderPacks: 5, orderIncrementPacks: 4 });
    const p = calculatePurchase({ required: { value: 2, unit: 'ea' }, offer: o, price: obs({ breaks: [{ minPacks: 8, packPriceCents: 9_000 }] }), now: NOW });
    expect(p.packs).toBe(8);
    expect(p.packPriceCents).toBe(9_000);
    expect(p.extendedCents).toBe(72_000);
  });
  it('linear and count sell units convert directly; box contents via `contains`', () => {
    expect(perPackIn(offer({ sellUnit: { unit: 'lf' } }), 'ft')).toBe(1);
    expect(perPackIn(offer({ sellUnit: { unit: 'box', contains: { value: 100, unit: 'ea' }, verification: ver() } }), 'ea')).toBe(100);
    expect(perPackIn(offer({ sellUnit: { unit: 'gal' } }), 'L')).toBeCloseTo(3.785411784, 9);
  });
  it('missing coverage or units is a gap with null cost, never zero', () => {
    const p = calculatePurchase({ required: { value: 100, unit: 'sf' }, offer: offer({ sellUnit: { unit: 'bag' } }), price: obs(), now: NOW });
    expect(p.packs).toBeNull();
    expect(p.extendedCents).toBeNull();
    expect(p.gaps[0]!.kind).toBe('no-coverage');
    const m = calculatePurchase({ required: { value: 100, unit: 'sf' }, offer: offer({ sellUnit: { unit: 'bag', coverage: { value: 0.6, unit: 'cf' }, verification: ver() } }), price: obs(), now: NOW });
    expect(m.gaps[0]!.kind).toBe('unit-mismatch');
  });
  it('no price, expired price and allowances are gaps', () => {
    expect(calculatePurchase({ required: { value: 1, unit: 'ea' }, offer: offer(), price: null, now: NOW }).gaps[0]!.message).toMatch(/^No price/);
    expect(calculatePurchase({ required: { value: 1, unit: 'ea' }, offer: offer(), price: obs({ expiresAt: '2026-12-02T00:00:00Z' }), now: NOW }).gaps[0]!.kind).toBe('no-current-price');
    const al = calculatePurchase({ required: { value: 1, unit: 'ea' }, offer: offer(), price: obs({ basis: 'allowance', source: { kind: 'legacy', ref: 'legacy' } }), now: NOW });
    expect(al.gaps[0]!.kind).toBe('allowance-only');
    expect(al.extendedCents).toBeNull();
    expect(() => calculatePurchase({ required: { value: 1, unit: 'ea' }, offer: offer(), price: obs({ offerId: 'other' }), now: NOW })).toThrow(/another offer/);
    expect(() => calculatePurchase({ required: { value: -1, unit: 'ea' }, offer: offer(), price: null, now: NOW })).toThrow(RangeError);
    expect(() => calculatePurchase({ required: { value: 1, unit: 'ea' }, waste: { factor: -0.1, source: { kind: 'user', ref: 'x' } }, offer: offer(), price: null, now: NOW })).toThrow(RangeError);
  });
  it('property: purchased always covers required-with-waste, by less than one pack', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1e5, noNaN: true }), fc.double({ min: 0.01, max: 500, noNaN: true }), fc.double({ min: 0, max: 0.5, noNaN: true }), (req, cov, w) => {
        const o = offer({ sellUnit: { unit: 'sheet', coverage: { value: cov, unit: 'sf' }, verification: ver() } });
        const p = calculatePurchase({ required: { value: req, unit: 'sf' }, waste: { factor: w, source: { kind: 'user', ref: 'x' } }, offer: o, price: obs(), now: NOW });
        const tol = 1e-6 * Math.max(1, req);
        return p.purchased!.value >= p.withWaste.value - tol && p.purchased!.value - p.withWaste.value < cov + tol && p.extendedCents === p.packs! * 10_000;
      }),
    );
  });
});

describe('order totals', () => {
  const tax = taxRateSchema.parse({ id: 't', jurisdiction: 'Synthetic County', rateBasisPoints: 700, effectiveFrom: '2026-01-01', source: { kind: 'user', ref: 'synthetic rate' }, synthetic: true });
  const del = deliveryQuoteSchema.parse({ id: 'd', supplierId: 's1', feeCents: 7_900, freeOverCents: 100_000, minOrderCents: 5_000, basis: 'quote', observedAt: '2026-12-01T00:00:00Z', expiresAt: '2027-01-01T00:00:00Z', source: { kind: 'supplier-quote', ref: 'synthetic' }, synthetic: true });
  it('adds delivery and tax, delivery tax is explicit', () => {
    const t = orderTotal([{ extendedCents: 50_000 }, { extendedCents: 10_000 }], { now: NOW, delivery: del, taxRate: tax, taxDelivery: false });
    expect(t).toMatchObject({ subtotalCents: 60_000, deliveryCents: 7_900, taxCents: 4_200, totalCents: 72_100 });
    expect(orderTotal([{ extendedCents: 60_000 }], { now: NOW, delivery: del, taxRate: tax, taxDelivery: true }).taxCents).toBe(4_753);
    expect(orderTotal([{ extendedCents: 120_000 }], { now: NOW, delivery: del, taxRate: tax, taxDelivery: true }).deliveryCents).toBe(0);
    expect(orderTotal([{ extendedCents: 1_000 }], { now: NOW, delivery: del, taxRate: tax, taxDelivery: false }).gaps[0]!.kind).toBe('below-minimum-order');
    expect(orderTotal([{ extendedCents: 1_000 }], { now: NOW, taxRate: tax, taxDelivery: false, pickup: true })).toMatchObject({ deliveryCents: 0, totalCents: 1_070 });
  });
  it('missing tax, delivery or prices leave the total null', () => {
    const a = orderTotal([{ extendedCents: 1_000 }], { now: NOW, taxDelivery: false, pickup: true });
    expect(a.totalCents).toBeNull();
    expect(a.gaps[0]!.message).toMatch(/no tax rate/);
    expect(orderTotal([{ extendedCents: 1_000 }], { now: new Date('2025-06-01'), taxRate: tax, taxDelivery: false, pickup: true }).gaps[0]!.message).toMatch(/not in effect/);
    expect(orderTotal([{ extendedCents: 1_000 }], { now: NOW, taxRate: tax, taxDelivery: false }).gaps[0]!.kind).toBe('no-delivery-quote');
    expect(orderTotal([{ extendedCents: 1_000 }], { now: new Date('2027-02-01'), delivery: del, taxRate: tax, taxDelivery: false }).gaps[0]!.message).toMatch(/expired/);
    expect(orderTotal([{ extendedCents: null }], { now: NOW, taxRate: tax, taxDelivery: false, pickup: true }).subtotalCents).toBeNull();
  });
  it('formats money and dates', () => {
    expect(money(123_456)).toBe('$1,234.56');
    expect(isCurrentAt({ effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' }, NOW)).toBe(true);
    expect(isCurrentAt({}, NOW)).toBe(true);
  });
});
