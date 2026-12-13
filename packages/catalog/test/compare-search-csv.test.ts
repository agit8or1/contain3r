import { describe, expect, it } from 'vitest';
import { compareBaskets, compareOffers, deliveryQuoteSchema, dollarsToCents, importPriceFile, parseCsv, parseQuery, search, taxRateSchema, type Need } from '../src/index.js';
import { NOW, obs, offer, product, spec, ver } from './fixtures.js';

const impact = { scheme: 'astm-e1996-impact' as const, identifier: 'SYN', attributes: [], verification: ver('verified-manufacturer', 'approval-document') };
const pA = product({ id: 'pA', specs: [spec('width', 72, 'in'), spec('height', 80, 'in')], certifications: [impact] });
const pB = product({ id: 'pB', manufacturer: 'Other Synthetic', model: 'B', specs: [spec('width', 72, 'in'), spec('height', 80, 'in')], certifications: [impact] });
const pCheap = product({ id: 'pC', manufacturer: 'Cheap Synthetic', model: 'C', specs: [spec('width', 72, 'in'), spec('height', 80, 'in')] });
const oA1 = offer({ id: 'oA1', productId: 'pA', supplierId: 's1', supplierSku: 'A-1' });
const oA2 = offer({ id: 'oA2', productId: 'pA', supplierId: 's2', supplierSku: 'A-2' });
const oB2 = offer({ id: 'oB2', productId: 'pB', supplierId: 's2' });
const oC1 = offer({ id: 'oC1', productId: 'pC', supplierId: 's1' });
const prices = [
  obs({ id: '1', offerId: 'oA1', packPriceCents: 250_000 }),
  obs({ id: '2', offerId: 'oA2', packPriceCents: 240_000, availability: { status: 'in-stock', observedAt: '2026-12-01T00:00:00Z' } }),
  obs({ id: '4', offerId: 'oC1', packPriceCents: 90_000 }),
];
const need: Need = { id: 'n1', label: 'Patio door', requirement: { category: 'doors', certifications: [{ scheme: 'astm-e1996-impact' }] }, required: { value: 2, unit: 'ea' }, candidates: [{ product: pCheap, offer: oC1 }, { product: pA, offer: oA1 }, { product: pA, offer: oA2 }, { product: pB, offer: oB2 }], selectedOfferId: 'oA1' };

describe('offer comparison', () => {
  it('requirements gate eligibility before price', () => {
    const c = compareOffers(need, prices, NOW);
    expect(c.best?.offer.id).toBe('oA2'); // the cheap product lacks proof of impact rating
    expect(c.options.map((o) => o.offer.id)).toEqual(['oA2', 'oA1', 'oB2', 'oC1']);
    expect(c.options.at(-1)!.eligible).toBe(false);
    expect(c.savingsCents).toBe(20_000);
    expect(c.suppliers).toBe(2);
    expect(c.basisMix).toEqual({ catalog: 3 });
    expect(c.best?.availability?.status).toBe('in-stock');
  });
  it('no eligible priced option → no best, no savings', () => {
    const c = compareOffers({ ...need, candidates: [{ product: pB, offer: oB2 }] }, prices, NOW);
    expect(c.best).toBeNull();
    expect(c.savingsCents).toBeNull();
  });
});

describe('basket comparison', () => {
  const tax = taxRateSchema.parse({ id: 't', jurisdiction: 'Synthetic', rateBasisPoints: 700, effectiveFrom: '2026-01-01', source: { kind: 'user', ref: 'synthetic' } });
  const dq = (supplierId: string, feeCents: number) => deliveryQuoteSchema.parse({ id: `d${supplierId}`, supplierId, feeCents, basis: 'quote', observedAt: '2026-12-01T00:00:00Z', source: { kind: 'supplier-quote', ref: 'synthetic' } });
  const n2: Need = { id: 'n2', label: 'Second', requirement: {}, required: { value: 1, unit: 'ea' }, candidates: [{ product: pCheap, offer: oC1 }] };
  it('compares single-supplier and split plans on delivered cost', () => {
    const r = compareBaskets([need, n2], prices, [{ supplierId: 's1', delivery: dq('s1', 10_000), taxRate: tax, taxDelivery: false }, { supplierId: 's2', delivery: dq('s2', 15_000), taxRate: tax, taxDelivery: false }], NOW);
    const s1 = r.single.find((p) => p.name.endsWith('s1'))!;
    expect(s1.uncovered).toEqual([]);
    expect(s1.totalCents).toBe(Math.round((500_000 + 90_000) * 1.07) + 10_000);
    const s2 = r.single.find((p) => p.name.endsWith('s2'))!;
    expect(s2.uncovered).toEqual(['n2']);
    expect(s2.totalCents).toBeNull();
    expect(r.split.orders).toHaveLength(2);
    expect(r.split.totalCents).toBe(Math.round(480_000 * 1.07) + 15_000 + Math.round(90_000 * 1.07) + 10_000);
    expect(r.note).toMatch(/allowances are excluded/);
  });
  it('missing supplier context leaves totals incomplete', () => {
    const r = compareBaskets([n2], prices, [], NOW);
    expect(r.split.totalCents).toBeNull();
    expect(r.split.orders[0]!.total.gaps.map((g) => g.kind)).toContain('no-tax-rate');
  });
});

