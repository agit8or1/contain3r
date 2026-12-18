/**
 * Labour and equipment rate library (construction estimating directive §12, milestone 4).
 * Every rate and price here is a SYNTHETIC test figure, not a market rate; totals are worked out
 * by hand in the comments.
 */
import { describe, expect, it } from 'vitest';
import {
  emptyDesign,
  parseDesignFile,
  rateSummary,
  rateTemplateCsv,
  ratesFromCsv,
  ratesToCsv,
  serializeDesignV4,
  validateDesign,
  type ContractorPrice,
  type RateItemInput,
  type RateLine,
} from '@contain3r/model/v4';
import { EditorStore, importRateLines, removeRateLine, setContractorPrice, setRateLine } from '../src/index.js';

const item = (itemKey: string, unit: string, withWaste: number, trade = 'fabrication', gaps = 0): RateItemInput => ({ itemKey, label: itemKey, unit, withWaste, trade, gaps });
const ITEMS: RateItemInput[] = [
  item('crew.steel-cutting', 'hr', 8),
  item('labor.steel-cutting', 'hr', 16),
  item('equipment.plasma-cutter', 'hr', 8),
  item('crew.edge-grinding', 'hr', 4),
  item('labor.edge-grinding', 'hr', 8),
  item('labor.panel-handling', 'hr', 1),
  item('disposal.steel-scrap', 'lb', 384),
  item('drywall.board', 'sf', 400, 'drywall'),
  item('framing.plate', 'lf', 120, 'framing'),
];
const APPROVED = [
  { itemKey: 'drywall.board', extendedCents: 60_000 },
  { itemKey: 'framing.plate', extendedCents: 40_000 },
];
const L = (id: string, r: Omit<RateLine, 'id' | 'diy' | 'include' | 'priceClass'> & Partial<RateLine>): RateLine => ({ id, diy: false, include: true, priceClass: 'estimate', ...r });
const ELECTRIC: ContractorPrice = { id: 'el', trade: 'electrical', basis: 'quote', amountCents: 500_000, includesMaterials: true, include: true };

const LIB: Record<string, RateLine> = {
  a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting', 'labor.edge-grinding'], rateCents: 6_500 }),
  b: L('b', { category: 'equipment', unit: 'day', hoursPerDay: 8, items: ['equipment.plasma-cutter'], rateCents: 12_000, minimumCents: 15_000 }),
  c: L('c', { category: 'owner-labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.panel-handling'], rateCents: 3_000, diy: true }),
  d: L('d', { category: 'disposal', unit: 'lb', items: ['disposal.steel-scrap'], rateCents: 10 }),
  e: L('e', { category: 'mobilization', unit: 'lump', rateCents: 50_000, priceClass: 'quote' }),
  f: L('f', { category: 'sales-tax', unit: 'percent', percentBp: 700, percentOf: 'materials' }),
  g: L('g', { category: 'owner-materials', unit: 'ea', items: ['framing.plate'] }),
  h: L('h', { category: 'contingency', unit: 'percent', percentBp: 1_000, percentOf: 'costs' }),
  i: L('i', { category: 'permit', unit: 'lump', rateCents: 80_000, priceClass: 'allowance' }),
  j: L('j', { category: 'permit', unit: 'lump', rateCents: 65_000, priceClass: 'quote', replaces: 'i' }),
};

