/**
 * Exposed container roofs (directive 2026-12-18 §10, milestone 8). Exact millimetre geometry
 * worked by hand. 40′ high cube: 12,192 × 2,438 × 2,896 mm; 20′ standard: 6,058 × 2,438 × 2,591 mm.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, validationCourtyardSix, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { envelope, roofSurvey, type RoofPart } from '../src/index.js';

const L = 12192;
const W = 2438;
const H = 2896;

function levels(n = 1): Design {
  const d = emptyDesign();
  d.levels = Array.from({ length: n }, (_, i) => ({ id: `L${i}`, name: `Level ${i}` }));
  d.entities = {};
  return d;
}
const put = (d: Design, id: string, levelId: string, cx: number, cy: number, spec: ContainerEntity['spec'] = '40hc', rot: ContainerEntity['rot'] = 0) => {
  d.entities[id] = { id, kind: 'container', levelId, spec, cx, cy, rot };
};
const len = (p: RoofPart, against: string) => p.edges.filter((e) => e.against === against).reduce((s, e) => s + e.lengthMm, 0);

describe('one container alone', () => {
  const d = levels();
  put(d, 'a', 'L0', 0, 0);
  const s = roofSurvey(d);
  const p = s.parts[0]!;
  it('the whole roof, open on four sides, four outward corners', () => {
    expect(s.parts).toHaveLength(1);
    expect(p.planMm2).toBe(L * W);
    expect(p.whole && p.rectangular).toBe(true);
    expect(p.topMm).toBe(H);
    expect(len(p, 'outside')).toBe(2 * (L + W));
    expect(p.convexCorners).toBe(4);
    expect(p.concaveCorners).toBe(0);
    expect(p.convexEnds).toEqual({ minX: 2, maxX: 2, minY: 2, maxY: 2 });
  });
});

describe('two side by side', () => {
  const d = levels();
  put(d, 'a', 'L0', 0, 0);
  put(d, 'b', 'L0', 0, W);
  const s = roofSurvey(d);
  it('a seam of 12,192 on each, open on three sides, two outward corners each', () => {
    for (const p of s.parts) {
      expect(len(p, 'roof')).toBe(L);
      expect(len(p, 'outside')).toBe(L + 2 * W);
      expect(p.convexCorners).toBe(2);
    }
    const a = s.parts.find((p) => p.containerId === 'a')!;
    expect(a.edges.find((e) => e.against === 'roof')).toMatchObject({ side: 'maxY', neighbourId: 'b' });
  });
});

describe('stacked: a 20′ on top of a 40′ at one end', () => {
  const d = levels(2);
  put(d, 'a', 'L0', 0, 0);
  put(d, 'up', 'L1', -(L - 6058) / 2, 0, '20std');
  const s = roofSurvey(d);
  const a = s.parts.find((p) => p.containerId === 'a')!;
  const up = s.parts.find((p) => p.containerId === 'up')!;
  it('the lower roof is open where the 20′ does not cover it, against its wall on one edge', () => {
    expect(a.planMm2).toBe((L - 6058) * W);
    expect(a.whole).toBe(false);
    expect(len(a, 'wall')).toBe(W);
    expect(a.edges.find((e) => e.against === 'wall')).toMatchObject({ side: 'minX', neighbourId: 'up' });
    // the edge along the wall ends at two corners that are not overhung
    expect(a.convexCorners).toBe(2);
  });
  it('the upper roof sits on top of both: 2,896 + 2,591', () => {
    expect(up.planMm2).toBe(6058 * W);
    expect(up.topMm).toBe(H + 2591);
  });
});

describe('validation project: six 40′ high cubes round a courtyard', () => {
  const d = validationCourtyardSix();
  const s = roofSurvey(d);
  const env = envelope(d, d.levels[0]!.id);
  it('roof plan = the gross enclosed area; the courtyard is not roof', () => {
    expect(s.planMm2).toBe(env.grossMm2);
    expect(s.planMm2).toBe(6 * L * W);
    expect(s.courtyards).toHaveLength(1);
    expect(s.courtyards[0]!.areaMm2).toBe(env.courtyards[0]!.areaMm2);
  });
  it('open edges: outer perimeter + courtyard perimeter; seams: the shared length on each side', () => {
    const out = s.parts.reduce((t, p) => t + len(p, 'outside'), 0);
    const yard = s.parts.reduce((t, p) => t + len(p, 'courtyard'), 0);
    const seams = s.parts.reduce((t, p) => t + len(p, 'roof'), 0);
    expect(out).toBe(env.outerPerimeterMm);
    expect(yard).toBe(env.courtyardPerimeterMm);
    expect(seams).toBe(2 * env.sharedMm);
    expect(s.parts.every((p) => p.edges.filter((e) => e.against === 'courtyard').every((e) => e.courtyardId === env.courtyards[0]!.id))).toBe(true);
  });
  it('4 outward corners on the outline, 4 inward corners at the courtyard', () => {
    expect(s.parts.reduce((t, p) => t + p.convexCorners, 0)).toBe(4);
    expect(s.parts.reduce((t, p) => t + p.concaveCorners, 0)).toBe(4);
    const ends = (k: 'convexEnds' | 'concaveEnds') => s.parts.reduce((t, p) => t + Object.values(p[k]).reduce((a, b) => a + b, 0), 0);
    expect(ends('convexEnds')).toBe(8);
    expect(ends('concaveEnds')).toBe(8);
  });
});
