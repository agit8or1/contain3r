/** The design snapshot: expected values are worked by hand from the published sizes, not read back from the code. */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, type ContainerEntity, type Design, type Entity } from '@contain3r/model/v4';
import { narrowestMm } from '@contain3r/geometry';
import { chainStops, designSnapshot } from '../src/index.js';
import { drawnBefore } from '../../reports/test/drawn-before.js';

const box = (id: string, cx: number, cy: number, extra: Partial<ContainerEntity> = {}): ContainerEntity => ({ id, levelId: 'g', kind: 'container', spec: '40hc', cx, cy, rot: 0, ...extra }) as ContainerEntity;
const design = (...es: Entity[]): Design => {
  const d = emptyDesign('snap');
  d.levels = [{ id: 'g', name: 'Ground' }];
  for (const e of es) d.entities[e.id] = e;
  return d;
};

describe('design snapshot', () => {
  it('one 40 ft high cube: outside, inside and between assumed finishes', () => {
    const s = designSnapshot(design(box('a', 0, 0)));
    const c = s.containers[0]!;
    expect(c.exterior).toEqual({ L: 12192, W: 2438, H: 2896 });
    expect(c.interior).toEqual({ L: 12032, W: 2352, H: 2698 });
    expect(c.finished).toEqual({ L: 12032 - 128, W: 2352 - 128, H: 2698 - 40 });
    expect(s.finishBasis).toBe('assumed');
    expect(s.total.grossMm2).toBeCloseTo(12192 * 2438, 0);
    expect(s.total.enclosedMm2).toBeCloseTo(12032 * 2352, 0);
    expect(s.total.finishedMm2).toBeCloseTo(11904 * 2224, 0);
    expect(s.issues).toEqual([]);
  });

  it('the floor under furniture: each item once where two overlap, and only what is on the finished floor', () => {
    const bed = (id: string, cx: number, cy: number) => ({ id, levelId: 'g', kind: 'furniture', type: 'bedQueen', cx, cy, rot: 0 }) as Entity;
    const def = FURNITURE_DEFS.bedQueen;
    const one = def.widthMm * def.depthMm;
    const floor = (...es: Entity[]) => designSnapshot(design(box('a', 0, 0), ...es)).rooms[0]!.furnishedMm2;
    const [w, h] = [def.widthMm, def.depthMm];
    expect(floor()).toBe(0);
    // two beds on the same place cover it once
    expect(floor(bed('x', 0, 0), bed('y', 0, 0))).toBe(floor(bed('x', 0, 0)));
    expect(floor(bed('x', 0, 0))).toBeCloseTo(w * Math.min(h, 2224), 0);
    expect(floor(bed('x', 0, 0))).toBeLessThanOrEqual(one);
    // half through the steel at the end: only the half indoors counts
    expect(floor(bed('x', 11904 / 2, 0))).toBeCloseTo((w / 2) * Math.min(h, 2224), 0);
  });

  it('a turned box keeps its length as its length', () => {
    const c = designSnapshot(design(box('a', 0, 0, { rot: 90 }))).containers[0]!;
    expect(c.interior).toEqual({ L: 12032, W: 2352, H: 2698 });
  });

  it('gross = finished + partitions + stair openings + steel and linings, on every sample', () => {
    for (const { id } of SAMPLE_DESIGNS) {
      const s = designSnapshot(sampleDesign(id)!);
      for (const l of s.levels) {
        expect(Math.abs(l.grossMm2 - l.finishedMm2 - l.partitionMm2 - l.stairVoidMm2 - l.shellMm2), `${id} ${l.name}`).toBeLessThan(10);
        expect(l.finishedMm2, id).toBeLessThan(l.grossMm2);
        expect(l.habitableMm2, id).toBeLessThanOrEqual(l.finishedMm2 + 1);
      }
      for (const r of s.rooms) {
        expect(r.finished, `${id} ${r.name}`).not.toBeNull();
        expect(r.name, id).not.toBe('');
        expect(r.room.rects.reduce((t, q) => t + (q.maxX - q.minX) * (q.maxY - q.minY), 0), `${id} ${r.name}`).toBeCloseTo(r.rawMm2, -2);
      }
      expect(new Set(s.rooms.map((r) => r.name)).size, id).toBe(s.rooms.length);
      expect(s.issues.filter((i) => i.severity === 'error'), id).toEqual([]);
    }
  }, 60_000);

  it('rooms add up to the finished floor, and what a room is used for adds up to the room, nothing twice, on every sample', () => {
    const area = (rs: readonly { minX: number; maxX: number; minY: number; maxY: number }[]) => rs.reduce((t, q) => t + (q.maxX - q.minX) * (q.maxY - q.minY), 0);
    for (const { id } of SAMPLE_DESIGNS) {
      const s = designSnapshot(sampleDesign(id)!);
      const sum = s.rooms.reduce((t, r) => t + r.usableMm2, 0);
      expect(Math.abs(sum - s.total.finishedMm2), id).toBeLessThan(10);
      for (const r of s.rooms) {
        const f = r.floor!;
        const parts = [...f.zones, ...f.halls].reduce((t, z) => t + z.areaMm2, 0) + f.openMm2 + f.cornersMm2 + f.otherMm2;
        expect(Math.abs(parts - area(r.finished!.rects)), `${id} ${r.name}`).toBeLessThan(100);
        // no two parts share floor
        const rects = [...f.zones, ...f.halls].flatMap((z) => z.rects);
        for (let i = 0; i < rects.length; i++)
          for (let j = i + 1; j < rects.length; j++) {
            const [a, b] = [rects[i]!, rects[j]!];
            const over = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
            expect(over, `${id} ${r.name}`).toBeLessThan(1);
          }
      }
    }
  }, 60_000);

  it('the pinwheel: 23 openings in steel are 31 cuts, the courtyard is outside, and no room is lost', () => {
    const s = designSnapshot(drawnBefore('pinwheel-eight'));
    expect(s.structural).toHaveLength(23);
    expect(s.steelCuts).toBe(31);
    expect(s.structural.every((x) => x.engineering === 'unresolved')).toBe(true);
    expect(s.courtyards).toHaveLength(1);
    // the courtyard is a square of side 12192 − 2 × 2438 = 7316 mm
    expect(s.courtyards[0]!.areaMm2).toBeCloseTo(7316 * 7316, -1);
    expect(s.total.finishedMm2).toBeLessThan(s.total.grossMm2 - s.total.shellMm2 + 1);
  });

  it('an opening is told apart as drawn, as cut in each wall, and as open through both (brief of 2026-12-31, section 9)', () => {
    const s = designSnapshot(sampleDesign('pinwheel-eight')!);
    const ids = s.structural.flatMap((x) => x.cuts.map((c) => c.id));
    expect(ids).toHaveLength(s.steelCuts);
    expect(new Set(ids).size).toBe(ids.length);
    // the end of one container against the long side of another: 8 ft drawn, the corner posts leave less
    const ends = s.structural.filter((x) => x.kind === 'removal' && x.drawn.widthMm < 2500);
    expect(ends).toHaveLength(3);
    for (const x of ends) {
      const w = x.cuts.map((c) => c.toMm - c.fromMm);
      expect(x.drawn.widthMm).toBe(2438);
      expect(x.clear!.widthMm).toBeCloseTo(Math.min(...w), 6);
      expect(x.clear!.widthMm).toBeLessThan(x.drawn.widthMm - 50);
    }
    for (const x of s.structural)
      for (const c of x.cuts) {
        expect(x.clear!.widthMm).toBeLessThanOrEqual(c.toMm - c.fromMm + 1e-6);
        // posts, wall left and cut make up the wall
        expect(c.toPostsMm[0] + c.toPostsMm[1] + c.toMm - c.fromMm).toBeLessThanOrEqual(c.wallMm + 1e-6);
      }
  });

  it('rooms are numbered by floor, and a theater is called one', () => {
    const s = designSnapshot(sampleDesign('entertainer-two-storey')!);
    const [g, u] = sampleDesign('entertainer-two-storey')!.levels.map((l) => s.rooms.filter((r) => r.levelId === l.id).map((r) => r.mark));
    expect(g).toEqual(['101', '102', '103', '104', '105']);
    expect(u![0]).toBe('201');
    expect(s.rooms.map((r) => r.name)).toContain('Theater');
  });

  it('reports overlaps and near misses, not boxes that touch', () => {
    const codes = (gap: number) => designSnapshot(design(box('a', 0, 0), box('b', 0, 2438 + gap))).issues.map((i) => i.code);
    expect(codes(0)).toEqual([]);
    expect(codes(20)).toEqual(['gap']);
    expect(codes(1000)).toEqual([]);
    expect(codes(-500)).toContain('overlap');
  });

  it('writes what it finds in the units of the plan', () => {
    const said = (gap: number, units: Design['units']) => designSnapshot({ ...design(box('a', 0, 0), box('b', 0, 2438 + gap)), units }).issues.map((i) => i.text).join(' ');
    expect(said(25.4, 'imperial')).toMatch(/stand 0'-1" apart/);
    expect(said(25.4, 'imperial')).not.toMatch(/\d mm/);
    expect(said(25.4, 'metric')).toMatch(/stand 25 mm apart/);
    expect(said(-500, 'imperial')).toMatch(/overlap by [\d.]+ sq ft/);
    expect(said(-500, 'metric')).toMatch(/overlap by 6\.\d+ m²/);
  });

  it('dimension strings end on the overall size', () => {
    const rs = [0, 2438, 4876].map((y) => ({ minX: 0, maxX: 12192, minY: y, maxY: y + 2438 }));
    expect(chainStops(rs, 'y')).toEqual([0, 2438, 4876, 7314]);
  });
});

describe('narrowest way through a room', () => {
  const r = (minX: number, minY: number, maxX: number, maxY: number) => ({ minX, minY, maxX, maxY });
  it('a rectangle: its short side; an L: its narrower arm; a small recess is not a passage', () => {
    expect(narrowestMm([r(0, 0, 5000, 3000)])).toBe(3000);
    expect(narrowestMm([r(0, 0, 5000, 1200), r(0, 1200, 2000, 5000)])).toBe(1200);
    expect(narrowestMm([r(0, 0, 5000, 3000), r(1000, 3000, 1300, 3300)])).toBe(3000);
  });
});
