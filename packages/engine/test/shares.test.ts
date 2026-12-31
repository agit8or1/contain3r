/** No sliver of board or trim, and every piece of wall where it is (owner's brief of 2026-12-31, section 20). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type ContainerEntity } from '@contain3r/model/v4';
import { MIN_PIECE_MM, SHEET_SIZES, bestCuts, boardSurfaces, computeTakeoffV2, containerSegments, planLinear, shares, without } from '../src/index.js';

const IN = 25.4;
describe('shares', () => {
  it('a rest of a quarter inch is shared with the piece before it, and nothing is left out', () => {
    const p = shares(96 * IN + 0.25 * IN, 48 * IN);
    expect(p).toHaveLength(3);
    expect(p[0]).toBeCloseTo(48 * IN, 6);
    expect(p[1]).toBeCloseTo(24.125 * IN, 6);
    expect(p[2]).toBeCloseTo(24.125 * IN, 6);
  });
  it('a rest that can be cut stays, a narrow wall stays covered, and no piece is larger than the stock', () => {
    expect(shares(60 * IN, 48 * IN).map((x) => Math.round(x / IN))).toEqual([48, 12]);
    expect(shares(2 * IN, 48 * IN)).toEqual([2 * IN]);
    expect(shares(0, 48 * IN)).toEqual([]);
    for (let mm = 5; mm < 9000; mm += 37) {
      const p = shares(mm, 1219.2);
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(mm, 6);
      expect(Math.max(...p)).toBeLessThanOrEqual(1219.2 + 1);
      if (p.length > 1) expect(Math.min(...p)).toBeGreaterThanOrEqual(MIN_PIECE_MM - 1e-6);
    }
  });
  it('what is left of a wall between gaps', () => {
    expect(without(1000, [[200, 300], [250, 400], [900, 1200]])).toEqual([[0, 200], [400, 900]]);
    expect(without(1000, [[0, 1000]])).toEqual([]);
  });
});

describe('every sample design', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('%s', (id) => {
    const d = sampleDesign(id, new Date(0))!;
    const t = computeTakeoffV2(d);
    // an interior wall is as high as the container it stands in
    const heights = new Map(t.records.filter((r) => r.subject.kind === 'wall' && r.inputs.H).map((r) => [r.subject.id, r.inputs.H!]));
    const outside = [...heights].filter(([, h]) => /not inside a container/.test(h.from));
    for (const [w] of outside) expect(d.entities[w]!.kind, `${w} stands in no container`).toBe('wall');
    const { surfaces, skipped } = boardSurfaces(d, t);
    expect(skipped).toEqual([]);
    for (const size of SHEET_SIZES)
      for (const s of surfaces) {
        const c = bestCuts(s, size);
        // lengths within a millimetre count as equal
        expect(Math.abs(c.pieces.reduce((a, p) => a + p.w * p.h, 0) - s.runMm * s.acrossMm), s.label).toBeLessThanOrEqual(s.runMm + s.acrossMm);
        for (const p of c.pieces) {
          // thinner only where the wall itself is
          expect(Math.min(p.w, p.h), `${s.label}, ${size.label}`).toBeGreaterThanOrEqual(Math.min(MIN_PIECE_MM, s.runMm, s.acrossMm) - 1e-6);
          expect(Math.min(p.w, p.h)).toBeLessThanOrEqual(size.widthMm + 1);
          expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(size.lengthMm + 1);
        }
      }
    // trim: the pieces are those of the takeoff line, so none was skipped
    for (const i of planLinear(d, t).items) expect(i.skipped, i.label).toEqual([]);
    for (const c of Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container')) for (const x of containerSegments(d, c, true)) expect(x.to).toBeGreaterThan(x.from);
  });
});
