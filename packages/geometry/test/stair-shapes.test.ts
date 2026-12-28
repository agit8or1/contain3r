import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { stairOptions } from '../src/index.js';

const stair = (over: Partial<OutdoorEntity> = {}): OutdoorEntity => ({ id: 's', kind: 'outdoor', type: 'stairsInterior', levelId: 'x', cx: 0, cy: 0, rot: 90, widthMm: 914, depthMm: 3810, risers: 16, ...over }) as OutdoorEntity;
const home = (s: OutdoorEntity, box = true): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  if (box) d.entities.c = { id: 'c', levelId, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
  d.entities.s = { ...s, levelId };
  return d;
};
const of = (s: OutdoorEntity, box = true) => { const d = home(s, box); return stairOptions(d, d.entities.s as OutdoorEntity, 2896); };

describe('other shapes for a stair', () => {
  it('the same number of steps in every shape, with a landing as one of them', () => {
    const [straight, quarter, half] = of(stair());
    expect(straight).toMatchObject({ flights: [15], shortMm: 914, longMm: 3810, fits: true });
    for (const o of [quarter!, half!]) expect(o.flights[0]! + o.flights[1]! + 1).toBe(15);
    // 7 + 7 steps beside each other: two flights and the well wide, a landing and seven steps long
    expect(half).toMatchObject({ flights: [7, 7], shortMm: 1928, longMm: 914 + 7 * 254, fits: true });
    // the short leg stays within the container
    expect(quarter!.shortMm).toBeLessThanOrEqual(2438 - 250);
    expect(quarter!.fits).toBe(true);
  });
  it('too wide to turn back within one container; outside of any it is not known', () => {
    expect(of(stair({ widthMm: 1200 })).find((o) => o.shape === 'half')!.fits).toBe(false);
    expect(of(stair(), false).every((o) => o.fits === null)).toBe(true);
  });
  it('a few steps have no turn; shallow steps are given the usual depth', () => {
    expect(of(stair({ risers: 4 })).map((o) => o.shape)).toEqual(['straight']);
    expect(of(stair({ depthMm: 2000 }))[0]!.longMm).toBe(15 * 254);
  });
});
