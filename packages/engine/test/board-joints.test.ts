import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { MIN_PIECE_MM, SHEET_SIZES, STAGGER_MM, bestCuts, boardSurfaces, computeTakeoffV2, cutSurface, sharesAt, type BoardSurface } from '../src/index.js';

const IN = 25.4;
const size = (id: string) => SHEET_SIZES.find((s) => s.id === id)!;
const studs = (run: number, every = 16 * IN) => [...Array.from({ length: Math.ceil(run / every) }, (_, i) => i * every), run];
const wall = (runMm: number, acrossMm: number, studsMm?: number[]): BoardSurface => ({ id: 'w', label: 'w', kind: 'wall', runMm, acrossMm, from: 'test', ...(studsMm ? { studsMm } : {}) });

describe('joints of boards', () => {
  it('each piece goes to the last stud its stock reaches, and what is left is never thinner than 6 in', () => {
    // 24 in studs and 4 ft boards: every second stud
    expect(sharesAt(144 * IN, 48 * IN, studs(144 * IN, 24 * IN)).parts.map((p) => Math.round(p / IN))).toEqual([48, 48, 48]);
    // 98 in: a full board and a second would leave 2 in, so the second goes one stud less far
    expect(sharesAt(98 * IN, 48 * IN, studs(98 * IN)).parts.map((p) => Math.round(p / IN))).toEqual([48, 32, 18]);
    // no stud within reach: the joint is made and counted
    const none = sharesAt(98 * IN, 48 * IN, [0, 98 * IN]);
    expect(none.loose).toBe(2);
    expect(none.parts.reduce((a, b) => a + b, 0)).toBeCloseTo(98 * IN, 6);
    expect(Math.min(...none.parts)).toBeGreaterThanOrEqual(MIN_PIECE_MM - 1e-6);
  });
  it('boards that lie side by side do not end in line', () => {
    for (const run of [150, 200, 290, 384, 474]) for (const with16 of [true, false]) {
      const c = cutSurface(wall(run * IN, 106 * IN, with16 ? studs(run * IN) : undefined), size('4x9'), 'horizontal');
      const ends = (s: number) => c.pieces.filter((p) => p.strip === s).map((p) => p.x + p.w).filter((x) => x < run * IN - 1);
      for (const s of [1, 2]) for (const a of ends(s)) for (const b of ends(s - 1)) expect(Math.abs(a - b), `${run} in`).toBeGreaterThanOrEqual(STAGGER_MM - 1);
      expect(c.aligned).toBe(0);
    }
  });
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s: everything is covered once, no piece is larger than its sheet, no strip is thin, and joints of interior walls are on studs', (id) => {
    const d = sampleDesign(id, new Date(0))!;
    const { surfaces } = boardSurfaces(d, computeTakeoffV2(d));
    // the framing is known for every interior wall, so this looks at something
    expect(surfaces.filter((s) => s.id.startsWith('wall:')).every((s) => s.studsMm?.length)).toBe(true);
    for (const s of surfaces) for (const z of [size('4x9'), size('4x12')]) {
      const c = bestCuts(s, z);
      const area = c.pieces.reduce((n, p) => n + p.w * p.h, 0);
      // a board may be a millimetre short of its size
      expect(Math.abs(area - s.runMm * s.acrossMm), s.label).toBeLessThanOrEqual(s.runMm + s.acrossMm);
      for (const p of c.pieces) {
        expect(Math.min(p.w, p.h), s.label).toBeLessThanOrEqual(z.widthMm + 1);
        expect(Math.max(p.w, p.h), s.label).toBeLessThanOrEqual(z.lengthMm + 1);
        if (Math.min(s.runMm, s.acrossMm) >= MIN_PIECE_MM) expect(Math.min(p.w, p.h), s.label).toBeGreaterThanOrEqual(MIN_PIECE_MM - 1);
      }
      if (s.studsMm) {
        const joints = new Set(c.pieces.map((p) => p.x + p.w).filter((x) => x < s.runMm - 1));
        expect([...joints].filter((x) => !s.studsMm!.some((q) => Math.abs(q - x) < 1)).length, s.label).toBeLessThanOrEqual(c.loose);
        if (z.id === '4x9') expect(c.loose, s.label).toBe(0);
      }
    }
  });
});
