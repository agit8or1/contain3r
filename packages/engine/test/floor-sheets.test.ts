/** Sawn floor sheets (directive 2026-12-27 part 2, sections 30.7 and 30.8): counts worked out by hand, blade included. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, starterFoundation, type Design } from '@contain3r/model/v4';
import { bestCuts, cutSurface, floorSheetPlan, type BoardSurface, type SheetSize } from '../src/index.js';

const FT = 304.8;
const size: SheetSize = { id: 's', label: '4 × 8 ft', widthMm: 4 * FT, lengthMm: 8 * FT, system: 'imperial' };
const surface = (runMm: number, acrossMm: number): BoardSurface => ({ id: 'x', label: 'x', kind: 'floor', runMm, acrossMm, from: '' });
const home = (floor: object): Design => {
  const d = emptyDesign('floor');
  for (const [i, id] of ['a', 'b'].entries()) d.entities[id] = { id, levelId: d.levels[0]!.id, kind: 'container', spec: '20std', cx: 0, cy: i * 4000, rot: 0 };
  d.foundation = { ...starterFoundation(), containers: { b: { floor: 'retain' } }, floor: { treatment: 'replace', ...floor } };
  return d;
};

describe('sawn sheets', () => {
  it('two halves come from one scored sheet, and not from one that is sawn', () => {
    // two strips of 4 ft: a sheet gives both without a blade; with one the second is 1/8 in short
    const s = surface(8 * FT, 4 * FT);
    expect(cutSurface(s, size, 'vertical').sheets).toBe(1);
    expect(cutSurface(s, size, 'vertical', 3.175).sheets).toBe(2);
    // whole sheets are not cut, so nothing is lost
    expect(cutSurface(surface(8 * FT, 8 * FT), size, 'vertical', 3.175).sheets).toBe(2);
    // what is left after a cut is less by the blade
    expect(bestCuts(surface(4 * FT, 5 * FT), size, 3.175).offcutsMm[0]).toBeCloseTo(3 * FT - 3.175, 6);
  });
  it('only floors that are replaced, in the sheet entered', () => {
    const p = floorSheetPlan(home({ sheetWidthIn: 48, sheetLengthIn: 96 }))!;
    expect(p.surfaces.map((x) => x.id)).toEqual(['floor:a']);
    // 5,898 × 2,352 mm: lengthwise two strips of 2,438 + 2,438 + 1,022; the third pieces come from one sheet each or an offcut
    expect(p.results[0]!.sheets).toBeGreaterThanOrEqual(p.results[0]!.lowerBound);
    expect(p.results[0]!.sheets).toBe(5);
  });
  it('without the size of the sheet, or with every floor kept, there is no plan', () => {
    expect(floorSheetPlan(home({}))).toBeNull();
    expect(floorSheetPlan(home({ treatment: 'retain', sheetWidthIn: 48, sheetLengthIn: 96 }))).toBeNull();
    expect(floorSheetPlan(emptyDesign('x'))).toBeNull();
  });
});
