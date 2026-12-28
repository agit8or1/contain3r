/**
 * Linear stock cut lists (HANDOFF item 1). Expected counts are worked by hand in the comments.
 * 1 ft = 304.8 mm; kerf 3.175 mm.
 */
import { describe, expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { CASING_FACE_MM, KERF_MM, LINEAR_ITEMS, WOOD_LENGTHS, computeTakeoffV2, cutStock, linearPieces, planLinear, planLinearItem, type StockLength } from '../src/index.js';

const FT = 304.8;
const stock = (id: string) => WOOD_LENGTHS.find((s) => s.id === id)! as StockLength;
const pc = (ft: number, label = `${ft} ft`) => ({ label, lengthMm: ft * FT });

describe('cutting one stock length', () => {
  it('a rest of a foot or more is kept, a shorter one is waste: 16 − 10 ft leaves 6 ft less a cut; 16 − 15.5 ft leaves nothing to keep', () => {
    expect(cutStock([pc(10)], stock('16ft')).reusableMm).toBeCloseTo(6 * FT - KERF_MM, 6);
    expect(cutStock([pc(15.5)], stock('16ft')).reusableMm).toBe(0);
  });

  it('without kerf: 10 + 6 fill one 16 ft stick exactly; 5 + 3 share a second → 2 sticks, the bound ⌈24 / 16⌉ = 2, proven', () => {
    const r = cutStock([pc(5), pc(10), pc(3), pc(6)], stock('16ft'), 0);
    expect(r).toMatchObject({ sticks: 2, lowerBound: 2, proven: true, splices: 0 });
    expect(r.cutList.map((s) => s.cuts.map((c) => c.label))).toEqual([
      ['10 ft', '6 ft'],
      ['5 ft', '3 ft'],
    ]);
    expect(r.waste).toBeCloseTo(1 - 24 / 32, 9);
  });

  it('with kerf the 6 ft no longer fits beside the 10 ft (1,825.6 mm left, 1,832.0 needed): 10 + 5, then 6 + 3 → still 2 sticks', () => {
    const r = cutStock([pc(5), pc(10), pc(3), pc(6)], stock('16ft'));
    expect(r.sticks).toBe(2);
    expect(r.cutList.map((s) => s.cuts.map((c) => c.label))).toEqual([
      ['10 ft', '5 ft'],
      ['6 ft', '3 ft'],
    ]);
    // stick 1: 4,876.8 − (3,048 + 3.175) − (1,524 + 3.175) = 298.45
    expect(r.cutList[0]!.leftoverMm).toBeCloseTo(16 * FT - 15 * FT - 2 * KERF_MM, 6);
  });

  it('a 40 ft run from 16 ft stock: two whole sticks and an 8 ft piece → 2 splices; the 8 ft offcut takes the 7 ft piece', () => {
    const r = cutStock([pc(40, 'run'), pc(7, 'short')], stock('16ft'));
    expect(r).toMatchObject({ sticks: 3, splices: 2, lowerBound: 3, proven: true });
    expect(r.cutList[2]!.cuts.map((c) => [c.label, c.part ?? null])).toEqual([
      ['run', [3, 3]],
      ['short', null],
    ]);
  });

  it('without splicing (structural steel), a piece longer than the stock is not cut from it: listed as too long, never spliced, never proven', () => {
    const r = cutStock([pc(20, 'beam'), pc(7, 'post')], stock('16ft'), KERF_MM, { splice: false });
    expect(r).toMatchObject({ sticks: 1, splices: 0, tooLong: ['beam'], proven: false });
    expect(cutStock([pc(20, 'beam')], { id: '24ft', label: '24 ft', lengthMm: 24 * FT, system: 'imperial' }, KERF_MM, { splice: false })).toMatchObject({ sticks: 1, tooLong: [], proven: true });
  });

  it('a piece exactly the stick length takes a whole stick without a cut', () => {
    const r = cutStock([pc(8), pc(8)], stock('8ft'));
    expect(r).toMatchObject({ sticks: 2, splices: 0, proven: true });
    expect(r.cutList.every((s) => s.leftoverMm === 0)).toBe(true);
  });

  it('proven only at the bound: three 6 ft pieces from 8 ft stock take 3 sticks (bound ⌈18 / 8⌉ = 3); three 5 ft pieces also take 3 (two never share an 8 ft stick) against a bound of ⌈15 / 8⌉ = 2: heuristic', () => {
    expect(cutStock([pc(6), pc(6), pc(6)], stock('8ft'))).toMatchObject({ sticks: 3, lowerBound: 3, proven: true });
    expect(cutStock([pc(5), pc(5), pc(5)], stock('8ft'))).toMatchObject({ sticks: 3, lowerBound: 2, proven: false });
  });

  it('comparing lengths: five 5 ft pieces buy least as 16 ft sticks (three per stick)', () => {
    // 5 × 5 ft = 25 ft. 8 ft: 5 sticks (40 ft). 10 ft: 5 + 5 + kerf = 3,051.2 > 3,048 → 5 sticks (50 ft).
    // 12 ft: two per stick → 3 sticks (36 ft). 14 ft: two per stick (3,054.4 ≤ 4,267.2) → 3 (42 ft).
    // 16 ft: three per stick (4,581.5 ≤ 4,876.8) → 2 sticks (32 ft): least bought.
    const def = LINEAR_ITEMS.find((d) => d.itemKey === 'trim.baseboard')!;
    const plan = planLinearItem(def, [1, 2, 3, 4, 5].map((n) => ({ ...pc(5, `p${n}`), netMm: 5 * FT, recordId: 'r' })), WOOD_LENGTHS.filter((s) => s.system === 'imperial'));
    expect(Object.fromEntries(plan.results.map((r) => [r.stock.id, r.sticks]))).toEqual({ '8ft': 5, '10ft': 5, '12ft': 3, '14ft': 3, '16ft': 2 });
    expect(plan.recommended).toBe('16ft');
  });
});

describe('pieces from the takeoff', () => {
  const doc = sampleDesign('demonstration-home')!;
  const t = computeTakeoffV2(doc);

  it('every linear line of the demonstration home is laid out, and its pieces cover exactly what the line counts', () => {
    for (const def of LINEAR_ITEMS) {
      const { pieces, skipped } = linearPieces(doc, t, def.itemKey);
      expect(skipped, def.itemKey).toEqual([]);
      const required = t.records.filter((r) => r.itemKey === def.itemKey && (r.withWaste ?? 0) > 0).reduce((s, r) => s + (r.required ?? 0), 0);
      expect(pieces.reduce((s, p) => s + p.netMm, 0) / FT, def.itemKey).toBeCloseTo(required, 3);
    }
  });

  it('a window casing is four mitred pieces, each one casing face longer per end', () => {
    const r = t.records.find((x) => x.itemKey === 'trim.casing' && x.assembly.id.includes('window'))!;
    expect(r).toBeDefined();
    const mine = linearPieces(doc, { records: [r] }, 'trim.casing').pieces;
    const w = r.inputs.w!.value * FT;
    const h = r.inputs.h!.value * FT;
    expect(mine.map((p) => p.lengthMm)).toEqual([w + 2 * CASING_FACE_MM, w + 2 * CASING_FACE_MM, h + 2 * CASING_FACE_MM, h + 2 * CASING_FACE_MM]);
  });

  it('a line whose formula does not match its pieces is skipped with the reason, never guessed', () => {
    const r = t.records.find((x) => x.itemKey === 'trim.baseboard' && x.subject.kind === 'container')!;
    const bent = { ...r, required: (r.required ?? 0) + 5 };
    const out = linearPieces(doc, { records: [bent] }, 'trim.baseboard');
    expect(out.pieces).toEqual([]);
    expect(out.skipped[0]!.why).toContain('does not match');
  });

  it('the plan compares the imperial lengths for each item with pieces; every result buys at least the bound', () => {
    const plan = planLinear(doc, t);
    expect(plan.items.length).toBeGreaterThan(0);
    for (const it of plan.items) {
      expect(it.results.every((r) => r.stock.system === 'imperial')).toBe(true);
      for (const r of it.results) {
        expect(r.sticks).toBeGreaterThanOrEqual(r.lowerBound);
        // every piece is in the cut list once (spliced pieces once per part)
        const cuts = r.cutList.flatMap((s) => s.cuts);
        expect(cuts.reduce((s, c) => s + c.lengthMm, 0)).toBeCloseTo(r.requiredMm, 3);
        for (const s of r.cutList) expect(s.cuts.reduce((a, c) => a + c.lengthMm, 0)).toBeLessThanOrEqual(r.stock.lengthMm + 1);
      }
      expect(it.recommended).not.toBeNull();
    }
  });
});
