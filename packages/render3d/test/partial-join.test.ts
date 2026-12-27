/**
 * Partial wall removal in 3D (construction estimating directive 2026-12-18 §2): the shell keeps
 * the steel wall round a removal and cuts only the removal, in both containers; a whole-wall join
 * is unchanged; the walk can pass through a floor-level opening.
 */
import { describe, expect, it } from 'vitest';
import type { ContainerEntity, JoinRemoval } from '@contain3r/model/v4';
import { containerShell, shellDims } from '../src/shell.js';

const a: ContainerEntity = { id: 'a', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 0, rot: 0 };
const b: ContainerEntity = { id: 'b', kind: 'container', levelId: 'ground', spec: '40hc', cx: 0, cy: 2438, rot: 0 };
const shell = (c: ContainerEntity, p: ContainerEntity, removal?: JoinRemoval) =>
  containerShell(c, { openingHoles: {}, partners: [p], removalsWith: () => [removal], stairsUp: [], stairsFromBelow: [], detail: 'simple' });
// a's shared face is its maxY face (y = 1,219); its steel there lies between the interior and y = 1,219
const sharedSteel = (c: ContainerEntity, boxes: ReturnType<typeof shell>) => {
  const I = shellDims(c).interior;
  return boxes.filter((x) => x.piece === 'steel' && (c.id === 'a' ? x.minY >= I.maxY - 1 : x.maxY <= I.minY + 1));
};
const covers = (boxes: ReturnType<typeof shell>, x: number, y: number) => boxes.some((s) => s.minX <= x && x <= s.maxX && s.y0 <= y && y <= s.y1);

describe('3D shell with a partial removal', () => {
  // a 12 × 8 ft passage, 3,048 mm from the start of the shared face (x = −6,096): x −3,048 … 609.6
  const R: JoinRemoval = { offsetMm: 3048, widthMm: 3657.6, sillMm: 0, headMm: 2438.4 };

  it('cuts only the removal: no steel inside it, steel beside it and above its head, in both containers', () => {
    for (const [c, p] of [
      [a, b],
      [b, a],
    ] as const) {
      const steel = sharedSteel(c, shell(c, p, R));
      const floor = shellDims(c).floorTopMm;
      expect(covers(steel, -1000, floor + 1000), `${c.id}: inside the opening`).toBe(false);
      expect(covers(steel, -1000, floor + 2600), `${c.id}: above the head`).toBe(true);
      expect(covers(steel, -4000, floor + 1000), `${c.id}: beside the opening`).toBe(true);
      expect(covers(steel, 2000, floor + 1000), `${c.id}: the other side`).toBe(true);
    }
  });

  it('a whole-wall join leaves no steel on the shared face between the posts', () => {
    const steel = sharedSteel(a, shell(a, b));
    const floor = shellDims(a).floorTopMm;
    expect(covers(steel, -1000, floor + 1000)).toBe(false);
    expect(covers(steel, 4000, floor + 1000)).toBe(false);
  });

  it('a pass-through above the floor keeps the wall below it and bridges no floor', () => {
    const steel = sharedSteel(a, shell(a, b, { offsetMm: 3048, widthMm: 1219, sillMm: 900, headMm: 1500 }));
    const floor = shellDims(a).floorTopMm;
    expect(covers(steel, -2500, floor + 400)).toBe(true);
    expect(covers(steel, -2500, floor + 1200)).toBe(false);
  });

  it('two removals in one wall cut two holes and keep the steel between them (a retained section)', () => {
    // x −5,096 … −4,182 and −96 … 1,123.2
    const two = [
      { offsetMm: 1000, widthMm: 914.4, sillMm: 0, headMm: 2133.6 },
      { offsetMm: 6000, widthMm: 1219.2, sillMm: 0, headMm: 2133.6 },
    ];
    const steel = sharedSteel(a, containerShell(a, { openingHoles: {}, partners: [b], removalsWith: () => two, stairsUp: [], stairsFromBelow: [], detail: 'simple' }));
    const floor = shellDims(a).floorTopMm;
    expect(covers(steel, -4600, floor + 1000)).toBe(false);
    expect(covers(steel, 500, floor + 1000)).toBe(false);
    expect(covers(steel, -2000, floor + 1000)).toBe(true);
  });
});