describe('rate summary (hand-checked)', () => {
  const s = rateSummary(LIB, ITEMS, { approved: APPROVED, contractors: { el: ELECTRIC } });
  const line = (id: string) => s.lines.find((l) => l.id === id)!;

  it('labour: (16 + 8) labour-hours × $65.00 = $1,560.00; DIY panel handling costs nothing, worth 1 × $30', () => {
    expect(line('a')).toMatchObject({ status: 'priced', quantity: 24, costCents: 156_000 });
    expect(line('c')).toMatchObject({ status: 'diy', costCents: 0, ownerValueCents: 3_000 });
    expect(s.labourCents).toBe(156_000);
    expect(s.ownerValueCents).toBe(3_000);
  });

  it('equipment: 8 hr ÷ 8 hr a day = 1 day × $120 = $120, raised to the $150 minimum', () => {
    expect(line('b')).toMatchObject({ status: 'priced', quantity: 1, costCents: 15_000, minimumApplied: true });
    expect(s.equipmentCents).toBe(15_000);
  });

  it('other: disposal 384 lb × $0.10 = $38.40, mobilization $500, permit quote $650 replaces the $800 allowance', () => {
    expect(line('d').costCents).toBe(3_840);
    expect(line('i').status).toBe('replaced');
    expect(line('j').costCents).toBe(65_000);
    expect(s.otherCents).toBe(3_840 + 50_000 + 65_000); // 118,840
  });

  it('owner-supplied framing ($400) comes off the materials: $1,000 − $400 = $600; sales tax 7 % of $600 = $42', () => {
    expect(s.ownerSuppliedCents).toBe(40_000);
    expect(s.materialsCents).toBe(60_000);
    expect(line('f').costCents).toBe(4_200);
  });

  it('contingency 10 % of costs $8,498.40 (600 + 1,560 + 150 + 1,188.40 + 5,000) = $849.84; no compounding', () => {
    expect(line('h').costCents).toBe(84_984);
    expect(s.adjustmentCents).toBe(4_200 + 84_984);
  });

  it('total $9,390.24, complete; crew-hours and labour-hours kept apart', () => {
    // 600 + 1,560 + 150 + 1,188.40 + 5,000 + 42 + 849.84
    expect(s.totalCents).toBe(939_024);
    expect(s.complete).toBe(true);
    expect(s.unpricedHours).toEqual([]);
    expect(s.hours).toEqual({ crew: 12, labour: 25, equipment: 8, owner: 1 });
  });

  it('installed totals by trade: fabrication $1,560 + $150 + $38.40; owner-supplied framing has no material cost', () => {
    const fab = s.byTrade.find((t) => t.key === 'fabrication')!;
    expect(fab).toMatchObject({ labourCents: 156_000, equipmentCents: 15_000, otherCents: 3_840, installedCents: 174_840 });
    expect(s.byTrade.find((t) => t.key === 'framing')!.installedCents).toBe(0);
    expect(s.byTrade.find((t) => t.key === 'drywall')!.installedCents).toBe(60_000);
    // the labour line is shared by quantity: 16/24 and 8/24 of $1,560
    expect(s.byItem.find((r) => r.key === 'labor.steel-cutting')!.labourCents).toBe(104_000);
    expect(s.byItem.find((r) => r.key === 'labor.edge-grinding')!.labourCents).toBe(52_000);
  });

  it('price classes: quotes $500 + $650, estimates the rest, nothing for the replaced allowance', () => {
    expect(s.byClass.quote).toBe(115_000);
    expect(s.byClass.allowance).toBeUndefined();
  });
});

describe('rates never invent or hide a price', () => {
  it('a rate without an amount is not priced, and the total is incomplete (never $0)', () => {
    const s = rateSummary({ a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting'] }) }, ITEMS, { approved: APPROVED });
    expect(s.lines[0]).toMatchObject({ status: 'not-priced', costCents: null });
    expect(s.complete).toBe(false);
    expect(s.unpriced).toBe(1);
  });

  it('hours no rate prices are listed once per task (labour-hours, not also its crew-hours), equipment apart', () => {
    const s = rateSummary({}, ITEMS, { approved: APPROVED });
    expect(s.unpricedHours.map((h) => h.itemKey).sort()).toEqual(['equipment.plasma-cutter', 'labor.edge-grinding', 'labor.panel-handling', 'labor.steel-cutting']);
    expect(s.complete).toBe(false);
  });

  it('a crew-hour rate never prices labour-hours (and the reverse)', () => {
    const s = rateSummary(
      {
        a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'crew-hour', items: ['labor.steel-cutting'], rateCents: 13_000 }),
        b: L('b', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['crew.steel-cutting'], rateCents: 6_500 }),
        c: L('c', { category: 'labour', unit: 'hr', items: ['labor.steel-cutting'], rateCents: 6_500 }),
      },
      ITEMS,
    );
    expect(s.lines.map((l) => l.status)).toEqual(['hour-basis', 'hour-basis', 'hour-basis']);
    expect(s.labourCents).toBe(0);
  });

  it('a crew-hour rate prices crew-hours: 8 crew-hours × $130 = $1,040; its labour-hours are then not unpriced', () => {
    const s = rateSummary({ a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'crew-hour', items: ['crew.steel-cutting'], rateCents: 13_000 }) }, ITEMS);
    expect(s.labourCents).toBe(104_000);
    expect(s.unpricedHours.map((h) => h.itemKey)).not.toContain('labor.steel-cutting');
  });

  it('units must match: a square-foot rate on hours is not priced', () => {
    const s = rateSummary({ a: L('a', { category: 'labour', unit: 'sf', items: ['labor.steel-cutting'], rateCents: 100 }) }, ITEMS);
    expect(s.lines[0]!.status).toBe('unit-mismatch');
  });

  it('a day rate needs the hours in a hire day (no default); 12 hr ÷ 8 = 1.5 → 2 days', () => {
    const items = [item('equipment.plasma-cutter', 'hr', 12)];
    expect(rateSummary({ b: L('b', { category: 'equipment', unit: 'day', items: ['equipment.plasma-cutter'], rateCents: 12_000 }) }, items).lines[0]!.status).toBe('needs-hours-per-day');
    const s = rateSummary({ b: L('b', { category: 'equipment', unit: 'day', hoursPerDay: 8, items: ['equipment.plasma-cutter'], rateCents: 12_000 }) }, items);
    expect(s.lines[0]).toMatchObject({ quantity: 2, costCents: 24_000 });
  });

  it('a quantity with gaps makes the total incomplete; items removed from the design leave no quantity', () => {
    const s = rateSummary({ a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting'], rateCents: 6_500 }) }, [item('labor.steel-cutting', 'hr', 4, 'fabrication', 1)], { approved: [] });
    expect(s.lines[0]!.quantityIncomplete).toBe(true);
    expect(s.complete).toBe(false);
    expect(rateSummary({ a: L('a', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['gone.item'], rateCents: 6_500 }) }, ITEMS).lines[0]!.status).toBe('no-quantity');
  });

  it('a percentage of costs is incomplete when there is no products check', () => {
    const s = rateSummary({ h: L('h', { category: 'contingency', unit: 'percent', percentBp: 1_000, percentOf: 'costs' }) }, [], {});
    expect(s.lines[0]!.formula).toMatch(/incomplete/);
    expect(s.complete).toBe(false);
  });

  it('scrap credit is subtracted: 384 lb × $0.05 = −$19.20', () => {
    const s = rateSummary({ k: L('k', { category: 'scrap-credit', unit: 'lb', items: ['disposal.steel-scrap'], rateCents: 5 }) }, ITEMS);
    expect(s.otherCents).toBe(-1_920);
  });
});

