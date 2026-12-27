/** The parts of an open room's floor (directive 2026-12-27, phase 5). Sizes worked out by hand. */
import { describe, expect, it } from 'vitest';
import { floorUse, type FloorItem, type Rect } from '../src/index.js';

const r = (minX: number, minY: number, maxX: number, maxY: number): Rect => ({ minX, minY, maxX, maxY });
const total = (u: ReturnType<typeof floorUse>) => [...u.zones, ...u.halls].reduce((t, p) => t + p.areaMm2, 0) + u.openMm2 + u.cornersMm2 + u.otherMm2;

describe('floor of one room', () => {
  it('a long empty room as wide as a container is a hall', () => {
    const u = floorUse([r(0, 0, 10000, 2200)], []);
    expect(u.halls).toMatchObject([{ areaMm2: 22e6, widthMm: 2200, lengthMm: 10000 }]);
    expect(u.openMm2).toBe(0);
  });
  it('a hall is measured past what stands in it, not rounded', () => {
    // a bench 401 mm deep that belongs to nothing
    const u = floorUse([r(0, 0, 10000, 1300)], [{ rect: r(4000, 0, 5000, 401), use: null }]);
    expect(u.halls).toHaveLength(1);
    expect(u.halls[0]!.widthMm).toBe(899);
    expect(u.otherMm2).toBe(401000);
    expect(total(u)).toBe(13e6);
  });
  it('a wide room has open floor and no hall', () => {
    const u = floorUse([r(0, 0, 6000, 5000)], []);
    expect(u.halls).toEqual([]);
    expect(u.openMm2).toBe(30e6);
  });
  it('a place for an activity takes the floor in reach of it, but not through a wall', () => {
    // two arms of a U with a 100 mm wall between them: the sofa in one does not reach into the other
    const room = [r(0, 0, 3000, 6000), r(3100, 0, 6100, 6000), r(3000, 5000, 3100, 6000)];
    const u = floorUse(room, [{ rect: r(2000, 0, 3000, 2000), use: 'living' }]);
    expect(u.zones).toHaveLength(1);
    expect(u.zones[0]!.bounds).toEqual(r(1100, 0, 3000, 2900));
    expect(u.zones[0]!.areaMm2).toBe(1900 * 2900);
  });
  it('two activities share the floor between them by the nearest', () => {
    const u = floorUse<'a' | 'b'>([r(0, 0, 3000, 1000)], [{ rect: r(0, 0, 1000, 1000), use: 'a' }, { rect: r(2000, 0, 3000, 1000), use: 'b' }]);
    expect(u.zones.map((z) => z.use).sort()).toEqual(['a', 'b']);
    expect(total(u)).toBe(3e6);
  });
  it('a gap no person passes is a corner, and halls can be left out', () => {
    const u = floorUse([r(0, 0, 4000, 4000)], [{ rect: r(0, 300, 4000, 1300), use: null }]);
    expect(u.cornersMm2).toBe(4000 * 300);
    expect(floorUse([r(0, 0, 10000, 1000)], [], false).halls).toEqual([]);
  });
  it('the parts always add up to the room', () => {
    let s = 7;
    const n = (m: number) => (s = (s * 16807) % 2147483647) % m;
    for (let k = 0; k < 200; k++) {
      const room = [r(0, 0, 4000 + n(6000), 2000 + n(3000)), r(0, 2000, 2000 + n(2000), 9000)];
      const items: FloorItem<'a' | 'b'>[] = Array.from({ length: n(9) }, () => { const [x, y] = [n(9000) - 500, n(8000) - 500]; return { rect: r(x, y, x + 200 + n(2000), y + 200 + n(2000)), use: ([null, 'a', 'b'] as const)[n(3)]! }; });
      const h = Math.min(room[0]!.maxY, 9000);
      const both = Math.min(room[0]!.maxX, room[1]!.maxX) * Math.max(0, h - 2000);
      const area = room[0]!.maxX * room[0]!.maxY + room[1]!.maxX * 7000 - both;
      expect(total(floorUse(room, items))).toBeCloseTo(area, 0);
    }
  });
});
