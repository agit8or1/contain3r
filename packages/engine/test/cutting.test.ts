/**
 * Cutting and fabrication (construction estimating directive 2026-12-18 §3): cutting methods,
 * editable production rates, consumables, grinding, temporary support, panel handling, disposal
 * and scrap credit, both steel walls of a passage, and overlapping cuts counted once.
 *
 * The rates below are TEST INPUTS chosen to give round numbers, not published or suggested
 * rates: the assemblies ship none (they are gaps until the project enters its own).
 * Every expected value is worked by hand in the comments. 1 ft = 304.8 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type HostedOpening, type JoinRemoval, type Side } from '@contain3r/model/v4';
import { TakeoffV2Engine, computeTakeoffV2, slotsForEntity, type QuantityRecord } from '../src/index.js';

const FT = 304.8;
const NOW = new Date('2026-12-18T12:00:00Z');

/** Two 40′ high cubes sharing a 40 ft wall at y = 1,219 (a's side 'S' faces b), optionally joined. */
function pair(removal?: JoinRemoval | true): Design {
  const d = emptyDesign('pair', NOW);
  d.entities.a = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
  if (removal) d.entities.j = { id: 'j', kind: 'join', levelId: 'ground', a: 'a', b: 'b', status: 'preliminary-engineering', ...(removal === true ? {} : { removal }) };
  return d;
}
/** A 3 × 6′8″ door in a's shared wall, centred on the 40 ft wall (offset 20 ft = 6,096 mm), from the floor. */
const door = (id = 'o', side: Side = 'S'): HostedOpening => ({ id, kind: 'opening', levelId: 'ground', type: 'door', hostId: 'a', side, offsetMm: 6096, widthMm: 3 * FT, heightMm: 80 * 25.4, sillMm: 0 });

// the §19 passage: 12 × 8 ft, centred on the shared wall (x −1,828.8 … 1,828.8)
const PASSAGE: JoinRemoval = { offsetMm: 6096 - 6 * FT, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT };

/** Test inputs (not published rates): see the file header. */
const RATES = { cut_lfph: 10, tipLife_lf: 40, grind_lfph: 20, discLife_lf: 50, panelWeight_psf: 2, crewSize: 2, handling_hr: 0.5 };
function withMethod(d: Design, method: string, overrides: Record<string, number> = RATES): Design {
  d.takeoff = { ...(d.takeoff ?? {}), slots: { 'cut.method': method }, overrides: { [method]: overrides } };
  return d;
}
const recs = (d: Design) => computeTakeoffV2(d).records;
const of = (d: Design, key: string): QuantityRecord[] => recs(d).filter((r) => r.itemKey === key);
const sum = (d: Design, key: string) => of(d, key).reduce((t, r) => t + (r.required ?? 0), 0);

describe('§19 passage with plasma cutting: both steel walls, every line from the cut', () => {
  const d = withMethod(pair(PASSAGE), 'cut.plasma');
  const cut = (key: string) => of(d, key).filter((r) => r.subject.kind === 'cut');

  it('the cut sees 192 sf of steel and 80 lf of cutting through both walls, one opening, two panels', () => {
    const r = cut('crew.steel-cutting')[0]!;
    expect(r.inputs.cutLen!.value).toBe(80);
    expect(cut('fabrication.panel-handling').map((x) => x.required)).toEqual([2]);
    expect(cut('fabrication.temporary-support').map((x) => x.required)).toEqual([1]);
  });

  it('cutting hours from the production rate: 80 lf ÷ 10 lf/hr = 8 crew-hours, × 2 people = 16 labour-hours', () => {
    expect(cut('crew.steel-cutting').map((x) => x.required)).toEqual([8]);
    expect(cut('labor.steel-cutting').map((x) => x.required)).toEqual([16]);
    expect(cut('equipment.plasma-cutter').map((x) => x.required)).toEqual([8]);
  });

  it('consumables: 80 lf ÷ 40 lf per set = 2 tip sets; 80 ÷ 50 = 1.6 → 2 grinding discs', () => {
    expect(cut('consumable.plasma-tips').map((x) => x.required)).toEqual([2]);
    expect(cut('consumable.grinding-disc').map((x) => x.withWaste)).toEqual([2]);
  });

  it('edge grinding 80 ÷ 20 = 4 crew-hours (8 labour-hours with 2 people); panel handling 2 × 0.5 = 1 labour-hour', () => {
    expect(cut('crew.edge-grinding').map((x) => x.required)).toEqual([4]);
    // labour-hours = 4 crew-hours × crew size 2 = 8
    expect(cut('labor.edge-grinding').map((x) => x.required)).toEqual([8]);
    expect(cut('labor.panel-handling').map((x) => x.required)).toEqual([1]);
  });

  it('removed steel to dispose of: 192 sf × 2 lb/sf = 384 lb; no credit unless scrap recovery is chosen', () => {
    expect(cut('disposal.steel-scrap').map((x) => x.required)).toEqual([384]);
    expect(cut('credit.steel-scrap')).toEqual([]);
  });

  it('scrap recovery turns the same 384 lb into a credit line and removes the disposal line', () => {
    const s = withMethod(pair(PASSAGE), 'cut.plasma', { ...RATES, scrapRecovery: 1 });
    expect(of(s, 'credit.steel-scrap').map((x) => x.required)).toEqual([384]);
    expect(of(s, 'disposal.steel-scrap')).toEqual([]);
  });

  it('temporary support is preliminary engineering', () => {
    expect(cut('fabrication.temporary-support')[0]!.confidence).toBe('preliminary-engineering');
  });

  it('no weld is assumed from the cut', () => {
    expect(recs(d).some((r) => r.itemKey.includes('weld'))).toBe(false);
  });
});

