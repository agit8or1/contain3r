/** Pipes go around open ground, not over it (owner's directive of 2026-12-27, section 8). */
import { describe, expect, it } from 'vitest';
import { containerRect, type Pt, type Rect } from '@contain3r/geometry';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { outdoorsMm, outsideNear, pipeRoute } from '../src/pipe-route.js';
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
      const d = sampleDesign(s.id)!;
      const w = plumbingPlan(d);
      // pipes lie beside the fixture on a side that turns with the first container of the ground floor
      const first = Object.values(d.entities).filter((e) => e.kind === 'container' && e.levelId === d.levels[0]!.id).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))[0]!;
      const quarters = first.kind === 'container' ? first.rot / 90 : 0;
      const side = [[1, 1], [-1, 1], [-1, -1], [1, -1]][quarters]!;
      for (const k of ['cold', 'hot', 'drain'] as const) {
        const drawn = w.runs.filter((r) => r.system === k).reduce((t, r) => t + length(r.pts), 0);
        const counted = w.pipe.filter((p) => p.system === k).reduce((t, p) => t + p.lengthMm, 0);
        expect(counted, `${s.id} ${k}`).toBeGreaterThanOrEqual(drawn - 1);
        const shift = { cold: -40, hot: 40, drain: 120 }[k];
        for (const f of w.fixtures) {
          if (k === 'drain' ? !f.drainIn : !f[k] || /heater/i.test(f.type)) continue;
          // a dishwasher empties into the sink on its floor
          if (k === 'drain' && f.type === 'dishwasher' && w.fixtures.some((x) => x.levelId === f.levelId && x.type === 'sink')) continue;
          const at = { x: Math.round(f.at.x + side[0]! * shift), y: Math.round(f.at.y + side[1]! * shift) };
          const on = w.runs.some((r) => r.system === k && r.levelId === f.levelId && r.pts.slice(1).some((q, i) => at.x >= Math.min(q.x, r.pts[i]!.x) && at.x <= Math.max(q.x, r.pts[i]!.x) && at.y >= Math.min(q.y, r.pts[i]!.y) && at.y <= Math.max(q.y, r.pts[i]!.y)));
          expect(on, `${s.id}: ${f.label} on ${k}`).toBe(true);
        }
      }
      if (w.drain) expect(w.drain.fallMm).toBeCloseTo(w.drain.longestMm / 48, -1);
    }
  });
});

describe('along the outside of a wall', () => {
  /** measured apart from the program's own count: points every 20 mm that lie in no container, away from the connection */
  const outside = (id: string) => {
    const d = sampleDesign(id)!;
    const w = plumbingPlan(d);
    const n = new Map(d.levels.map((l, i) => [l.id, i]));
    const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ n: n.get(e.levelId)!, r: containerRect(e) }] : []));
    let mm = 0;
    for (const r of w.runs)
      r.pts.slice(1).forEach((b, i) => {
        const a = r.pts[i]!;
        const steps = Math.max(1, Math.ceil(length([a, b]) / 20));
        for (let k = 0; k < steps; k++) {
          const p = { x: a.x + ((b.x - a.x) * (k + 0.5)) / steps, y: a.y + ((b.y - a.y) * (k + 0.5)) / steps };
          const l = n.get(r.levelId)!;
          if (w.service && Math.max(Math.abs(p.x - w.service.x), Math.abs(p.y - w.service.y)) < 440) continue;
          if (!boxes.some((q) => (q.n === l || q.n === l - 1) && p.x > q.r.minX - 60 && p.x < q.r.maxX + 60 && p.y > q.r.minY - 60 && p.y < q.r.maxY + 60)) mm += length([a, b]) / steps;
        }
      });
    return { mm, said: w.runs.reduce((t, r) => t + (r.outdoorsMm ?? 0), 0), service: w.service, boxes: boxes.filter((q) => q.n === 0).map((q) => q.r) };
  };
  it('no pipe runs there unsaid, in any sample', () => {
    const wrong = SAMPLE_DESIGNS.flatMap((s) => { const o = outside(s.id); return o.mm > o.said + 100 ? [`${s.id}: ${Math.round(o.mm)} mm, said ${o.said}`] : []; });
    expect(wrong).toEqual([]);
  });
  it('homes whose containers touch have none at all', () => {
    for (const id of ['townhouse', 'two-bedroom', 'tiny-home', 'one-bedroom', 'courtyard-ten', 'studio-roof-deck']) expect(outside(id), id).toMatchObject({ mm: 0, said: 0 });
  });
  it('the connection stands at a wall, on the side of the lot', () => {
    for (const s of SAMPLE_DESIGNS) {
      const o = outside(s.id);
      if (!o.service) continue;
      const away = Math.min(...o.boxes.map((r) => Math.hypot(Math.max(r.minX - o.service!.x, 0, o.service!.x - r.maxX), Math.max(r.minY - o.service!.y, 0, o.service!.y - r.maxY))));
      expect(away, s.id).toBeCloseTo(150, 0);
    }
    // nearest to the middle of the yard's north wall is the yard itself: nothing comes in there
    const p = outsideNear(ring, { x: 5000, y: 1900 })!;
    expect(p).toEqual({ x: 5000, y: -150 });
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

it('a plan kept from before is never given for a home that has changed, even one changed in place', () => {
  const d = structuredClone(sampleDesign('two-bedroom')!);
  const before = plumbingPlan(d);
  expect(plumbingPlan(structuredClone(d))).toBe(before);
  const toilet = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'toilet')!;
  Object.assign(toilet, { cx: (toilet as { cx: number }).cx + 300 });
  const after = plumbingPlan(d);
  expect(after.fixtures.find((f) => f.id === toilet.id)!.at.x).toBe(before.fixtures.find((f) => f.id === toilet.id)!.at.x + 300);
  d.energy = { water: 'gas' };
  expect(plumbingPlan(d)).not.toBe(after);
});

it('where pipes come in keeps clear of the supports: the nearest place beside one, on the same wall', () => {
  const box = [{ minX: 0, maxX: 12000, minY: 0, maxY: 2400 }];
  const supports = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 12000, y: 0 }];
  expect(outsideNear(box, { x: 6100, y: 300 })).toEqual({ x: 6100, y: -150 });
  expect(outsideNear(box, { x: 6100, y: 300 }, supports)).toEqual({ x: 6450, y: -150 });
  expect(outsideNear(box, { x: 3000, y: 300 }, supports)).toEqual({ x: 3000, y: -150 });
});
