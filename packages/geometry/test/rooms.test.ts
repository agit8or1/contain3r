import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CONTAINER_SPECS, emptyDesign, type Design, type Entity } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, interiorRect, spaceFloor, unionArea, wallObstacle, WALL_CLOSE_MM, type Rect } from '../src/index.js';

const RUNS = Math.min(2000, Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PROP_RUNS ?? 2000));
const I = CONTAINER_SPECS['40hc'].interior; // 12032 × 2352 (typical, unverified)

function design(...es: Entity[]): Design {
  const d = emptyDesign();
  for (const e of es) d.entities[e.id] = { ...e, levelId: d.levels[0]!.id } as Entity;
  return d;
}
const box = (id: string, cx = 0, cy = 0, rot: 0 | 90 = 0): Entity => ({ id, levelId: '', kind: 'container', spec: '40hc', cx, cy, rot });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, t = 100): Entity => ({ id, levelId: '', kind: 'wall', type: 'interior', x1, y1, x2, y2, thicknessMm: t });
const rooms = (d: Design) => detectRooms(d, detectSpaces(d));

describe('rooms (interior walls split spaces)', () => {
  it('a container with no walls is one rectangular room of its interior size, keyed like its space', () => {
    const d = design(box('a'));
    const r = rooms(d).rooms;
    expect(r).toHaveLength(1);
    expect(r[0]!.areaMm2).toBe(I.lengthMm * I.widthMm);
    expect([r[0]!.widthMm, r[0]!.depthMm, r[0]!.rectangular]).toEqual([I.lengthMm, I.widthMm, true]);
    expect(r[0]!.key).toBe('a');
  });
  it('a wall across the box splits it into two rooms with exact areas (wall thickness removed)', () => {
    const d = design(box('a'), wall('w', 1000, -1219, 1000, 1219));
    const r = rooms(d).rooms.sort((p, q) => p.bounds.minX - q.bounds.minX);
    expect(r).toHaveLength(2);
    const left = 1000 - 50 - -I.lengthMm / 2;
    const right = I.lengthMm / 2 - 1050;
    expect(r[0]!.areaMm2).toBeCloseTo(left * I.widthMm, 6);
    expect(r[1]!.areaMm2).toBeCloseTo(right * I.widthMm, 6);
    expect(r[0]!.widthMm).toBeCloseTo(left, 9);
    expect(r.every((x) => x.rectangular && x.wallIds.join() === 'w' && x.key !== 'a')).toBe(true);
    expect(new Set(r.map((x) => x.key)).size).toBe(2);
  });
  it(`a wall ending less than ${WALL_CLOSE_MM} mm short of the inner face still closes the room; a larger gap does not`, () => {
    const inner = I.widthMm / 2; // 1176
    expect(rooms(design(box('a'), wall('w', 0, -inner, 0, inner - 80))).rooms).toHaveLength(2);
    expect(rooms(design(box('a'), wall('w', 0, -inner, 0, inner - 150))).rooms).toHaveLength(1);
  });
  it('combined containers form one room including the strip through the removed wall', () => {
    const d = design(box('a'), box('b', 0, 2438), { id: 'j', levelId: '', kind: 'join', a: 'a', b: 'b', status: 'preliminary-engineering' });
    const r = rooms(d).rooms;
    expect(r).toHaveLength(1);
    const depth = I.widthMm * 2 + (2438 - I.widthMm);
    expect(r[0]!.areaMm2).toBeCloseTo(I.lengthMm * depth, 6);
    expect(r[0]!.rectangular).toBe(true);
    expect(r[0]!.depthMm).toBeCloseTo(depth, 9);
  });
  it('an L-shaped room is reported as not rectangular, with its bounding dimensions', () => {
    // walls carve a corner out of the box: one room is L-shaped
    const d = design(box('a'), wall('w1', 0, -1219, 0, 0), wall('w2', 0, 0, 6096, 0));
    const r = rooms(d).rooms;
    expect(r).toHaveLength(2);
    expect(r.filter((x) => !x.rectangular)).toHaveLength(1);
  });
  it('diagonal walls are reported and do not split rooms yet', () => {
    const res = rooms(design(box('a'), wall('w', -3000, -1219, 3000, 1219)));
    expect(res.rooms).toHaveLength(1);
    expect(res.diagonalWallIds).toEqual(['w']);
  });
  it('rotated containers use their rotated interior', () => {
    const r = interiorRect({ id: 'x', levelId: '', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 90 });
    expect([r.maxX - r.minX, r.maxY - r.minY]).toEqual([I.widthMm, I.lengthMm]);
  });
  it('property: room areas + wall-covered floor = floor area, for random orthogonal walls', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.record({ vert: fc.boolean(), at: fc.integer({ min: -6000, max: 6000 }), a: fc.integer({ min: -7000, max: 7000 }), len: fc.integer({ min: 200, max: 14000 }), t: fc.integer({ min: 50, max: 200 }) }), { maxLength: 6 }),
        (ws) => {
          const walls = ws.map((w, i) => (w.vert ? wall(`w${i}`, w.at / 5, w.a / 5, w.at / 5, w.a / 5 + w.len / 5, w.t) : wall(`w${i}`, w.a, w.at / 5, w.a + w.len, w.at / 5, w.t)));
          const d = design(box('a'), ...walls);
          const floor = spaceFloor(d, { containerIds: ['a'] })[0]!;
          const covered = unionArea(
            walls
              .map((w) => wallObstacle(w as never))
              .map((o): Rect => ({ minX: Math.max(o.minX, floor.minX), minY: Math.max(o.minY, floor.minY), maxX: Math.min(o.maxX, floor.maxX), maxY: Math.min(o.maxY, floor.maxY) })),
          );
          const total = rooms(d).rooms.reduce((s, r) => s + r.areaMm2, 0);
          expect(total + covered).toBeCloseTo(I.lengthMm * I.widthMm, 3);
        },
      ),
      { numRuns: RUNS },
    );
  });
  it('memoised splits never go stale: moving a wall and back gives fresh, then identical, rooms', () => {
    const at = (x: number) => rooms(design(box('a'), wall('w', x, -1176, x, 1176))).rooms.map((r) => r.areaMm2).sort((p, q) => p - q);
    const a = at(0);
    const b = at(2000);
    expect(b).not.toEqual(a);
    expect(b.reduce((s, v) => s + v, 0)).toBeCloseTo((I.lengthMm - 100) * I.widthMm, 3);
    expect(at(0)).toEqual(a);
    // same geometry, different ids: keys use the current wall id
    const r = rooms(design(box('a'), wall('other', 0, -1176, 0, 1176))).rooms;
    expect(r.every((x) => x.wallIds.join() === 'other')).toBe(true);
  });
});
