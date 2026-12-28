/** Where downspouts can stand (directive 2026-12-27, section 25). The lengths are test inputs, not suggested values. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, starterRoofing, type Design } from '@contain3r/model/v4';
import { openingHost, openingPlacement } from '@contain3r/geometry';
import { downspoutPlaces, roofingSurvey } from '../src/index.js';

const roofed = (id: string, maxRunPerDownspoutFt?: number): Design => {
  const d = structuredClone(sampleDesign(id)!);
  d.roofing = { ...starterRoofing(), gutters: { enabled: true, ...(maxRunPerDownspoutFt ? { maxRunPerDownspoutFt } : {}) } };
  return d;
};

describe('downspout places', () => {
  it('are as many as the quantities count, each on its gutter', () => {
    let seen = 0;
    for (const s of SAMPLE_DESIGNS) for (const ft of [12, 25, 60]) {
      const d = roofed(s.id, ft);
      const gutters = roofingSurvey(d)!.gutters;
      const places = downspoutPlaces(d);
      seen += places.length;
      expect(places.length, s.id).toBe(gutters.reduce((n, g) => n + g.downspouts, 0));
      for (const p of places) {
        const x = p.side === 'minY' || p.side === 'maxY';
        expect(gutters.some((g) => g.levelId === p.levelId && g.lines.some((r) => r.side === p.side && r.at === (x ? p.y : p.x) && (x ? p.x : p.y) >= r.from && (x ? p.x : p.y) <= r.to)), s.id).toBe(true);
      }
      // together they serve every gutter, once
      expect(places.reduce((n, p) => n + p.servesMm, 0), s.id).toBeCloseTo(gutters.reduce((n, g) => n + g.gutter, 0) * 304.8, 0);
    }
    expect(seen).toBeGreaterThan(100);
  });
  it('are clear of the doors and windows of the wall below, or say so', () => {
    let near = 0;
    for (const s of SAMPLE_DESIGNS) {
      const d = roofed(s.id, 12);
      const n = new Map(d.levels.map((l, i) => [l.id, i]));
      const holes = Object.values(d.entities).flatMap((o) => { const p = o.kind === 'opening' && d.entities[o.hostId ?? '']?.kind === 'container' ? openingPlacement(o, openingHost(d, o)) : null; return p ? [{ p, n: n.get((o as { levelId: string }).levelId)! }] : []; });
      for (const q of downspoutPlaces(d)) {
        const x = q.side === 'minY' || q.side === 'maxY';
        const hit = holes.some(({ p, n: k }) => {
          const [a, b, at] = x ? [p.a.x, p.b.x, p.a.y] : [p.a.y, p.b.y, p.a.x];
          const v = x ? q.x : q.y;
          return k <= n.get(q.levelId)! && Math.sign(x ? p.normal.y : p.normal.x) === (q.side.startsWith('min') ? -1 : 1) && Math.abs(at - (x ? q.y : q.x)) < 400 && v > Math.min(a, b) && v < Math.max(a, b);
        });
        if (hit) near++;
        expect(hit && !q.over, s.id).toBe(false);
      }
    }
    expect(near).toBeLessThan(5);
  });
  it('none without gutters, or while the run one of them serves is not entered', () => {
    expect(downspoutPlaces(roofed('two-bedroom'))).toEqual([]);
    expect(downspoutPlaces(sampleDesign('two-bedroom')!)).toEqual([]);
  });
});
