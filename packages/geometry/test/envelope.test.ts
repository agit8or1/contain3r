/**
 * Envelope per level (construction estimating directive 2026-12-18 §19): exact millimetre
 * geometry of the validation project, worked by hand below. 1 ft = 304.8 mm, 1 sf = 92,903.04 mm².
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, sampleDesign, validationCourtyardSix, type Design } from '@contain3r/model/v4';
import { envelope } from '../src/index.js';

const FT = 304.8;
const SF = 92903.04;
const L = 12192;
const W = 2438;
const H = 2896;

describe('validation project: six 40′ high cubes round a courtyard (§19)', () => {
  const d = validationCourtyardSix();
  const e = envelope(d, 'ground');

  it('overall 21,944 × 12,192 mm (4 widths + one length × one length; about 72 × 40 ft)', () => {
    expect(e.bounds).toEqual({ minX: -10972, minY: -6096, maxX: 10972, maxY: 6096 });
    expect((e.bounds!.maxX - e.bounds!.minX) / FT).toBeCloseTo(72, 1); // 71.99
  });

  it('gross enclosed = 6 × 12,192 × 2,438 mm² = 178,344,576 mm² (1,919.69 sf, about 1,920)', () => {
    expect(e.grossMm2).toBe(6 * L * W);
    expect(e.grossMm2 / SF).toBeCloseTo(1919.69, 2);
  });

  it('one courtyard, 12,192 × 7,316 mm (40 × 24 ft): 89,196,672 mm² (960.1 sf); perimeter 39,016 mm (128.0 ft)', () => {
    expect(e.courtyards).toHaveLength(1);
    const c = e.courtyards[0]!;
    expect(c.bounds).toEqual({ minX: -6096, minY: -3658, maxX: 6096, maxY: 3658 });
    expect(c.areaMm2).toBe(L * (L - 2 * W));
    expect(c.areaMm2 / SF).toBeCloseTo(960.1, 1);
    expect(c.perimeterMm).toBe(2 * (L + L - 2 * W));
    expect(c.perimeterMm / FT).toBeCloseTo(128.0, 1);
    expect(c.rectangular).toBe(true);
    // the four containers that face it: the two inner ones, the front and the rear
    expect(c.containerIds).toEqual(['front', 'left-inner', 'rear', 'right-inner']);
  });

  it('outer perimeter 2 × (21,944 + 12,192) = 68,272 mm (224.0 ft)', () => {
    expect(e.outerPerimeterMm).toBe(2 * (4 * W + L + L));
    expect(e.outerPerimeterMm / FT).toBeCloseTo(224.0, 1);
  });

  it('shared joints: two long joints of 12,192 and four end joints of 2,438 (the front and rear ends against the inner containers) = 34,136 mm (112.0 ft)', () => {
    expect(e.sharedMm).toBe(2 * L + 4 * W);
    expect(e.sharedMm / FT).toBeCloseTo(112.0, 1);
  });

  it('exposed wall (openings not deducted) = (68,272 + 39,016) × 2,896 mm² (3,344.41 sf, about 3,344)', () => {
    expect(e.exposedWallMm2).toBe((68272 + 39016) * H);
    expect(e.exposedWallMm2 / SF).toBeCloseTo(3344.41, 2);
  });

  it('wall runs are merged per container face: the front container has one outside run and one courtyard run', () => {
    const front = e.walls.filter((w) => w.containerId === 'front');
    expect(front.map((w) => [w.faces, w.axis, w.at, w.lengthMm])).toEqual([
      ['courtyard', 'y', 3658, L],
      ['outside', 'y', 6096, L],
    ]);
    expect(e.walls.filter((w) => w.faces === 'courtyard').reduce((t, w) => t + w.lengthMm, 0)).toBe(e.courtyardPerimeterMm);
    expect(e.walls.filter((w) => w.faces === 'outside').reduce((t, w) => t + w.lengthMm, 0)).toBe(e.outerPerimeterMm);
  });
});

describe('envelope regressions', () => {
  it('a missing side opens the courtyard: without the front container there is no courtyard, the ground is outdoors', () => {
    const d = validationCourtyardSix();
    delete d.entities.front;
    const e = envelope(d, 'ground');
    expect(e.courtyards).toEqual([]);
    expect(e.grossMm2).toBe(5 * L * W);
    // shared joints lose the front's two end joints
    expect(e.sharedMm).toBe(2 * L + 2 * W);
  });

  it('a gap wider than the touch tolerance opens the courtyard; within 2 mm it still counts as touching', () => {
    // moving the left pair west opens a slit between it and the ends of the front and rear containers
    const moved = (dx: number): Design => {
      const d = validationCourtyardSix();
      for (const id of ['left-inner', 'left-outer']) {
        const c = d.entities[id]!;
        if (c.kind === 'container') c.cx -= dx;
      }
      return d;
    };
    expect(envelope(moved(1), 'ground').courtyards).toHaveLength(1);
    expect(envelope(moved(10), 'ground').courtyards).toHaveLength(0);
  });

  it('a container placed in the courtyard splits nothing it does not touch: the courtyard shrinks by its footprint and gains its perimeter', () => {
    const d = validationCourtyardSix();
    d.entities.mid = { id: 'mid', kind: 'container', levelId: 'ground', spec: '20std', cx: 0, cy: 0, rot: 0 };
    const e = envelope(d, 'ground');
    expect(e.courtyards).toHaveLength(1);
    expect(e.courtyards[0]!.areaMm2).toBe(L * (L - 2 * W) - 6058 * 2438);
    expect(e.courtyards[0]!.perimeterMm).toBe(2 * (L + L - 2 * W) + 2 * (6058 + 2438));
    expect(e.courtyards[0]!.rectangular).toBe(false);
  });

  it('stacked containers are per level: the upper level of the two-storey courtyard home has no courtyard', () => {
    const d = sampleDesign('courtyard-ten')!;
    expect(envelope(d, 'ground').courtyards).toHaveLength(1);
    expect(envelope(d, d.levels[1]!.id).courtyards).toHaveLength(0);
  });

  it('an empty level has an empty envelope', () => {
    expect(envelope(emptyDesign('x'), 'ground')).toMatchObject({ grossMm2: 0, courtyards: [], outerPerimeterMm: 0, bounds: null });
  });
});
