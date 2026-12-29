/** Every part of the finished floor once, by its use (owner's directive 2026-12-29, section 4). */
import { describe, expect, it } from 'vitest';
import { SampleBuilder, sampleDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { designSnapshot } from '@contain3r/engine';
import { FLOOR_USES, FLOOR_USE_KINDS, floorAccount } from '../src/index.js';
import { templates } from './templates.js';

const NOW = new Date(0);
const adds = (d: Design, id: string) => {
  const list = floorAccount(d);
  const whole = list.at(-1)!;
  expect(whole.levelId).toBeNull();
  for (const a of list) {
    const parts = FLOOR_USE_KINDS.map((k) => a.uses[k]);
    expect(Math.min(...parts), `${id} ${a.levelId}`).toBeGreaterThanOrEqual(0);
    // to a thousandth of the floor
    expect(Math.abs(parts.reduce((n, x) => n + x, 0) / a.finishedMm2 - 1), `${id} ${a.levelId}`).toBeLessThan(0.001);
    expect(a.grossMm2, id).toBeCloseTo(a.finishedMm2 + a.wallsMm2 + a.overStairsMm2, -1);
    expect(a.wallsMm2).toBeGreaterThan(0);
    expect(a.furnitureMm2).toBeLessThanOrEqual(a.finishedMm2);
  }
  for (const k of FLOOR_USE_KINDS) expect(list.slice(0, -1).reduce((n, a) => n + a.uses[k], 0)).toBeCloseTo(whole.uses[k], 0);
  return whole;
};
const items = (d: Design, re: RegExp) => Object.values(d.entities).some((e) => e.kind === 'furniture' && re.test(e.type));

describe('what the finished floor is for', () => {
  it.each(templates())('$id: the uses add up to the finished floor of every storey', ({ id, make }) => {
    const d = make();
    const a = adds(d, id);
    if (items(d, /^toilet/)) expect(a.uses.bathroom, id).toBeGreaterThan(0);
    if (items(d, /^(closet|pantry|dresser|bookshelf)/)) expect(a.uses.storage, id).toBeGreaterThan(0);
    expect(a.uses.stairs > 0, id).toBe(Object.values(d.entities).some((e) => e.kind === 'outdoor' && e.type === 'stairsInterior'));
    // the homes of the program have no floor nobody gets to
    expect(a.uses.shut, id).toBe(0);
  });

  const box = (more?: (b: SampleBuilder) => void): Design => {
    const b = new SampleBuilder('Account', ['Ground'], NOW);
    b.box('a', 0, '40hc', 0, 0, 'A');
    b.opening('a', 'S', 0, 'door', 914);
    more?.(b);
    return b.d;
  };
  const put = (d: Design, id: string, type: FurnitureEntity['type'], cx: number, cy: number): Design => ({ ...d, entities: { ...d.entities, [id]: { id, levelId: d.levels[0]!.id, kind: 'furniture', type, cx, cy, rot: 0 } as FurnitureEntity } });
  it('two closets in the same place are counted once', () => {
    const one = floorAccount(put(box(), 'c1', 'closet', 3000, 0)).at(-1)!;
    const both = put(put(box(), 'c1', 'closet', 3000, 0), 'c2', 'closet', 3000, 0);
    expect(one.uses.storage).toBeGreaterThan(0);
    expect(adds(both, 'closets').uses.storage).toBeCloseTo(one.uses.storage, 0);
  });
  it('a second building without a door is floor nobody gets to, and belongs to the sum', () => {
    const d = box((b) => b.box('z', 0, '20hc', 0, 12000, 'Z'));
    const shut = designSnapshot(d).rooms.find((r) => r.room.containerIds.includes('z'))!;
    expect(adds(d, 'two').uses.shut).toBeCloseTo(shut.usableMm2, 0);
  });
  it('outdoor floor is given apart', () => {
    const a = floorAccount(sampleDesign('courtyard-six', NOW)!).at(-1)!;
    expect(a.outdoors.courtyardMm2).toBeGreaterThan(0);
    expect(a.finishedMm2 + a.wallsMm2 + a.overStairsMm2).toBeCloseTo(a.grossMm2, -1);
  });
  it('every use has a name and says what is in it', () => {
    for (const k of FLOOR_USE_KINDS) expect(FLOOR_USES[k].label.length && FLOOR_USES[k].about.length).toBeTruthy();
  });
});
