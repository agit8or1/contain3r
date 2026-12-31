/**
 * Sheet-size optimisation (data-sources directive §7, master directive §14/§17). Expected counts
 * are worked by hand in the comments.
 */
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, sampleDesign } from '@contain3r/model/v4';
import { SHEET_SIZES, bestCuts, bestLayout, boardSurfaces, computeTakeoffV2, cutSurface, layoutSurface, planSheets, sheetSavings, type BoardSurface, type SheetSize } from '../src/index.js';

const size = (id: string) => SHEET_SIZES.find((s) => s.id === id)! as SheetSize;
const wall = (runMm: number, acrossMm: number, id = 'w'): BoardSurface => ({ id, label: id, kind: 'wall', runMm, acrossMm, from: 'test' });

describe('sheet layout', () => {
  // a 20 ft container side wall, 5,898 × 2,393 mm
  const side = wall(5898, 2393);

  it('4 × 8 ft vertical: ⌈5898 / 1219.2⌉ = 5 strips, one sheet each (2393 ≤ 2438.4), no butt joints', () => {
    expect(layoutSurface(side, size('4x8'), 'vertical')).toMatchObject({ sheets: 5, buttJoints: 0, strips: 5 });
  });

  it('4 × 8 ft horizontal: 2 strips of 5898 = 2 sheets + 1021.2 each; the second cut comes from the first offcut (1417.2) → 5 sheets, 4 joints', () => {
    expect(layoutSurface(side, size('4x8'), 'horizontal')).toMatchObject({ sheets: 5, buttJoints: 4, strips: 2 });
    expect(bestLayout(side, size('4x8')).orientation).toBe('vertical'); // same sheets, fewer joints
  });

  it('4 × 10 ft: vertical wastes 655 mm a sheet (5 sheets); horizontal is 1 + 2850 in the first strip; 198 mm from its joint is too near for the next, which begins with half a sheet: 1524 + 3048 + 1326, the last from the other half → 4 sheets', () => {
    expect(layoutSurface(side, size('4x10'), 'vertical').sheets).toBe(5);
    expect(layoutSurface(side, size('4x10'), 'horizontal')).toMatchObject({ sheets: 4, buttJoints: 3 });
    expect(bestLayout(side, size('4x10'))).toMatchObject({ orientation: 'horizontal', sheets: 4 });
  });

  it('a strip taller than the sheet: 2 strips of 3000 from 4 × 8: 1 + 561.6 cut; the second cut comes from the 1876.8 offcut → 3 sheets, 2 joints; horizontal 3 sheets, 0 joints', () => {
    const tall = wall(2438.4, 3000);
    expect(layoutSurface(tall, size('4x8'), 'vertical')).toMatchObject({ sheets: 3, buttJoints: 2 });
    expect(layoutSurface(tall, size('4x8'), 'horizontal')).toMatchObject({ sheets: 3, buttJoints: 0 });
    expect(bestLayout(tall, size('4x8')).orientation).toBe('horizontal');
  });

  it('empty or degenerate surfaces take no sheets', () => {
    expect(layoutSurface(wall(0, 2400), size('4x8'), 'vertical').sheets).toBe(0);
    expect(layoutSurface(wall(3000, Number.NaN), size('4x8'), 'horizontal').sheets).toBe(0);
  });
});

