/** Water pipes and drains that cross: over it where the drain has fallen far enough, else under it (directive 2026-12-27, section 8). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { CROSSING_GAP_MM, pipeCrossings, plumbingPlan, type PipeRun } from '../src/index.js';

const drain: PipeRun = { system: 'drain', levelId: 'g', sizeIn: 3, pts: [{ x: 0, y: 0 }, { x: 9600, y: 0 }], belowMm: { from: 314, to: 114 }, fixture: 'P1' };
const water = (x: number, system: 'cold' | 'hot' = 'cold', levelId = 'g'): PipeRun => ({ system, levelId, sizeIn: 0.75, pts: [{ x, y: -500 }, { x, y: 500 }] });

describe('crossing pipes', () => {
  it('over the drain where it has fallen, under it near its fixture, with the gap kept', () => {
    const [far, near] = pipeCrossings({ runs: [drain, water(0), water(9600, 'hot')] });
    expect(far).toEqual({ levelId: 'g', at: { x: 0, y: 0 }, water: 'cold', drain: 'P1', drainTopMm: 225, drainBottomMm: 314, passes: 'over', waterBottomMm: 48 });
    expect(near).toMatchObject({ water: 'hot', drainTopMm: 25, drainBottomMm: 114, passes: 'under', waterBottomMm: 114 + CROSSING_GAP_MM + 48 });
  });
  it('halfway it is halfway down, also past a corner; a corner on the drain counts once', () => {
    const bent: PipeRun = { ...drain, pts: [{ x: 0, y: 0 }, { x: 4800, y: 0 }, { x: 4800, y: 4800 }] };
    const across: PipeRun = { system: 'cold', levelId: 'g', sizeIn: 0.5, pts: [{ x: 4000, y: 2400 }, { x: 6000, y: 2400 }] };
    expect(pipeCrossings({ runs: [bent, across] })[0]!.drainBottomMm).toBe(164);
    const corner: PipeRun = { system: 'cold', levelId: 'g', sizeIn: 0.5, pts: [{ x: 100, y: -500 }, { x: 100, y: 0 }, { x: 100, y: 500 }] };
    expect(pipeCrossings({ runs: [drain, corner] })).toHaveLength(1);
  });
  it('not on another floor, nor side by side', () => {
    expect(pipeCrossings({ runs: [drain, water(100, 'cold', 'u'), { ...water(0), pts: [{ x: 0, y: 40 }, { x: 5000, y: 40 }] }] })).toEqual([]);
  });
  it('on every sample: never through a drain, never above the frame', () => {
    let seen = 0;
    for (const x of SAMPLE_DESIGNS)
      for (const c of pipeCrossings(plumbingPlan(sampleDesign(x.id)!))) {
        seen++;
        expect(c.drainTopMm, x.id).toBeGreaterThanOrEqual(-1);
        if (c.passes === 'over') expect(c.waterBottomMm + CROSSING_GAP_MM, x.id).toBeLessThanOrEqual(c.drainTopMm);
        else expect(c.waterBottomMm, x.id).toBeGreaterThan(c.drainBottomMm);
      }
    expect(seen).toBeGreaterThan(20);
  });
});
