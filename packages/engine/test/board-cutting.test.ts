/** The owner's own limits for cutting boards go with every surface (brief of 2026-12-31, section 20). */
import { describe, expect, it } from 'vitest';
import { EditorStore, setBoardCutting } from '@contain3r/editor-core';
import { sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { SHEET_SIZES, bestCuts, boardSurfaces, computeTakeoffV2, cutSurface, planSheets, purchaseSheetCounts, type BoardSurface } from '../src/index.js';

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
