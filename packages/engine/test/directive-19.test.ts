/**
 * Required calculation tests of the construction estimating directive (owner, 2026-12-18 §19),
 * run through the takeoff's own assembly formulas and the catalog's purchase step (no separate
 * calculation). Expected values are worked by hand in the comments. Offers are SYNTHETIC.
 */
import { describe, expect, it } from 'vitest';
import { calculatePurchase, offerSchema, type Offer } from '@contain3r/catalog';
import { emptyDesign, type Design } from '@contain3r/model/v4';
import { assemblyById, computeTakeoffV2, effectiveParams, evaluateFormula, parseFormula } from '../src/index.js';

const NOW = new Date('2026-12-18T12:00:00Z');
const ver = { level: 'user', source: { kind: 'user', ref: 'synthetic test offer' } } as const;
const offer = (sellUnit: Offer['sellUnit']): Offer => offerSchema.parse({ id: 'o1', productId: 'p1', supplierId: 's1', supplierSku: 'SYN-1', sellUnit, synthetic: true });

/** One line of a built-in assembly, evaluated with its default parameters and the given facts. */
function line(assemblyId: string, item: string, facts: Record<string, number>) {
  const a = assemblyById(assemblyId)!;
  const l = a.lines.find((x) => x.item === item)!;
  const params = Object.fromEntries(Object.entries(effectiveParams(a)).map(([k, p]) => [k, p.value as number]));
  const required = evaluateFormula(parseFormula(l.formula!), { ...params, ...facts });
  const waste = l.waste ? (params[l.waste] as number) : 0;
  return { required, waste };
}

describe('§19 spray foam: 1,000 sf flat surface, 2.5 in closed-cell', () => {
  // board feet = 1,000 sf × 2.5 in = 2,500; with 10 % waste 2,750; kits of 500 usable bf: 5.5 → 6
  const { required, waste } = line('container.interior-finish', 'insulation.spray-foam', { wallNet: 0, ceiling: 1000, foamThickness_in: 2.5 });

  it('2,500 board feet before waste, the assembly’s default waste is 10 %', () => {
    expect(required).toBe(2500);
    expect(waste).toBe(0.1);
  });

  it('2,750 board feet with waste; six kits at 500 usable board feet per kit', () => {
    const p = calculatePurchase({
      required: { value: required, unit: 'bf' },
      waste: { factor: waste, source: { kind: 'user', ref: 'assembly default' } },
      offer: offer({ unit: 'kit', coverage: { value: 500, unit: 'bf' }, verification: ver }),
      price: null,
      now: NOW,
    });
    expect(p.withWaste.value).toBe(2750);
    expect(p.packsExact).toBe(5.5);
    expect(p.packs).toBe(6);
  });
});

describe('§19 rigid board: 1,000 sf with 4 × 8 sheets and 10 % waste', () => {
  // sheets = ⌈1,000 × 1 layer × 1.10 / 32⌉ = ⌈34.375⌉ = 35
  const { required, waste } = line('container.interior-rigid-board', 'insulation.rigid-board', { wallNet: 0, ceiling: 1000, layers: 1 });

  it('35 individual sheets', () => {
    expect(required).toBe(1000);
    const p = calculatePurchase({ required: { value: required, unit: 'sf' }, waste: { factor: waste, source: { kind: 'user', ref: 'assembly default' } }, offer: offer({ unit: 'sheet', coverage: { value: 32, unit: 'sf' }, verification: ver }), price: null, now: NOW });
    expect(p.packs).toBe(35);
  });

  it('sold in bundles of 4 sheets (128 sf): ⌈1,100 / 128⌉ = ⌈8.59⌉ = 9 bundles (36 sheets); in bundles of 10 (320 sf): 4 bundles', () => {
    const buy = (n: number) =>
      calculatePurchase({ required: { value: required, unit: 'sf' }, waste: { factor: waste, source: { kind: 'user', ref: 'assembly default' } }, offer: offer({ unit: 'bundle', coverage: { value: 32 * n, unit: 'sf' }, verification: ver }), price: null, now: NOW });
    expect(buy(4).packs).toBe(9);
    expect(buy(4).purchased!.value).toBe(1152); // 36 sheets
    expect(buy(10).packs).toBe(4);
  });

  it('two layers double the board: ⌈2,000 × 1.10 / 32⌉ = ⌈68.75⌉ = 69 sheets', () => {
    const two = line('container.interior-rigid-board', 'insulation.rigid-board', { wallNet: 0, ceiling: 1000, layers: 2 });
    const p = calculatePurchase({ required: { value: two.required, unit: 'sf' }, waste: { factor: two.waste, source: { kind: 'user', ref: 'x' } }, offer: offer({ unit: 'sheet', coverage: { value: 32, unit: 'sf' }, verification: ver }), price: null, now: NOW });
    expect(p.packs).toBe(69);
  });
});

describe('§19 a 4 × 4 ft exterior window in a container wall', () => {
  const FT = 304.8;
  const design = (withWindow: boolean): Design => {
    const d = emptyDesign('window test', NOW);
    d.entities.c = { id: 'c', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    if (withWindow) d.entities.w = { id: 'w', kind: 'opening', levelId: 'ground', type: 'window', hostId: 'c', side: 'N', offsetMm: 4000, widthMm: 4 * FT, heightMm: 4 * FT, sillMm: 900 };
    return d;
  };
  const rec = (d: Design, item: string) => computeTakeoffV2(d).records.filter((r) => r.itemKey === item);

  it('16 sf of steel removed and 16 lf of nominal opening perimeter (2 × (4 + 4))', () => {
    const d = design(true);
    expect(rec(d, 'container.panel-removed').map((r) => r.required)).toEqual([16]);
    expect(rec(d, 'steel.cut-perimeter').map((r) => r.required)).toEqual([16]);
  });

  it('the exterior wall coverage loses exactly 16 sf', () => {
    const skin = (d: Design) => rec(d, 'container.skin-walls').reduce((t, r) => t + (r.required ?? 0), 0);
    expect(skin(design(false)) - skin(design(true))).toBeCloseTo(16, 6);
  });

  it('it is counted as exterior (a container wall facing outdoors): it takes exterior trim and flashing', () => {
    // exterior trim's condition is exteriorTrim × exterior; 2 × (4 + 4) = 16 lf
    expect(rec(design(true), 'trim.exterior').map((r) => [r.subject.id, r.required])).toEqual([['w', 16]]);
    // flashing tape today: 2 × (w + h) + 4 laps of 9 in = 16 + 3 = 19 lf (one line; separate sill, jamb
    // and head components are part of the waterproofing milestone)
    expect(rec(design(true), 'flashing.tape').map((r) => r.required)).toEqual([19]);
  });
});
