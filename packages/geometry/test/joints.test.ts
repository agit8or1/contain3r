/**
 * Exterior joints between containers (directive 2026-12-18 §6, milestone 7): each physical joint
 * once. Exact millimetre geometry worked by hand. 40′ high cube: 12,192 × 2,438 × 2,896 mm;
 * 20′ standard: 6,058 × 2,438 × 2,591 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, validationCourtyardSix, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containerJoints } from '../src/index.js';

const L = 12192;
const W = 2438;
const H = 2896;

function two(levels = 1): Design {
  const d = emptyDesign();
  d.levels = Array.from({ length: levels }, (_, i) => ({ id: `L${i}`, name: `Level ${i}` }));
  d.entities = {};
  return d;
}
const put = (d: Design, id: string, levelId: string, cx: number, cy: number, spec: ContainerEntity['spec'] = '40hc', rot: ContainerEntity['rot'] = 0) => {
  d.entities[id] = { id, kind: 'container', levelId, spec, cx, cy, rot };
};

describe('validation project: six 40′ high cubes round a courtyard', () => {
  const j = containerJoints(validationCourtyardSix());

  it('12 vertical seams of 2,896 mm: 2 at each end of the two long outer joints, 2 at each of the four end joints (one outside, one in the courtyard)', () => {
    expect(j.total['container-vertical']).toEqual({ lengthMm: 12 * H, runs: 12 });
  });

  it('roof seams: every shared face once = 2 × 12,192 + 4 × 2,438 = 34,136 mm (the envelope’s shared length)', () => {
    expect(j.total['container-roof-seam']).toEqual({ lengthMm: 2 * L + 4 * W, runs: 6 });
  });

  it('floor intersection: outer 68,272 + courtyard 39,016 = 107,288 mm', () => {
    expect(j.total['floor-intersection'].lengthMm).toBe(68272 + 39016);
  });

  it('corners: 4 outside (the outline) and 4 inside (the courtyard), each 2,896 mm', () => {
    const c = j.runs.filter((r) => r.kind === 'exterior-corner');
    expect(c.filter((r) => r.corner === 'outside')).toHaveLength(4);
    expect(c.filter((r) => r.corner === 'inside')).toHaveLength(4);
    expect(j.total['exterior-corner'].lengthMm).toBe(8 * H);
    // a courtyard corner is made by an inner container and the front or rear
    expect(c.filter((r) => r.corner === 'inside').every((r) => r.containerIds.length === 2)).toBe(true);
  });

  it('one level: no stacked seams, no roof intersections', () => {
    expect(j.total['container-stack'].lengthMm).toBe(0);
    expect(j.total['roof-intersection'].lengthMm).toBe(0);
  });
});

describe('side by side and stacked', () => {
  it('two 40′ side by side, flush ends: 2 vertical seams, one roof seam of 12,192, 4 outside corners', () => {
    const d = two();
    put(d, 'a', 'L0', 0, 0);
    put(d, 'b', 'L0', 0, W);
    const j = containerJoints(d);
    expect(j.total['container-vertical']).toEqual({ lengthMm: 2 * H, runs: 2 });
    expect(j.total['container-roof-seam']).toEqual({ lengthMm: L, runs: 1 });
    expect(j.total['exterior-corner'].runs).toBe(4);
    expect(j.total['floor-intersection'].lengthMm).toBe(2 * (L + 2 * W));
  });

  it('a 20′ beside a 40′ (one end flush): the seam at the flush end and the inside corner at the other; heights differ, the lower counts', () => {
    const d = two();
    put(d, 'a', 'L0', 0, 0); // x −6,096 … 6,096
    put(d, 'b', 'L0', -6096 + 3029, W, '20std'); // x −6,096 … −38, flush at the left end
    const j = containerJoints(d);
    expect(j.total['container-vertical']).toEqual({ lengthMm: 2 * 2591, runs: 2 });
    expect(j.total['container-roof-seam'].lengthMm).toBe(6058);
    const c = j.runs.filter((r) => r.kind === 'exterior-corner');
    expect(c.filter((r) => r.corner === 'inside')).toHaveLength(1);
    expect(c.filter((r) => r.corner === 'outside')).toHaveLength(5);
  });

  it('a third container across both ends closes the seam there (no vertical joint inside the building)', () => {
    const d = two();
    put(d, 'a', 'L0', 0, 0);
    put(d, 'b', 'L0', 0, W);
    // a 40′ turned a quarter, across the right ends of a and b: x 6,096 … 8,534
    put(d, 'c', 'L0', 6096 + W / 2, W / 2, '40hc', 90);
    const j = containerJoints(d);
    const ab = j.runs.filter((r) => r.kind === 'container-vertical' && r.containerIds.join() === 'a,b');
    expect(ab).toHaveLength(1); // only the left end is open
  });

  it('a 40′ stacked flush on a 40′: the stacked seam is its whole perimeter; no roof intersection, no roof seam', () => {
    const d = two(2);
    put(d, 'a', 'L0', 0, 0);
    put(d, 'u', 'L1', 0, 0);
    const j = containerJoints(d);
    expect(j.total['container-stack']).toEqual({ lengthMm: 2 * (L + W), runs: 4 });
    expect(j.total['roof-intersection'].lengthMm).toBe(0);
    expect(j.total['floor-intersection'].lengthMm).toBe(2 * (L + W)); // lowest level only
  });

  it('a 20′ centred on a 40′ roof: long sides flush (stacked seams 2 × 6,058), ends on the roof (roof intersections 2 × 2,438)', () => {
    const d = two(2);
    put(d, 'a', 'L0', 0, 0);
    put(d, 'u', 'L1', 0, 0, '20std');
    const j = containerJoints(d);
    expect(j.total['container-stack'].lengthMm).toBe(2 * 6058);
    expect(j.total['roof-intersection'].lengthMm).toBe(2 * W);
  });

  it('a container above across a roof seam covers that part of the seam', () => {
    const d = two(2);
    put(d, 'a', 'L0', 0, 0);
    put(d, 'b', 'L0', 0, W);
    put(d, 'u', 'L1', 0, W / 2, '20std', 90); // turned: x −1,219 … 1,219 across the seam at y = 1,219
    const j = containerJoints(d);
    expect(j.total['container-roof-seam'].lengthMm).toBe(L - W);
    expect(j.runs.filter((r) => r.kind === 'container-roof-seam')).toHaveLength(1);
  });
});
