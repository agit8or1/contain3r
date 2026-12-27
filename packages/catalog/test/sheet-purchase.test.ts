/**
 * Gypsum board bought by the sheet layout for each product's size (MATERIAL-ESTIMATING.md §10).
 * Products, offers and prices are SYNTHETIC; every count and total is checked by hand below.
 */
import { describe, expect, it } from 'vitest';
import { matchItem, PRICE_SOURCES, sheetSizeOf, type Candidate, type MatchContext, type SheetLayoutInput } from '../src/index.js';
import { NOW, obs, offer, product, spec, ver } from './fixtures.js';

const FT = 304.8;
const board = (id: string, specs: ReturnType<typeof spec>[]) => product({ id, category: 'envelope/drywall', manufacturer: 'Synthetic Gypsum', name: `board ${id}`, model: id.toUpperCase(), specs });
const g8 = board('g8', [spec('width', 48, 'in'), spec('length', 96, 'in')]);
const g12 = board('g12', [spec('width', 4, 'ft'), spec('length', 12, 'ft')]);
const gNo = board('gno', []);
const gMetric = board('gm', [spec('width', 1200, 'mm'), spec('length', 2400, 'mm')]);
const gConflict = board('gc', [spec('width', 48, 'in'), spec('length', 96, 'in'), spec('length', 144, 'in')]);

const sold = (id: string, productId: string, sellUnit: Record<string, unknown>) => offer({ id, productId, supplierId: 'sA', sellUnit: { verification: ver(), ...sellUnit } as never });
const o8 = sold('o8', 'g8', { unit: 'ea', coverage: { value: 32, unit: 'sf' } });
const o12 = sold('o12', 'g12', { unit: 'sheet' });
const o12b = sold('o12b', 'g12', { unit: 'bundle', contains: { value: 2, unit: 'ea' } });
const o12x = sold('o12x', 'g12', { unit: 'bundle', coverage: { value: 96, unit: 'sf' } }); // no sheet count
const o8sf = sold('o8sf', 'g8', { unit: 'sf' });
const oNo = sold('ono', 'gno', { unit: 'ea', coverage: { value: 32, unit: 'sf' } });
const oM = sold('om', 'gm', { unit: 'ea', coverage: { value: 31, unit: 'sf' } });
const oC = sold('oc', 'gc', { unit: 'ea', coverage: { value: 32, unit: 'sf' } });

const cands: Candidate[] = [
  { product: g8, offer: o8 },
  { product: g12, offer: o12 },
  { product: g12, offer: o12b },
  { product: g12, offer: o12x },
  { product: g8, offer: o8sf },
  { product: gNo, offer: oNo },
  { product: gMetric, offer: oM },
  { product: gConflict, offer: oC },
];
const price = (offerId: string, cents: number) => obs({ id: `p-${offerId}`, offerId, packPriceCents: cents });
const ctx: MatchContext = {
  candidates: () => cands,
  prices: [price('o8', 1_400), price('o12', 2_000), price('o12b', 3_900), price('o12x', 3_900), price('o8sf', 45), price('ono', 1_300), price('om', 1_300), price('oc', 1_300)],
  now: NOW,
  priceOpts: { priorities: PRICE_SOURCES },
  limit: 20,
};
const layout: SheetLayoutInput = {
  sizes: [
    { label: '4 × 8 ft', widthMm: 4 * FT, lengthMm: 8 * FT, sheets: 45, proven: false },
    { label: '4 × 12 ft', widthMm: 4 * FT, lengthMm: 12 * FT, sheets: 30, proven: true },
  ],
  recommended: '4 × 12 ft',
};
// the takeoff: 1,500 sf with its flat waste allowance
const drywall = { itemKey: 'drywall.gypsum-board', label: 'Gypsum board', unit: 'sf' as const, quantity: 1_500 };

