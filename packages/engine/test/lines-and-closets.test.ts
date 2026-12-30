/** Refrigerant lines keep to the home, and a walk-in closet has its name. */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, sampleDesign, type FurnitureEntity } from '@contain3r/model/v4';
import { designSnapshot, hvacPlan, inferUse, withHvac } from '../src/index.js';

describe('refrigerant lines', () => {
  it('go around the courtyard, with the length of the way drawn', () => {
    const d = withHvac(sampleDesign('courtyard-six')!);
    const yard = designSnapshot(d).courtyards[0]!;
    // the yard less a strip along its walls
    const { minX, maxX, minY, maxY } = yard.bounds;
    const [x0, x1, y0, y1] = [minX + 1000, maxX - 1000, minY + 1000, maxY - 1000];
    const lines = hvacPlan(d).runs.filter((r) => r.system === 'lineset');
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) {
      let drawn = 0;
      l.pts.forEach((b, i) => {
        if (!i) return;
        const a = l.pts[i - 1]!;
        expect(Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), `${l.from} is square`).toBeLessThan(1);
        drawn += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        const crosses = Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1;
        expect(crosses, `${l.from} crosses the yard`).toBe(false);
      });
      expect(l.lengthMm).toBeGreaterThanOrEqual(Math.floor(drawn));
    }
  });
});

describe('walk-in closets', () => {
  const items = (...types: (keyof typeof FURNITURE_DEFS)[]) => types.map((type, i) => ({ id: `f${i}`, kind: 'furniture', type, levelId: 'g', cx: 0, cy: 0, rot: 0 }) as unknown as FurnitureEntity);
  it('closets and a dresser in a small room', () => {
    expect(inferUse(items('closet', 'dresser', 'closet'), 6.4e6, 2280, 2800)).toBe('closet');
  });
  it('not a larger room, which may be a bedroom without its bed, nor a dresser alone', () => {
    expect(inferUse(items('closet', 'dresser'), 11e6, 2280, 4800)).toBe('unassigned');
    expect(inferUse(items('dresser'), 6.4e6, 2280, 2800)).toBe('unassigned');
  });
  it('on the plan of a sample', () => {
    const r = designSnapshot(sampleDesign('spa-retreat')!).rooms;
    expect(r.some((q) => q.name === 'Closet')).toBe(true);
    expect(r.some((q) => q.name === 'Room')).toBe(false);
  });
});