describe('plan across sizes', () => {
  it('one container side wall: 4 × 8 and 4 × 10 both buy 160 sf (5 × 32, 4 × 40); 4 × 8 wins on joints; both reach the area bound', () => {
    const plan = planSheets([wall(5898, 2393)], SHEET_SIZES.filter((s) => s.system === 'imperial'));
    const r = Object.fromEntries(plan.results.map((x) => [x.size.id, x]));
    expect(r['4x8']).toMatchObject({ sheets: 5, lowerBound: 5, proven: true, buttJoints: 0 }); // 14.114 m² / 2.973 = 4.75
    expect(r['4x10']).toMatchObject({ sheets: 4, lowerBound: 4, proven: true }); // 14.114 / 3.716 = 3.80
    expect(r['4x8']!.boardAreaM2).toBeCloseTo(r['4x10']!.boardAreaM2, 6);
    expect(plan.recommended).toBe('4x8');
    expect(r['4x8']!.waste).toBeCloseTo(1 - (5.898 * 2.393) / (5 * 1.21920 * 2.43840), 6);
  });

  it('a result above the area bound is labelled heuristic, never proven', () => {
    // three 1 m × 1 m patches: one sheet each; the bound is ⌈3 m² / 2.973 m²⌉ = 2
    const plan = planSheets([wall(1000, 1000, 'a'), wall(1000, 1000, 'b'), wall(1000, 1000, 'c')], [size('4x8')]);
    expect(plan.results[0]).toMatchObject({ sheets: 3, lowerBound: 2, proven: false });
  });

  it('a 20 ft standard interior (5898 × 2352 × 2393): 4 × 8 → sides 5 + 5, ends 2 + 2, ceiling 5 = 19 (bound ⌈53.357 / 2.973⌉ = 18, heuristic); 4 × 10 → 4 + 4 + 2 + 2 + 4 = 16 but more board; 4 × 8 is recommended', () => {
    const [L, W, H] = [5898, 2352, 2393];
    const box: BoardSurface[] = [wall(L, H, 's1'), wall(L, H, 's2'), wall(W, H, 'e1'), wall(W, H, 'e2'), { id: 'c', label: 'c', kind: 'ceiling', runMm: L, acrossMm: W, from: 'test' }];
    const plan = planSheets(box, SHEET_SIZES.filter((z) => z.system === 'imperial'));
    const r = Object.fromEntries(plan.results.map((x) => [x.size.id, x]));
    expect(r['4x8']).toMatchObject({ sheets: 19, lowerBound: 18, proven: false });
    expect(r['4x9']!.sheets).toBe(19);
    expect(r['4x10']!.sheets).toBe(16);
    expect(r['4x12']!.sheets).toBe(16);
    expect(plan.recommended).toBe('4x8'); // 56.5 m² against 59.5 (4 × 10), 63.5 (4 × 9), 71.3 (4 × 12)
  });

  it('nothing boarded: no recommendation', () => {
    expect(planSheets([]).recommended).toBeNull();
  });
});

describe('surfaces from a design', () => {
  it('containers give two side walls, two end walls and a ceiling at the interior size; removed walls shorten the side walls; interior walls give a face per boarded side', () => {
    const doc = sampleDesign('demonstration-home')!;
    const t = computeTakeoffV2(doc);
    const { surfaces, skipped } = boardSurfaces(doc, t);
    expect(skipped).toEqual([]);
    const containers = Object.values(doc.entities).filter((e) => e.kind === 'container');
    for (const c of containers) {
      if (c.kind !== 'container' || c.spec === 'custom') continue;
      const mine = surfaces.filter((s) => s.id.startsWith(`container:${c.id}:`));
      if (!mine.length) continue; // no board in its interior assembly
      const i = CONTAINER_SPECS[c.spec].interior;
      // side walls removed along their whole length are left out
      const faces = mine.map((s) => s.id.split(':').pop()!);
      expect(faces.filter((f) => f.startsWith('end'))).toEqual(['end1', 'end2']);
      expect(faces.at(-1)).toBe('ceiling');
      expect(mine.every((s) => s.runMm > 0)).toBe(true);
      const ceiling = mine.find((s) => s.kind === 'ceiling')!;
      expect([ceiling.runMm, ceiling.acrossMm]).toEqual([i.lengthMm, i.widthMm]);
      for (const s of mine.filter((x) => x.kind === 'wall')) expect(s.acrossMm).toBe(i.heightMm);
      // the walls' run equals the net perimeter the takeoff reports
      const per = t.records.find((r) => r.subject.id === c.id && r.inputs.perimeterNet)!.inputs.perimeterNet!.value * 304.8;
      const run = mine.filter((x) => x.kind === 'wall').reduce((s, x) => s + x.runMm, 0);
      expect(run).toBeCloseTo(per, 3);
    }
    // the demonstration home has wall removals: some container has fewer than two side walls left
    const sidesOf = (id: string) => surfaces.filter((s) => s.id.startsWith(`container:${id}:side`)).length;
    expect(containers.some((c) => surfaces.some((s) => s.id.startsWith(`container:${c.id}:`)) && sidesOf(c.id) < 2)).toBe(true);
    // the surfaces cover the takeoff's board area plus at most the openings (boarded over, then
    // cut out; an opening in an interior wall is boarded on both faces)
    const area = surfaces.reduce((s, x) => s + x.runMm * x.acrossMm, 0) / 92903.04;
    const board = t.records.filter((r) => r.itemKey === 'drywall.gypsum-board').reduce((s, r) => s + (r.required ?? 0), 0);
    const openings = Object.values(doc.entities).reduce((s, e) => s + (e.kind === 'opening' ? (2 * e.widthMm * e.heightMm) / 92903.04 : 0), 0);
    expect(area).toBeGreaterThanOrEqual(board - 0.01);
    expect(area - board).toBeLessThanOrEqual(openings + 0.01);
    expect(area - board).toBeGreaterThan(0);
  });
});

