/** No two faces of different colours in one plane where somebody sees them (directive 2026-12-27 part 2, section 15.18). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { flickering, solids } from './same-plane.js';
import { entityParts, partsContext, shellDims } from '../src/index.js';

describe('faces in one plane', () => {
  it('two boxes flush with each other are found, one set back or covered is not', () => {
    const a = { lo: [0, 0, 0] as [number, number, number], hi: [500, 500, 500] as [number, number, number], color: 1, what: 'a' };
    const b = { ...a, lo: [200, 200, 0] as [number, number, number], hi: [800, 400, 400] as [number, number, number], color: 2, what: 'b' };
    expect(flickering([a, b])).toHaveLength(1);
    expect(flickering([a, { ...b, lo: [200, 200, 5] }])).toEqual([]);
    expect(flickering([a, { ...b, color: 1 }])).toEqual([]);
    expect(flickering([a, b, { lo: [-10, -10, -20], hi: [900, 900, 0], color: 3, what: 'cover' }])).toEqual([]);
  });
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s has none', (id) => {
    for (const detail of ['full', 'simple'] as const) expect(flickering(solids(sampleDesign(id)!, detail), detail === 'simple' ? 25 : 0), detail).toEqual([]);
  });
});

describe('what stands on the floor', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: every item stands on the finished floor of its container', (id) => {
    const d = sampleDesign(id)!;
    const ctx = partsContext(d);
    const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'furniture') continue;
      const c = boxes.find((q) => { if (q.kind !== 'container' || q.levelId !== e.levelId) return false; const r = shellDims(q).external; return e.cx >= r.minX && e.cx <= r.maxX && e.cy >= r.minY && e.cy <= r.maxY; });
      if (!c || c.kind !== 'container') continue;
      expect(entityParts(d, e, 2896, ctx)[0]!.y0, e.type).toBe(shellDims(c, ctx.buildOf?.(c.id)).floorTopMm);
    }
  });
});
