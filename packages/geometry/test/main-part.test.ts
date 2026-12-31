import { describe, expect, it } from 'vitest';
import { mainPart, narrowestMm } from '../src/index.js';
import type { Rect } from '../src/index.js';

const r = (minX: number, minY: number, maxX: number, maxY: number): Rect => ({ minX, minY, maxX, maxY });
describe('the part a room is used as', () => {
  it('a recess does not make a room narrow', () => {
    const room = [r(0, 0, 4000, 3000), r(4000, 0, 5500, 600)];
    expect(narrowestMm(room)).toBe(600);
    expect(mainPart(room)).toMatchObject({ widthMm: 3000, lengthMm: 4000 });
  });
  it('a room that is narrow all along stays narrow, however long', () => {
    expect(mainPart([r(0, 0, 9000, 1500)])!.widthMm).toBe(1500);
  });
  it('an L of two narrow legs is narrow: its corner is wide and too small to live in', () => {
    expect(mainPart([r(0, 0, 6000, 1800), r(0, 1800, 1800, 6000)])!.widthMm).toBe(1800);
  });
  it('a small room is judged by its largest rectangle; nothing is nothing', () => {
    expect(mainPart([r(0, 0, 2000, 2000), r(2000, 0, 2500, 500)])).toMatchObject({ widthMm: 2000, areaMm2: 4e6 });
    expect(mainPart([])).toBeNull();
  });
  it('floor in many pieces is one rectangle where the pieces touch', () => {
    expect(mainPart([r(0, 0, 2000, 4000), r(2000, 0, 4000, 4000), r(4000, 1000, 4400, 2000)])).toMatchObject({ widthMm: 4000, areaMm2: 16e6 });
  });
});