describe('methods', () => {
  it('no method chosen (the default): one gap to choose it, counts still taken off, no rates invented', () => {
    const d = pair(PASSAGE);
    const g = of(d, 'fabrication.cutting-method');
    expect(g).toHaveLength(1);
    expect(g[0]!.required).toBeNull();
    expect(sum(d, 'fabrication.panel-handling')).toBe(2);
    // the panel weight is a missing specification: a gap, never zero
    expect(of(d, 'disposal.steel-scrap')[0]!.required).toBeNull();
  });

  it('a chosen method with no rates entered: hours and consumables are gaps, not zero', () => {
    const d = withMethod(pair(PASSAGE), 'cut.abrasive', {});
    for (const k of ['crew.steel-cutting', 'labor.steel-cutting', 'equipment.angle-grinder', 'consumable.cutoff-wheel', 'crew.edge-grinding', 'labor.edge-grinding']) {
      const r = of(d, k);
      expect(r, k).toHaveLength(1);
      expect(r[0]!.required, k).toBeNull();
    }
  });

  it('mechanical and abrasive use their own equipment and consumables', () => {
    const m = withMethod(pair(PASSAGE), 'cut.mechanical', { ...RATES, bladeLife_lf: 20 });
    expect(of(m, 'equipment.metal-cutter').map((r) => r.required)).toEqual([8]);
    expect(of(m, 'consumable.cutting-blade').map((r) => r.required)).toEqual([4]); // 80 ÷ 20
    const a = withMethod(pair(PASSAGE), 'cut.abrasive', { ...RATES, wheelLife_lf: 16 });
    expect(of(a, 'consumable.cutoff-wheel').map((r) => r.required)).toEqual([5]); // 80 ÷ 16
    expect(of(a, 'equipment.plasma-cutter')).toEqual([]);
  });

  it('contractor fabrication: one opening priced from the quote, no own labour, equipment or consumables (no double charge)', () => {
    const d = withMethod(pair(PASSAGE), 'cut.contractor', { panelWeight_psf: 2 });
    expect(of(d, 'subcontract.steel-cutting').map((r) => r.required)).toEqual([1]);
    expect(recs(d).filter((r) => r.subject.kind === 'cut' && /^(labor|crew|equipment|consumable)\./.test(r.itemKey))).toEqual([]);
    // the quote includes disposal by default
    expect(of(d, 'disposal.steel-scrap')).toEqual([]);
    const own = withMethod(pair(PASSAGE), 'cut.contractor', { panelWeight_psf: 2, quoteIncludesDisposal: 0 });
    expect(of(own, 'disposal.steel-scrap').map((r) => r.required)).toEqual([384]);
  });

  it('custom method: its own rate and consumables per foot', () => {
    const d = withMethod(pair(PASSAGE), 'cut.custom', { ...RATES, cut_lfph: 16, consumable_per_lf: 0.25 });
    expect(of(d, 'crew.steel-cutting').map((r) => r.required)).toEqual([5]); // 80 ÷ 16
    expect(of(d, 'consumable.cutting-custom').map((r) => r.required)).toEqual([20]); // 80 × 0.25
  });

  it('one cut can use another method than the project (per-item choice)', () => {
    const d = withMethod(pair(PASSAGE), 'cut.plasma');
    d.takeoff!.entities = { j: { 'cut.method': 'cut.contractor' } };
    expect(of(d, 'subcontract.steel-cutting')).toHaveLength(1);
    expect(of(d, 'equipment.plasma-cutter')).toEqual([]);
  });

  it('the cutting method can be chosen for joins and for openings in container walls', () => {
    const d = pair(PASSAGE);
    d.entities.o = door();
    expect(slotsForEntity(d.entities.j!, d)).toContain('cut.method');
    expect(slotsForEntity(d.entities.o!, d)).toContain('cut.method');
  });
});

