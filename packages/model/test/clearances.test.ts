/** Furniture in the way of windows and doors: the check, and what moves out of the way. */
import { describe, expect, it } from 'vitest';
import { clearDoorways, clearWindows, openingFrame, placementProblems, type Entity, type HostedOpening, type Rotation } from '../src/v4/index.js';

const box = (rot: Rotation = 0): Entity => ({ id: 'c', levelId: 'g', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot });
const win = (offsetMm: number, side: 'N' | 'E' = 'N'): HostedOpening => ({ id: 'w', levelId: 'g', kind: 'opening', type: 'window', hostId: 'c', side, offsetMm, widthMm: 914, heightMm: 1219, sillMm: 914 });
const item = (id: string, type: 'bedQueen' | 'closet' | 'desk' | 'counter', cx: number, cy: number): Entity => ({ id, levelId: 'g', kind: 'furniture', type, cx, cy, rot: 0 });
const design = (...es: Entity[]) => ({ entities: Object.fromEntries(es.map((e) => [e.id, e])) as Record<string, Entity> });

describe('openingFrame', () => {
  it.each([
    [0, 0, -1219, 0, -1],
    [90, 1219, 0, 1, 0],
    [180, 0, 1219, 0, 1],
    [270, -1219, 0, -1, 0],
  ] as const)('the north side of a container turned %i° points outside', (rot, x, y, nx, ny) => {
    const w = win(6096);
    const p = openingFrame(design(box(rot), w), w)!;
    expect([p.cx, p.cy, p.nx, p.ny].map((v) => Math.round(v) + 0)).toEqual([x, y, nx, ny]);
  });
});

describe('placementProblems', () => {
  it('finds a bed under a window and a closet before it, and lets a worktop or desk stand there', () => {
    expect(placementProblems(design(box(), win(6096), item('b', 'bedQueen', 0, -80))).map((p) => [p.furnitureId, p.kind])).toEqual([['b', 'window']]);
    expect(placementProblems(design(box(), win(6096), item('b', 'closet', 0, -340)))).toHaveLength(1);
    expect(placementProblems(design(box(), win(6096), item('b', 'counter', 0, -780)))).toEqual([]);
    expect(placementProblems(design(box(), win(6096), item('b', 'bedQueen', 3000, -80)))).toEqual([]);
    // across the room
    expect(placementProblems(design(box(), win(6096), item('b', 'desk', 0, 340)))).toEqual([]);
  });

  it('finds furniture on either side of a doorway in an inner wall', () => {
    const wall: Entity = { id: 'p', levelId: 'g', kind: 'wall', type: 'interior', x1: 0, y1: -1219, x2: 0, y2: 1219, thicknessMm: 102 };
    const door: Entity = { id: 'd', levelId: 'g', kind: 'opening', type: 'pocketDoor', hostId: 'p', side: 'N', offsetMm: 1219, widthMm: 864, heightMm: 2032, sillMm: 0 };
    for (const x of [-700, 700]) expect(placementProblems(design(box(), wall, door, item('b', 'closet', x, 0))).map((p) => p.kind)).toEqual(['door']);
    expect(placementProblems(design(box(), wall, door, item('b', 'closet', 1100, 0)))).toEqual([]);
    // a small overlap: the door slides
    const d = design(box(), wall, door, item('b', 'closet', 700, -1000));
    expect(placementProblems(d)).toHaveLength(1);
    clearDoorways(d);
    expect(placementProblems(d)).toEqual([]);
    expect((d.entities.d as HostedOpening).offsetMm).toBeGreaterThan(1219);
  });
});

describe('clearWindows', () => {
  it('moves a window along its wall to where nothing stands before it', () => {
    const d = design(box(), win(6096), item('b', 'bedQueen', 0, -80));
    clearWindows(d);
    const w = d.entities.w as HostedOpening;
    expect(placementProblems(d)).toEqual([]);
    expect(Math.abs(w.offsetMm - 6096)).toBeLessThan(1300);
    expect(w.widthMm).toBe(914);
  });
  it('leaves a clear window alone', () => {
    const d = design(box(), win(2000), item('b', 'bedQueen', 3000, -80));
    const before = structuredClone(d);
    clearWindows(d);
    expect(d).toEqual(before);
  });
});
