/** Studs of an interior wall: where they stand, so that boards have something to be fastened to. */
import { expect, it } from 'vitest';
import type { WallEntity } from '@contain3r/model/v4';
import { STUD_MM, frameWall } from '../src/framing.js';

const IN = 25.4;
const wall = (inches: number) => ({ id: 'w', kind: 'wall', levelId: 'l', x1: 0, y1: 0, x2: inches * IN, y2: 0 }) as unknown as WallEntity;
const xs = (inches: number) => frameWall(wall(inches), [], 2400, 16 * IN, 2).studs.map((s) => Math.round((s.x / IN) * 100) / 100);

it('the first and last stud stand at the ends, the others with their middle on the spacing', () => {
  expect(xs(96)).toEqual([0, 15.25, 31.25, 47.25, 63.25, 79.25, 94.5]);
});

it('two boards of 48 in meet on the middle of a stud', () => {
  const middles = frameWall(wall(144), [], 2400, 16 * IN, 2).studs.map((s) => s.x + STUD_MM / 2);
  for (const at of [48, 96]) expect(middles.some((m) => Math.abs(m - at * IN) < 0.01)).toBe(true);
});

it('no two studs stand in the same place, whatever the length of the wall', () => {
  for (let l = 4; l <= 200; l += 0.25) {
    const s = xs(l);
    for (let i = 1; i < s.length; i++) expect(s[i]! - s[i - 1]!, `${l} in`).toBeGreaterThanOrEqual(1.5 - 0.03);
  }
});