describe('search', () => {
  const records = [{ product: pA, offers: [oA1, oA2] }, { product: pB, offers: [oB2] }, { product: pCheap, offers: [oC1] }];
  it('excludes synthetic data unless asked', () => {
    expect(search(records, { text: ['slider'] }, prices, NOW).total).toBe(0);
  });
  it('structured filters, missing data counted, price sort', () => {
    const r = search(records, { category: 'doors', certifications: ['astm-e1996-impact'], includeSynthetic: true }, prices, NOW);
    expect(r.hits.map((h) => h.product.id)).toEqual(['pA', 'pB']);
    expect(r.excludedForMissingData).toBe(1);
    expect(r.hits[0]!.bestPrice?.packPriceCents).toBe(240_000);
    expect(search(records, { priceMaxCents: 100_000, includeSynthetic: true }, prices, NOW).hits.map((h) => h.product.id)).toEqual(['pC']);
    expect(search(records, { priceMinCents: 100_000, includeSynthetic: true }, prices, NOW).total).toBe(1);
    expect(search(records, { inStockOnly: true, includeSynthetic: true }, prices, NOW).total).toBe(1);
    expect(search(records, { sku: 'a-2', includeSynthetic: true }, prices, NOW).total).toBe(1);
    expect(search(records, { manufacturer: 'other synthetic', includeSynthetic: true }, prices, NOW).total).toBe(1);
    expect(search(records, { model: 'b', includeSynthetic: true }, prices, NOW).total).toBe(1);
    expect(search(records, { brand: 'x', includeSynthetic: true }, prices, NOW).total).toBe(0);
    expect(search(records, { gtin: '036000291452', includeSynthetic: true }, prices, NOW).total).toBe(0);
    expect(search(records, { minLevel: 'verified-manufacturer', includeSynthetic: true, limit: 1 }, prices, NOW).hits).toHaveLength(1);
    expect(search(records, { ranges: [{ key: 'width', min: 80, unit: 'in' }], includeSynthetic: true }, prices, NOW).total).toBe(0);
    expect(search(records, { text: ['cheap'], includeSynthetic: true }, prices, NOW).hits.map((h) => h.product.id)).toEqual(['pC']);
    expect(search(records, { text: ['zzz'], includeSynthetic: true }, prices, NOW).total).toBe(0);
    expect(search([{ product: product({ category: 'windows/casement', specs: [spec('frame-material', 'Vinyl')] }), offers: [] }], { material: 'vinyl', includeSynthetic: true }, [], NOW).total).toBe(1);
    expect(search(records, { material: 'vinyl', includeSynthetic: true }, [], NOW).total).toBe(0);
  });
});