describe('double charging with contractors', () => {
  const steel: ContractorPrice = { id: 'st', trade: 'steel', basis: 'quote', amountCents: 300_000, includesMaterials: false, include: true };
  const lab = L('a', { category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: ['labor.steel-cutting'], rateCents: 6_500 });

  it('labour on items a contractor trade covers is flagged, never removed', () => {
    const s = rateSummary({ a: lab }, ITEMS, { contractors: { st: steel } });
    expect(s.lines[0]!.possibleDoubleCharge).toEqual(['st']);
    expect(s.doubleCharge).toBe(1);
    expect(s.labourCents).toBe(104_000);
  });

  it('marked as in the contractor’s price: not counted; once the contractor is left out it counts again', () => {
    const s = rateSummary({ a: { ...lab, coveredBy: 'st' } }, ITEMS, { contractors: { st: steel } });
    expect(s.lines[0]!.status).toBe('covered');
    expect(s.labourCents).toBe(0);
    expect(s.totalCents).toBe(300_000);
    const off = rateSummary({ a: { ...lab, coveredBy: 'st' } }, ITEMS, { contractors: { st: { ...steel, include: false } } });
    expect(off.labourCents).toBe(104_000);
  });
});

describe('rate commands', () => {
  it('add, change, remove: one undo step each; saved and opened again', () => {
    const s = new EditorStore(emptyDesign('r'));
    expect(s.execute(setRateLine({ category: 'labour', unit: 'hr', hourBasis: 'labour-hour', rateCents: 6_500, priceClass: 'estimate', diy: false, include: true, label: 'Welder' }))).toMatchObject({ ok: true });
    const id = Object.keys(s.doc.rates!)[0]!;
    s.execute(setRateLine({ ...s.doc.rates![id]!, rateCents: 7_000 }));
    expect(s.doc.rates![id]!.rateCents).toBe(7_000);
    s.undo();
    expect(s.doc.rates![id]!.rateCents).toBe(6_500);
    const parsed = parseDesignFile(serializeDesignV4(s.doc));
    expect(parsed.ok && parsed.design.rates).toEqual(s.doc.rates);
    s.execute(removeRateLine(id));
    expect(s.doc.rates).toBeUndefined();
    s.undo();
    expect(s.doc.rates![id]!.label).toBe('Welder');
  });

  it('rejects inconsistent lines without changing the design', () => {
    const s = new EditorStore(emptyDesign('r'));
    const base = { priceClass: 'estimate', diy: false, include: true } as const;
    expect(s.execute(setRateLine({ ...base, category: 'sales-tax', unit: 'percent', rateCents: 100 }))).toMatchObject({ ok: false });
    expect(s.execute(setRateLine({ ...base, category: 'labour', unit: 'hr', percentBp: 100 }))).toMatchObject({ ok: false });
    expect(s.execute(setRateLine({ ...base, category: 'overhead', unit: 'hr' }))).toMatchObject({ ok: false });
    expect(s.execute(setRateLine({ ...base, category: 'owner-labour', unit: 'hr' }))).toMatchObject({ ok: false, error: expect.stringMatching(/DIY/) });
    expect(s.execute(setRateLine({ ...base, category: 'labour', unit: 'hr', rateCents: -1 }))).toMatchObject({ ok: false });
    expect(s.execute(setRateLine({ ...base, category: 'labour', unit: 'hr', coveredBy: 'nobody' }))).toMatchObject({ ok: false, error: expect.stringMatching(/contractor/) });
    expect(s.execute(setRateLine({ ...base, category: 'permit', unit: 'lump', replaces: 'missing' }))).toMatchObject({ ok: false });
    expect(s.doc.rates).toBeUndefined();
  });

  it('covered by a real contractor line; removing a replaced line clears the link', () => {
    const s = new EditorStore(emptyDesign('r'));
    s.execute(setContractorPrice({ trade: 'steel', basis: 'quote', includesMaterials: false, include: true }));
    const cid = Object.keys(s.doc.contractors!)[0]!;
    expect(s.execute(setRateLine({ category: 'labour', unit: 'hr', priceClass: 'estimate', diy: false, include: true, coveredBy: cid }))).toMatchObject({ ok: true });
    s.execute(setRateLine({ category: 'permit', unit: 'lump', rateCents: 80_000, priceClass: 'allowance', diy: false, include: true }));
    const allowance = Object.values(s.doc.rates!).find((r) => r.category === 'permit')!.id;
    s.execute(setRateLine({ category: 'permit', unit: 'lump', rateCents: 65_000, priceClass: 'quote', diy: false, include: true, replaces: allowance }));
    s.execute(removeRateLine(allowance));
    expect(Object.values(s.doc.rates!).some((r) => r.replaces)).toBe(false);
  });

  it('an invalid line in a file is dropped with a warning', () => {
    const d = { ...emptyDesign('r'), rates: { e: LIB.e!, bad: { ...LIB.f!, id: 'bad', rateCents: 5 } } };
    const v = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(Object.keys(v.design.rates!)).toEqual(['e']);
    expect(v.issues.some((w) => w.path === 'rates.bad')).toBe(true);
  });
});

