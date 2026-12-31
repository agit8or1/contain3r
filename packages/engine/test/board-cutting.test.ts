/** The owner's own limits for cutting boards go with every surface (brief of 2026-12-31, section 20). */
import { describe, expect, it } from 'vitest';
import { EditorStore, setBoardCutting } from '@contain3r/editor-core';
import { SAMPLE_DESIGNS, STOCK_SIZES, sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { SHEET_SIZES, bestCuts, boardSurfaces, computeTakeoffV2, cutAll, cutSurface, planSheets, purchaseSheetCounts, type BoardSurface } from '../src/index.js';

const size = SHEET_SIZES.find((s) => s.id === '4x8')!;
const wall = (runMm: number, more: Partial<BoardSurface> = {}): BoardSurface => ({ id: 'w', label: 'w', kind: 'wall', runMm, acrossMm: 2400, from: 't', ...more });
const thin = (s: BoardSurface) => Math.min(...cutSurface(s, size, 'vertical').pieces.map((p) => Math.min(p.w, p.h)));

describe('limits for cutting boards', () => {
  it('no piece is narrower than the one entered, and everything is covered', () => {
    const run = 2 * size.widthMm + 200;
    expect(thin(wall(run))).toBeCloseTo(200);
    const s = wall(run, { leastMm: 300 });
    expect(thin(s)).toBeGreaterThanOrEqual(300);
    expect(bestCuts(s, size).pieces.reduce((t, p) => t + p.w * p.h, 0)).toBeCloseTo(run * 2400, 0);
  });
  it('a wall narrower than that is still covered', () => {
    expect(cutSurface(wall(120, { leastMm: 300 }), size, 'vertical').pieces).toHaveLength(1);
  });
  it('an offcut too short to keep is not used again', () => {
    // 10 strips of 2,800 from 2,438 stock: each needs a piece of about 362 from an offcut
    const s = { ...wall(10 * size.widthMm), acrossMm: 2800 };
    const [few, many] = [cutSurface(s, size, 'vertical'), cutSurface({ ...s, keepMm: 1220 }, size, 'vertical')];
    expect(many.sheets).toBeGreaterThan(few.sheets);
    expect(many.offcutsMm.every((x) => x >= 1220)).toBe(true);
  });
  it('the design carries them: to the surfaces, the sheets to buy, the words, the file, and back with undo', () => {
    const d = sampleDesign('garden-studio')!;
    const st = new EditorStore(structuredClone(d));
    const before = st.doc;
    expect(st.execute(setBoardCutting({ leastMm: 250 })).ok).toBe(true);
    const own = st.doc as Design;
    const t = computeTakeoffV2(own);
    const { surfaces } = boardSurfaces(own, t);
    expect(surfaces.length).toBeGreaterThan(0);
    expect(surfaces.every((s) => s.leastMm === 250 && s.keepMm === 304.8)).toBe(true);
    const plan = planSheets(surfaces);
    expect(plan.assumptions.join(' ')).toMatch(/9\.84 in \(250 mm\), as entered/);
    expect(purchaseSheetCounts(own, t)!.sizes.map((x) => x.sheets)).toEqual(plan.results.map((r) => r.sheets));
    const read = validateDesign(JSON.parse(JSON.stringify(own)));
    expect(read.ok && read.design.boardCutting).toEqual({ leastMm: 250 });
    expect(st.execute(setBoardCutting({ leastMm: 5 })).ok).toBe(false);
    st.undo();
    expect(st.doc.boardCutting).toBeUndefined();
    expect(boardSurfaces(before, computeTakeoffV2(before)).surfaces.every((s) => s.leastMm === undefined)).toBe(true);
  });
  it('what a file holds and cannot be read is left out and named', () => {
    const r = validateDesign({ ...JSON.parse(JSON.stringify(sampleDesign('garden-studio')!)), boardCutting: { leastMm: -1, keepMm: 400, other: 3 } });
    expect(r.ok && r.design.boardCutting).toEqual({ keepMm: 400 });
    expect(r.ok && r.issues.map((x) => x.path)).toEqual(expect.arrayContaining(['boardCutting.leastMm', 'boardCutting.other']));
  });
});

describe('offcuts used on other walls, and sheets at hand', () => {
  const area = (ps: { w: number; h: number }[]) => ps.reduce((n, p) => n + p.w * p.h, 0);
  it('the sizes a project can have at hand are those of the program', () => expect(SHEET_SIZES.map((z) => z.id)).toEqual([...STOCK_SIZES]));
  it('a short wall is boarded from what a long one leaves', () => {
    const [a, b] = [{ ...wall(1200), acrossMm: 1200 }, { ...wall(1200), id: 'x', acrossMm: 1200 }];
    expect(planSheets([a, b], [size]).results[0]!.sheets).toBe(2);
    const shared = [a, b].map((s): BoardSurface => ({ ...s, share: true }));
    const [first, second] = cutAll(shared, size);
    expect([first!.sheets, second!.sheets]).toEqual([1, 0]);
    expect(second!.pieces).toMatchObject([{ sheet: 1, cut: 'offcut', elsewhere: true }]);
    expect(planSheets(shared, [size]).results[0]!.proven).toBe(true);
  });
  it.each(SAMPLE_DESIGNS.map((x) => [x.id, x] as const))('%s: never more sheets, everything covered, and no sheet gives more than it has', (_, x) => {
    const d = x.build();
    const t = computeTakeoffV2(d);
    const { surfaces: alone } = boardSurfaces(d, t);
    if (!alone.length) return;
    const { surfaces } = boardSurfaces({ ...d, boardCutting: { share: true } }, t);
    for (const z of SHEET_SIZES.slice(0, 4)) {
      const cuts = cutAll(surfaces, z);
      const sum = cuts.reduce((n, c) => n + c.sheets, 0);
      expect(sum).toBeLessThanOrEqual(cutAll(alone, z).reduce((n, c) => n + c.sheets, 0));
      const taken = new Map<number, number>();
      cuts.forEach((c, i) => {
        // a strip up to 1 mm longer than a sheet counts as one sheet long (TOL_MM)
        expect(Math.abs(area(c.pieces) - surfaces[i]!.runMm * surfaces[i]!.acrossMm)).toBeLessThan(surfaces[i]!.runMm + surfaces[i]!.acrossMm);
        for (const p of c.pieces) taken.set(p.sheet, (taken.get(p.sheet) ?? 0) + (c.orientation === 'vertical' ? p.h : p.w));
      });
      expect(taken.size).toBe(sum);
      expect(Math.max(...taken.keys())).toBe(sum);
      // each piece takes the full width of its sheet, so their lengths have to fit into its length
      for (const used of taken.values()) expect(used).toBeLessThanOrEqual(z.lengthMm + 2);
      const left = cuts.flatMap((c) => c.offcutsMm).reduce((n, l) => n + l, 0);
      expect([...taken.values()].reduce((n, l) => n + l, 0) + left).toBeLessThanOrEqual(sum * z.lengthMm + sum);
    }
  });
  it('sheets at hand are not bought, also when there are more than needed', () => {
    const d = sampleDesign('garden-studio')!;
    const t = computeTakeoffV2(d);
    const need = purchaseSheetCounts(d, t)!.sizes.find((s) => s.label === '4 × 8 ft')!.sheets;
    const at = (n: number) => purchaseSheetCounts({ ...d, boardCutting: { have: { '4x8': n } } }, t)!.sizes;
    expect(at(3)[0]).toMatchObject({ sheets: need - 3, atHand: 3 });
    expect(at(3)[1]!.atHand).toBeUndefined();
    expect(at(need + 50)[0]).toMatchObject({ sheets: 0, atHand: need });
  });
  it('both go through the file; what is wrong is named', () => {
    const file = (boardCutting: unknown) => validateDesign({ ...JSON.parse(JSON.stringify(sampleDesign('garden-studio')!)), boardCutting });
    const good = file({ share: true, have: { '4x8': 12 } });
    expect(good.ok && good.design.boardCutting).toEqual({ share: true, have: { '4x8': 12 } });
    const bad = file({ share: 'yes', have: { '4x8': 1.5, '9x9': 2, '4x10': 4 } });
    expect(bad.ok && bad.design.boardCutting).toEqual({ have: { '4x10': 4 } });
    expect(bad.ok && bad.issues.map((x) => x.path)).toEqual(expect.arrayContaining(['boardCutting.share', 'boardCutting.have.4x8', 'boardCutting.have.9x9']));
  });
});