describe('parseQuery', () => {
  it('parses the directive example deterministically and states assumptions', () => {
    const r = parseQuery('Find an impact-rated sliding glass door suitable for a Florida coastal home, approximately 72 by 80 inches.');
    expect(r.query.category).toBe('doors/sliding-patio');
    expect(r.query.ranges).toEqual([{ key: 'width', min: 70, max: 74, unit: 'in' }, { key: 'height', min: 78, max: 82, unit: 'in' }]);
    expect(r.query.certifications).toEqual(['astm-e1996-impact', 'fl-product-approval']);
    expect(r.assumptions.join(' ')).toMatch(/approximately/);
    expect(r.notes[0]).toMatch(/design pressure/);
    expect(r.query.text).not.toContain('coastal');
  });
  it('feet-and-inches, price limits, materials', () => {
    const r = parseQuery("vinyl single hung window 3'x5' under $450.50");
    expect(r.query.category).toBe('windows/single-hung');
    expect(r.query.ranges![0]).toMatchObject({ min: 35.5, max: 36.5 });
    expect(r.query.priceMaxCents).toBe(45_050);
    expect(r.query.material).toBe('vinyl');
    expect(parseQuery('door 6\'8" x 36').query.ranges![0]).toMatchObject({ min: 79.5 });
    expect(parseQuery('window 3 x 5 ft').query.ranges![0]).toMatchObject({ min: 35.5 });
    expect(parseQuery('mini split over $1,000').query).toMatchObject({ category: 'hvac/mini-split', priceMinCents: 100_000 });
    expect(parseQuery('energy star fire-rated miami-dade door').query.certifications).toEqual(['miami-dade-noa', 'energy-star', 'fire-rating']);
    expect(parseQuery('door 30 x 80').assumptions).toContain('no unit given: read as inches');
    expect(parseQuery('steel tube').query).toEqual({ text: ['steel', 'tube'] });
  });
  it('dollars to cents is exact', () => {
    expect(dollarsToCents('$1,234.5')).toBe(123_450);
    expect(dollarsToCents('0.07')).toBe(7);
    expect(dollarsToCents('12,34')).toBeNull();
    expect(dollarsToCents('abc')).toBeNull();
  });
});

describe('CSV price files', () => {
  it('parses RFC 4180', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\n1,\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"'], ['1', '']]);
    expect(parseCsv('a\rb')).toEqual([['a'], ['b']]);
    expect(() => parseCsv('"open')).toThrow(/unterminated/);
  });
  it('imports prices for linked offers only, row by row', async () => {
    const csv = 'Item,Price,Date,Exp,ZIP\nA-1,"$2,450.00",2026-12-05,2027-01-31,32202\nA-1,1,2026-12-05,,\nZZ-9,10,,,\n,10,,,\nA-2,abc,,,\nA-3,10,12/05/2026,,\n';
    const offers = [oA1, oA2, offer({ id: 'oA3', supplierId: 's1', supplierSku: 'A-3' }), offer({ id: 'other', supplierId: 's9', supplierSku: 'ZZ-9' })];
    const r = await importPriceFile(csv, { supplierId: 's1', sourceName: 'synthetic.csv', mapping: { sku: 'Item', price: 'Price', effectiveDate: 'Date', expires: 'Exp', zip: 'ZIP' }, offers, importedBy: 'tester', now: NOW, batchId: 'b1' });
    expect(r.observations).toHaveLength(1);
    expect(r.observations[0]).toMatchObject({ offerId: 'oA1', basis: 'catalog', packPriceCents: 245_000, zip: '32202', observedAt: '2026-12-05T00:00:00Z', expiresAt: '2027-01-31T00:00:00Z' });
    expect(r.observations[0]!.source.ref).toMatch(/synthetic\.csv \(batch b1, sha256 [0-9a-f]{12}…\)/);
    expect(r.errors.map((e) => e.row)).toEqual([2, 3, 4, 5, 6]);
    expect(r.errors[1]!.message).toMatch(/do not create products/);
    expect(r.batch).toMatchObject({ rows: 6, accepted: 1 });
    expect(r.batch.sha256).toHaveLength(64);
  });
  it('rejects bad mappings and invalid observations', async () => {
    await expect(importPriceFile('a,b\n', { supplierId: 's1', sourceName: 'x', mapping: { sku: 'Item', price: 'b' }, offers: [], importedBy: 't', now: NOW, batchId: 'b' })).rejects.toThrow(/not found/);
    const r = await importPriceFile('Item,Price\nA-1,5\n', { supplierId: 's1', sourceName: 'x', mapping: { sku: 'Item', price: 'Price' }, offers: [oA1], importedBy: 't', now: NOW, batchId: 'b', defaultExpiresAt: '2020-01-01' });
    expect(r.errors[0]!.message).toMatch(/expiresAt/);
    const ok = await importPriceFile('Item,Price,Min\nA-1,5,3\n', { supplierId: 's1', sourceName: 'x', mapping: { sku: 'Item', price: 'Price', minPacks: 'Min' }, offers: [oA1], importedBy: 't', now: NOW, batchId: 'b', defaultExpiresAt: '2027-01-01T00:00:00Z' });
    expect(ok.observations[0]!.expiresAt).toBe('2027-01-01T00:00:00Z');
  });
});