describe('openings: one wall or two, and overlaps counted once', () => {
  // the door: 3 × 6.6667 ft = 20 sf per wall; edges 2 × (3 + 6.6667) = 19.3333 ft per wall
  it('a door in an outside wall cuts one wall: 20 sf, 19.33 lf, one panel', () => {
    const d = withMethod(pair(), 'cut.plasma');
    d.entities.o = door('o', 'N');
    expect(sum(d, 'container.panel-removed')).toBeCloseTo(20, 9);
    expect(sum(d, 'steel.cut-perimeter')).toBeCloseTo(58 / 3, 9);
    expect(sum(d, 'fabrication.panel-handling')).toBe(1);
    expect(sum(d, 'crew.steel-cutting')).toBeCloseTo(58 / 3 / 10, 9);
  });

  it('the same door in the shared wall (no join) cuts both walls: 40 sf, 38.67 lf, two panels', () => {
    const d = withMethod(pair(), 'cut.plasma');
    d.entities.o = door();
    expect(sum(d, 'container.panel-removed')).toBeCloseTo(40, 9);
    expect(sum(d, 'steel.cut-perimeter')).toBeCloseTo((2 * 58) / 3, 9);
    expect(sum(d, 'fabrication.panel-handling')).toBe(2);
  });

  it('a door wholly inside the passage removes no more steel and needs no more cutting', () => {
    const d = withMethod(pair(PASSAGE), 'cut.plasma');
    d.entities.o = door();
    expect(sum(d, 'container.panel-removed')).toBeCloseTo(192, 9); // the passage only
    expect(sum(d, 'steel.cut-perimeter')).toBeCloseTo(80, 9);
    expect(sum(d, 'crew.steel-cutting')).toBeCloseTo(8, 9);
    expect(sum(d, 'fabrication.panel-handling')).toBe(2);
    expect(sum(d, 'fabrication.temporary-support')).toBe(1); // one opening, not two
    expect(sum(d, 'disposal.steel-scrap')).toBeCloseTo(384, 9);
  });

  it('a door half inside a removal is charged only its half outside, through both walls', () => {
    // removal from x = 0 to 12 ft (offset 20 ft from the wall's start at x = −20 ft); the door spans x −1.5 … 1.5 ft
    // outside part per wall: 1.5 × 6.6667 = 10 sf; new edges: bottom 1.5 + top 1.5 + left 6.6667 = 9.6667 ft
    const d = withMethod(pair({ offsetMm: 6096, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT }), 'cut.plasma');
    d.entities.o = door();
    const r = recs(d).filter((x) => x.subject.id === 'o');
    expect(r.find((x) => x.itemKey === 'container.panel-removed')!.required).toBeCloseTo(20, 9);
    expect(r.find((x) => x.itemKey === 'steel.cut-perimeter')!.required).toBeCloseTo(2 * (1.5 + 1.5 + 20 / 3), 9);
    expect(r.find((x) => x.itemKey === 'crew.steel-cutting')!.required).toBeCloseTo((2 * (3 + 20 / 3)) / 10, 9);
  });

  it('two overlapping doors: the second is charged only the steel the first left', () => {
    // first door centred at 20 ft (x −1.5 … 1.5 ft), second at 21.5 ft (x 0 … 3 ft), outside wall, one panel each
    // second: new steel 1.5 × 6.6667 = 10 sf; new edges: bottom 1.5 + top 1.5 + right 6.6667
    const d = withMethod(pair(), 'cut.plasma');
    d.entities.o1 = door('o1', 'N');
    d.entities.o2 = { ...door('o2', 'N'), offsetMm: 6096 + 1.5 * FT };
    const r = (id: string, k: string) => recs(d).find((x) => x.subject.id === id && x.itemKey === k && x.subject.kind === 'opening')!.required!;
    expect(r('o1', 'container.panel-removed')).toBeCloseTo(20, 9);
    expect(r('o2', 'container.panel-removed')).toBeCloseTo(10, 9);
    expect(r('o2', 'steel.cut-perimeter')).toBeCloseTo(1.5 + 1.5 + 20 / 3, 9);
  });

  it('deleting the removal gives the door back its full cut', () => {
    const d = withMethod(pair(PASSAGE), 'cut.plasma');
    d.entities.o = door();
    delete d.entities.j;
    expect(sum(d, 'container.panel-removed')).toBeCloseTo(40, 9);
  });
});

describe('incremental recompute follows the overlap', () => {
  it('moving the removal over the door changes the door’s net cut, and matches a full recompute', () => {
    const d = withMethod(pair({ offsetMm: 0, widthMm: 12 * FT, sillMm: 0, headMm: 8 * FT }), 'cut.plasma');
    d.entities.o = door();
    const eng = new TakeoffV2Engine();
    const first = eng.update(d, 1);
    expect(first.records.find((r) => r.subject.id === 'o' && r.itemKey === 'container.panel-removed')!.required).toBeCloseTo(40, 9);
    // the door entity is unchanged; only the join moves over it
    const j = d.entities.j!;
    const moved: Design = { ...d, entities: { ...d.entities, j: { ...(j as Extract<typeof j, { kind: 'join' }>), removal: PASSAGE } } };
    const inc = eng.update(moved, 2);
    expect(inc.recomputed).toContain('opening:o');
    expect(inc.recomputed).toContain('cut:o');
    const full = computeTakeoffV2(moved, 2);
    const strip = (rs: QuantityRecord[]) => rs.map((r) => [r.id, r.required, r.withWaste]).sort();
    expect(strip(inc.records)).toEqual(strip(full.records));
    expect(inc.records.find((r) => r.subject.id === 'o' && r.itemKey === 'container.panel-removed')!.required).toBeCloseTo(0, 9);
  });
});
