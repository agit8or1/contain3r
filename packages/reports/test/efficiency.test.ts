/** Shares of halls and of floor of no use (owner's directive 2026-12-29, sections 4 and 5). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type FurnitureEntity } from '@contain3r/model/v4';
import { HOME_BANDS, floorShares, rate, spaceFloor } from '../src/index.js';
import { drawnBefore } from './drawn-before.js';

describe('how sparing a home is with its floor', () => {
  it('uses the bands of the directive', () => {
    expect([0.05, 0.08, 0.1, 0.14, 0.18, 0.25].map((s) => rate(s, HOME_BANDS.halls))).toEqual(['excellent', 'excellent', 'good', 'acceptable', 'improve', 'poor']);
    expect([0.02, 0.04, 0.08, 0.2].map((s) => rate(s, HOME_BANDS.unused))).toEqual(['excellent', 'good', 'improve', 'poor']);
  });
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s: the floors add up to the home, and no floor is counted twice', (id) => {
    const d = sampleDesign(id)!;
    const f = spaceFloor(d);
    const all = floorShares(d);
    const whole = all.at(-1)!;
    expect(whole.levelId).toBeNull();
    for (const k of ['floorMm2', 'hallMm2', 'unusedMm2'] as const) expect(all.slice(0, -1).reduce((n, x) => n + x[k], 0)).toBeCloseTo(whole[k], 0);
    expect(whole.floorMm2).toBeCloseTo(f.totalMm2, 0);
    expect(whole.hallMm2 + whole.unusedMm2).toBeLessThanOrEqual(whole.floorMm2);
    // a share that is not good is explained or simply stands; it is never left out
    for (const x of all) expect(x.hallShare >= 0 && x.unusedShare >= 0).toBe(true);
  });
  it.each(['pinwheel-eight', 'courtyard-ten'])('%s: a sofa in the longest hall does not make the halls smaller', (id) => {
    // the gallery of the ten containers has desks now, and a seat by a desk is no stray
    const d = id === 'courtyard-ten' ? drawnBefore(id) : sampleDesign(id)!;
    const was = floorShares(d).at(-1)!;
    const halls = spaceFloor(d).rooms.flatMap((r) => r.areas).filter((a) => a.kind === 'wide-passage' || a.kind === 'passage').sort((a, b) => b.areaMm2 - a.areaMm2);
    const like = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture')!;
    // a new design each time: what is measured of a design is kept with it
    const next = structuredClone(d);
    for (const [k, h] of halls.slice(0, 1).entries()) {
      const r = h.rects.reduce((m, q) => ((q.maxX - q.minX) * (q.maxY - q.minY) > (m.maxX - m.minX) * (m.maxY - m.minY) ? q : m));
      next.entities[`sofa-${k}`] = { ...like, id: `sofa-${k}`, type: 'loveseat', levelId: h.levelId, cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, rot: 0 };
    }
    // the measure of the floor itself sees them
    expect(spaceFloor(next).hallMm2).toBeLessThan(spaceFloor(d).hallMm2);
    const now = floorShares(next).at(-1)!;
    expect(now.hallMm2).toBeGreaterThan(was.hallMm2 * 0.98);
  });
});