describe('rate-entry CSV', () => {
  it('round trip: the library written and read again is the same', () => {
    const r = ratesFromCsv(ratesToCsv(LIB));
    expect(r.errors).toEqual([]);
    expect(Object.fromEntries(r.lines.map((l) => [l.id, l]))).toEqual(LIB);
  });

  it('the template lists labour and equipment hours with EMPTY rates, then fees and percentages', () => {
    const csv = rateTemplateCsv(ITEMS);
    const r = ratesFromCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.lines.every((l) => l.rateCents === undefined && l.percentBp === undefined)).toBe(true);
    expect(r.lines.filter((l) => l.category === 'labour').map((l) => l.items![0])).toEqual(['labor.steel-cutting', 'labor.edge-grinding', 'labor.panel-handling']);
    expect(r.lines.filter((l) => l.category === 'equipment').map((l) => l.items![0])).toEqual(['equipment.plasma-cutter']);
    expect(r.lines.map((l) => l.category)).toContain('contingency');
  });

  it('bad rows are reported by row and skipped; a formula-like cell is guarded', () => {
    const csv = 'category,unit,rate_dollars,label\nlabour,hr,abc,x\nlabour,furlong,10,y\nlabour,hr,85,"=HYPERLINK(""x"")"\n';
    const r = ratesFromCsv(csv);
    expect(r.errors.map((e) => e.row)).toEqual([2, 3]);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatchObject({ id: 'csv-4', rateCents: 8_500, label: '=HYPERLINK("x")' });
    expect(ratesToCsv({ x: r.lines[0]! })).toContain(`"'=HYPERLINK(""x"")"`);
    expect(ratesFromCsv(ratesToCsv({ x: r.lines[0]! })).lines[0]!.label).toBe('=HYPERLINK("x")');
  });

  it('import is one undo step; an existing id is replaced', () => {
    const s = new EditorStore(emptyDesign('r'));
    s.execute(importRateLines(Object.values(LIB).filter((l) => !l.replaces)));
    expect(Object.keys(s.doc.rates!)).toHaveLength(9);
    s.execute(importRateLines([{ ...LIB.e!, rateCents: 55_000 }]));
    expect(s.doc.rates!.e!.rateCents).toBe(55_000);
    s.undo();
    s.undo();
    expect(s.doc.rates).toBeUndefined();
  });
});