describe('sheet goods bought by the sheet layout', () => {
  it('reads the sheet size from the product, either way round, in any length unit', () => {
    const near = (s: ReturnType<typeof sheetSizeOf>, w: number, l: number) => {
      if ('none' in s) throw new Error(s.none);
      expect(s.widthMm).toBeCloseTo(w, 6);
      expect(s.lengthMm).toBeCloseTo(l, 6);
    };
    near(sheetSizeOf(g8), 1219.2, 2438.4);
    near(sheetSizeOf(board('rot', [spec('width', 12, 'ft'), spec('height', 4, 'ft')])), 4 * FT, 12 * FT);
    expect(sheetSizeOf(gNo)).toEqual({ none: expect.stringMatching(/no sheet width and length/) });
    expect(sheetSizeOf(gConflict)).toEqual({ none: expect.stringMatching(/conflict/) });
  });

  it('each offer is bought by the count for its own size; the rest stay on area, with the reason', () => {
    const r = matchItem({ ...drywall, sheetLayout: layout }, ctx);
    const by = Object.fromEntries(r.options.map((o) => [o.offerId, o]));
    // 4×8 each: 45 sheets (not ⌈1500 / 32⌉ = 47) × $14.00 = $630.00
    expect(by.o8).toMatchObject({ packs: 45, extendedCents: 63_000, purchased: null, overage: null, sheetLayout: { label: '4 × 8 ft', sheets: 45, proven: false, perPack: 1 } });
    // 4×12 per sheet: 30 × $20.00 = $600.00
    expect(by.o12).toMatchObject({ packs: 30, extendedCents: 60_000, sheetLayout: { sheets: 30, proven: true, perPack: 1 } });
    // 4×12 in bundles of 2: 30 / 2 = 15 bundles × $39.00 = $585.00
    expect(by.o12b).toMatchObject({ packs: 15, extendedCents: 58_500, sheetLayout: { perPack: 2 } });
    // a bundle without a sheet count: area, 1500 / 96 = 15.625 → 16 × $39.00 = $624.00
    expect(by.o12x).toMatchObject({ packs: 16, extendedCents: 62_400 });
    expect(by.o12x!.sheetLayout).toBeUndefined();
    expect(by.o12x!.steps[0]).toMatch(/bought by area: one bundle states no sheet count/);
    // 4×8 sold by the square foot: 45 sheets × 32 sf = 1,440 sf × $0.45 = $648.00
    expect(by.o8sf).toMatchObject({ packs: 1_440, purchased: 1_440, overage: null, extendedCents: 64_800 });
    // no recorded size: area, 47 × $13.00 = $611.00
    expect(by.ono).toMatchObject({ packs: 47, extendedCents: 61_100 });
    expect(by.ono!.steps[0]).toMatch(/records no sheet width and length/);
    // a size that was not laid out (metric 1200×2400): area, 1500 / 31 = 48.39 → 49 × $13.00 = $637.00
    expect(by.om).toMatchObject({ packs: 49, extendedCents: 63_700 });
    expect(by.om!.steps[0]).toMatch(/1200 × 2400 mm sheet is not one of the laid-out sizes/);
    expect(by.oc!.steps[0]).toMatch(/conflict/);
    // cheapest: the 4×12 bundles at $585.00
    expect(r.recommended?.offerId).toBe('o12b');
    expect(by.o12!.steps[0]).toMatch(/sheet layout: 30 sheets of 4 × 12 ft \(proven/);
    expect(by.o12!.steps.join(' ')).toMatch(/30 × \$20\.00/);
  });

  it('without a sheet layout every offer is bought by area, as before', () => {
    const r = matchItem(drywall, ctx);
    const by = Object.fromEntries(r.options.map((o) => [o.offerId, o]));
    expect(by.o8).toMatchObject({ packs: 47, extendedCents: 65_800, purchased: 1_504, overage: 4 }); // 47 × 32 = 1504 sf
    expect(by.o12).toMatchObject({ packs: null, extendedCents: null }); // a sheet with no coverage: cannot convert sf
    expect(r.options.every((o) => o.sheetLayout === undefined)).toBe(true);
  });

  it('an approved product keeps its approval and is bought by its sheet count', () => {
    const r = matchItem({ ...drywall, sheetLayout: layout }, { ...ctx, approved: { 'drywall.gypsum-board': { productId: 'g8', offerId: 'o8' } } });
    expect(r).toMatchObject({ status: 'approved', approved: { offerId: 'o8', packs: 45, extendedCents: 63_000 } });
  });
});
