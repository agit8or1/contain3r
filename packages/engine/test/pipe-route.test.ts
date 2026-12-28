/** Pipes go around open ground, not over it (owner's directive of 2026-12-27, section 8). */
import { describe, expect, it } from 'vitest';
import type { Pt, Rect } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { outdoorsMm, pipeRoute } from '../src/pipe-route.js';
import { DRAIN_SLOPE, plumbingPlan } from '../src/index.js';

const box = (minX: number, minY: number, maxX: number, maxY: number): Rect => ({ minX, minY, maxX, maxY });
/** a ring around a yard of 6 × 6 m */
const ring = [box(0, 0, 10000, 2000), box(0, 8000, 10000, 10000), box(0, 2000, 2000, 8000), box(8000, 2000, 10000, 8000)];
const length = (p: readonly Pt[]) => p.slice(1).reduce((s, q, i) => s + Math.abs(q.x - p[i]!.x) + Math.abs(q.y - p[i]!.y), 0);

describe('a square run', () => {
  it('goes around a yard, with few bends, though the way across is shorter', () => {
    const a = { x: 5000, y: 1000 };
    const b = { x: 5000, y: 9000 };
    expect(outdoorsMm(ring, [a, b])).toBeGreaterThan(5000);
    const way = pipeRoute(ring, [[a, a]], b)!;
    expect(outdoorsMm(ring, way)).toBe(0);
    expect(way[0]).toEqual(a);
    expect(way.at(-1)).toEqual(b);
    expect(way.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < way.length; i++) expect(way[i]!.x === way[i - 1]!.x || way[i]!.y === way[i - 1]!.y).toBe(true);
    expect(length(way)).toBeLessThan(16000);
  });
  it('starts from the nearest pipe there is', () => {
    const way = pipeRoute(ring, [[{ x: 1000, y: 1000 }, { x: 1000, y: 9000 }]], { x: 5000, y: 9000 })!;
    expect(length(way)).toBe(4000);
  });
  it('follows pipes that are there when that is hardly longer', () => {
    const a = { x: 5000, y: 1000 };
    const east = [[{ x: 8400, y: 1000 }, { x: 8400, y: 9000 }]] as const;
    const way = pipeRoute(ring, [[a, a]], { x: 4800, y: 9000 }, east, 80)!;
    expect(way.some((p) => p.x > 8000)).toBe(true);
    expect(pipeRoute(ring, [[a, a]], { x: 4800, y: 9000 })!.some((p) => p.x > 8000)).toBe(false);
  });
  it('crosses open ground between two buildings by the shortest crossing', () => {
    const two = [box(0, 0, 10000, 2000), box(6000, 6000, 16000, 8000)];
    const way = pipeRoute(two, [[{ x: 1000, y: 1000 }, { x: 1000, y: 1000 }]], { x: 15000, y: 7000 })!;
    const out = outdoorsMm(two, way);
    expect(out).toBeGreaterThan(3000);
    expect(out).toBeLessThan(4001);
  });
});

describe('the plumbing plan', () => {
  it('no home whose rooms hang together has pipes in its yard', () => {
    for (const id of ['courtyard-six', 'courtyard-ten', 'pinwheel-eight', 'pinwheel-sixteen', 'u-shaped-courtyard']) {
      const w = plumbingPlan(sampleDesign(id)!);
      expect(w.runs.filter((r) => r.outdoorsMm).length, id).toBe(0);
    }
  });
  it('every fixture is joined, and the pipe counted is at least the pipe drawn', () => {
    for (const s of SAMPLE_DESIGNS) {
      const w = plumbingPlan(sampleDesign(s.id)!);
      for (const k of ['cold', 'hot', 'drain'] as const) {
        const drawn = w.runs.filter((r) => r.system === k).reduce((t, r) => t + length(r.pts), 0);
        const counted = w.pipe.filter((p) => p.system === k).reduce((t, p) => t + p.lengthMm, 0);
        expect(counted, `${s.id} ${k}`).toBeGreaterThanOrEqual(drawn - 1);
        const shift = { cold: -40, hot: 40, drain: 120 }[k];
        for (const f of w.fixtures) {
          if (k === 'drain' ? !f.drainIn : !f[k] || /heater/i.test(f.type)) continue;
          const at = { x: Math.round(f.at.x + shift), y: Math.round(f.at.y + shift) };
          const on = w.runs.some((r) => r.system === k && r.levelId === f.levelId && r.pts.slice(1).some((q, i) => at.x >= Math.min(q.x, r.pts[i]!.x) && at.x <= Math.max(q.x, r.pts[i]!.x) && at.y >= Math.min(q.y, r.pts[i]!.y) && at.y <= Math.max(q.y, r.pts[i]!.y)));
          expect(on, `${s.id}: ${f.label} on ${k}`).toBe(true);
        }
      }
      if (w.drain) expect(w.drain.fallMm).toBeCloseTo(w.drain.longestMm / 48, -1);
    }
  });
});

describe('heights of the drains', () => {
  it('a drain falls all the way to where it leaves, at the usual slope, and branches meet the main at its height', () => {
    for (const x of SAMPLE_DESIGNS) {
      const w = plumbingPlan(sampleDesign(x.id)!);
      const drains = w.runs.filter((r) => r.system === 'drain');
      for (const r of drains) {
        const len = r.pts.slice(1).reduce((s, q, i) => s + Math.abs(q.x - r.pts[i]!.x) + Math.abs(q.y - r.pts[i]!.y), 0);
        expect(r.belowMm, x.id).toBeDefined();
        expect(Math.abs(r.belowMm!.from - r.belowMm!.to - len * DRAIN_SLOPE)).toBeLessThanOrEqual(1);
        expect(r.belowMm!.to).toBeGreaterThan(0);
        expect(r.fixture, x.id).toMatch(/^P\d+$/);
      }
      const base = drains.filter((r) => r.levelId === w.fixtures[0]?.levelId);
      if (w.drain && base.length) expect(Math.abs(Math.max(...base.map((r) => r.belowMm!.from)) - 114 - w.drain.fallMm)).toBeLessThanOrEqual(2);
    }
  });
});