describe('cutting diagram', () => {
  it('a 20 ft side wall in 4 × 10 ft, horizontal: one whole sheet and a 2,850 mm cut; the second strip begins with half a sheet, so that no two ends meet in line, and ends with a piece of the other half', () => {
    const c = cutSurface(wall(5898, 2393), size('4x10'), 'horizontal');
    // strip 0 at the floor (y 0, 1,219.2 high), strip 1 above it ripped to 2,393 − 1,219.2 = 1,173.8
    expect(c.pieces.map((p) => [p.strip, p.sheet, p.cut, Math.round(p.x), Math.round(p.w), Math.round(p.y), Math.round(p.h), p.ripped])).toEqual([
      [0, 1, 'whole', 0, 3048, 0, 1219, false],
      [0, 2, 'new', 3048, 2850, 0, 1219, false],
      [1, 3, 'new', 0, 1524, 1219, 1174, true],
      [1, 4, 'whole', 1524, 3048, 1219, 1174, true],
      [1, 3, 'offcut', 4572, 1326, 1219, 1174, true],
    ]);
    expect(c.offcutsMm).toEqual([]);
  });

  it('an offcut is reused: 2 strips of 3,000 mm from 4 × 8 vertical; strip 2 begins with its 561.6 mm piece, from sheet 2', () => {
    const c = cutSurface(wall(2438.4, 3000), size('4x8'), 'vertical');
    expect(c.pieces.map((p) => [p.strip, p.sheet, p.cut])).toEqual([
      [0, 1, 'whole'],
      [0, 2, 'new'],
      [1, 2, 'offcut'],
      [1, 3, 'whole'],
    ]);
  });

  it('the pieces of every surface of the demonstration home tile it exactly, and number the sheets the count reports', () => {
    const doc = sampleDesign('demonstration-home')!;
    const { surfaces } = boardSurfaces(doc, computeTakeoffV2(doc));
    for (const s of surfaces)
      for (const z of [size('4x8'), size('4x12'), size('1200x2700')]) {
        const c = bestCuts(s, z);
        expect(c.sheets).toBe(bestLayout(s, z).sheets);
        expect(new Set(c.pieces.map((p) => p.sheet)).size).toBe(c.sheets);
        expect(c.pieces.reduce((a, p) => a + p.w * p.h, 0)).toBeCloseTo(s.runMm * s.acrossMm, 0);
        for (const p of c.pieces) {
          expect(p.x + p.w).toBeLessThanOrEqual(s.runMm + 1e-6);
          expect(p.y + p.h).toBeLessThanOrEqual(s.acrossMm + 1e-6);
        }
      }
  });
});

describe('potential saving', () => {
  it('10 × 4 ft: one sheet of 10 ft (40 sf) in place of two of 8 ft (64 sf) saves 24 sf', () => {
    const s = [wall(3048, 1219.2)];
    const r = sheetSavings(planSheets(s, [size('4x8'), size('4x10')]))!;
    expect(r.against.id).toBe('4x8');
    expect(r.savedM2).toBeCloseTo((24 * 304.8 * 304.8) / 1e6, 6);
    expect(r.reusableM2).toBe(0);
    // 8 ft alone: nothing to compare with. Hung upright without a joint: 4 ft and 4 ft from one sheet, 4 ft from the next, so 4 × 4 ft is left
    const one = sheetSavings(planSheets(s, [size('4x8')]))!;
    expect(one.savedM2).toBe(0);
    expect(one.reusableM2).toBeCloseTo(1.2192 * 1.2192, 6);
  });
  it('without a surface there is nothing to say', () => expect(sheetSavings(planSheets([]))).toBeNull());
});
