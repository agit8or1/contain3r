import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { emptyDesign } from '@contain3r/model/v4';
import { SpatialIndex } from '@contain3r/geometry';
import { makeContainer, makeFurniture, makeHostedOpening, makeOutdoor, makeWall } from '@contain3r/editor-core';
import { MAX_SCALE, MIN_SCALE, fitRect, hitTest, itemsInRect, toScreen, toWorld, visibleWorld, wallEndAt, zoomAt, type View } from '../src/index.js';

const RUNS = Number(process.env.PROP_RUNS ?? 2000);
const V: View = { scale: 0.05, panX: 13, panY: -7, width: 1200, height: 800 };

describe('view transforms', () => {
  it('toWorld inverts toScreen', async () => {
    await fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.double({ min: MIN_SCALE, max: MAX_SCALE, noNaN: true }), (x, y, scale) => {
        const v = { ...V, scale };
        const s = toScreen(v, x, y);
        const w = toWorld(v, s.x, s.y);
        expect(w.x).toBeCloseTo(x, 3);
        expect(w.y).toBeCloseTo(y, 3);
      }),
      { numRuns: RUNS },
    );
  });
  it('zoomAt keeps the point under the cursor fixed and clamps the scale', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1200, noNaN: true }), fc.double({ min: 0, max: 800, noNaN: true }), fc.double({ min: 0.01, max: 100, noNaN: true }), (sx, sy, f) => {
        const before = toWorld(V, sx, sy);
        const z = zoomAt(V, sx, sy, f);
        expect(z.scale).toBeGreaterThanOrEqual(MIN_SCALE);
        expect(z.scale).toBeLessThanOrEqual(MAX_SCALE);
        const after = toWorld(z, sx, sy);
        expect(after.x).toBeCloseTo(before.x, 2);
        expect(after.y).toBeCloseTo(before.y, 2);
      }),
      { numRuns: RUNS },
    );
  });
  it('fitRect shows the whole rectangle inside the margins; null keeps a sane default', () => {
    const r = { minX: -5000, minY: 1000, maxX: 55000, maxY: 21000 };
    const v = fitRect(V, r, 60);
    const vis = visibleWorld(v);
    expect(vis.minX).toBeLessThanOrEqual(r.minX);
    expect(vis.maxX).toBeGreaterThanOrEqual(r.maxX);
    expect(vis.minY).toBeLessThanOrEqual(r.minY);
    expect(vis.maxY).toBeGreaterThanOrEqual(r.maxY);
    const a = toScreen(v, r.minX, r.minY);
    expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(59.9);
    const d = fitRect(V, null);
    expect(d.scale).toBeGreaterThan(0);
    expect(Number.isFinite(d.panX)).toBe(true);
  });
  it('visibleWorld grows with the margin', () => {
    const a = visibleWorld(V);
    const b = visibleWorld(V, 40);
    expect(b.minX).toBeCloseTo(a.minX - 40 / V.scale, 6);
    expect(b.maxY).toBeCloseTo(a.maxY + 40 / V.scale, 6);
  });
});

describe('hit testing', () => {
  const d = emptyDesign('t');
  const L = d.levels[0]!.id;
  const box = makeContainer('40hc', { levelId: L, cx: 6096, cy: 1219 }); // x 0..12192, y 0..2438
  const sofa = makeFurniture('sofa', { levelId: L, cx: 3000, cy: 1219 });
  const wall = makeWall('interior', L, 8000, 100, 8000, 2338);
  const door = makeHostedOpening('door', L, box.id, 'N', 9000);
  const deck = makeOutdoor('deck', { levelId: L, cx: 6096, cy: 1219 });
  for (const e of [box, sofa, wall, door, deck]) d.entities[e.id] = e;
  const idx = new SpatialIndex();
  idx.rebuild(d);

  it('picks by priority: opening > furniture > wall > container > outdoor', () => {
    expect(hitTest(d, idx, L, { x: 9000, y: 0 }, 50)).toBe(door.id);
    expect(hitTest(d, idx, L, { x: 3000, y: 1219 }, 50)).toBe(sofa.id);
    expect(hitTest(d, idx, L, { x: 8010, y: 1200 }, 50)).toBe(wall.id);
    expect(hitTest(d, idx, L, { x: 11000, y: 1219 }, 50)).toBe(box.id);
    expect(hitTest(d, idx, L, { x: 50000, y: 50000 }, 50)).toBeNull();
    expect(hitTest(d, idx, 'other-level', { x: 3000, y: 1219 }, 50)).toBeNull();
  });
  it('outdoor items are picked where no container covers them', () => {
    const d2 = { ...d, entities: { [deck.id]: deck } };
    const i2 = new SpatialIndex();
    i2.rebuild(d2);
    expect(hitTest(d2, i2, L, { x: 6096, y: 1219 }, 10)).toBe(deck.id);
  });
  it('marquee selects whole items and skips hosted openings', () => {
    const all = itemsInRect(d, idx, L, { minX: -10000, minY: -10000, maxX: 30000, maxY: 30000 });
    expect(all).toContain(box.id);
    expect(all).toContain(sofa.id);
    expect(all).not.toContain(door.id);
    const part = itemsInRect(d, idx, L, { minX: 0, minY: 0, maxX: 6000, maxY: 2500 });
    expect(part).toContain(sofa.id);
    expect(part).not.toContain(box.id);
  });
  it('wall ends', () => {
    expect(wallEndAt(wall, { x: 8000, y: 120 }, 50)).toBe(1);
    expect(wallEndAt(wall, { x: 8000, y: 2330 }, 50)).toBe(2);
    expect(wallEndAt(wall, { x: 8000, y: 1200 }, 50)).toBeNull();
    expect(wallEndAt(box, { x: 0, y: 0 }, 50)).toBeNull();
  });
});
