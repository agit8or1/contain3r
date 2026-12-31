/** The floor things need to be used, apart from the floor they stand on (owner's directive 2026-12-29, section 15). */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SampleBuilder, sampleDesign, type Design, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { entityRect, openingHost, openingPlacement } from '@contain3r/geometry';
import { findings, floorAccount, operatingAreas, windowReach } from '../src/index.js';
import { computeTakeoffV2 } from '@contain3r/engine';
import { designFacts } from '../src/checks/facts.js';
import { NEEDS_NO_FLOOR } from '../src/space/operate.js';
import { templates } from './templates.js';

const NOW = new Date(0);
const box = (): Design => {
  const b = new SampleBuilder('Operate', ['Ground'], NOW);
  b.box('a', 0, '40hc', 0, 0, 'A');
  b.opening('a', 'S', 0, 'door', 914);
  b.opening('a', 'N', 3000, 'window', 1219);
  return b.d;
};
const put = (d: Design, id: string, type: FurnitureEntity['type'], cx: number, cy: number, rot: FurnitureEntity['rot'] = 0): Design => ({ ...d, entities: { ...d.entities, [id]: { id, levelId: d.levels[0]!.id, kind: 'furniture', type, cx, cy, rot } as FurnitureEntity } });
const of = (d: Design, id: string) => operatingAreas(designFacts(d)).filter((a) => a.id === id);
const deep = (r: { minX: number; maxX: number; minY: number; maxY: number }) => Math.min(r.maxX - r.minX, r.maxY - r.minY);

describe('the floor things need to be used', () => {
  it('drawers, doors, flaps, beds, chairs and equipment each have their own kind and size', () => {
    const at = (type: FurnitureEntity['type']) => of(put(box(), 'x', type, -3000, 0), 'x');
    expect(at('dresser').map((a) => a.what)).toEqual(['drawers', 'stand']);
    expect(deep(at('dresser')[0]!.rects[0]!)).toBeCloseTo(406, 0);
    expect(at('pantry').map((a) => a.what)).toEqual(['doors', 'stand']);
    expect(at('dishwasher').map((a) => a.what)).toEqual(['appliance', 'stand']);
    expect(at('diningTable4').map((a) => [a.what, a.rects.length])).toEqual([['chairs', 4]]);
    expect(at('waterHeater').map((a) => a.what)).toEqual(['service']);
    // a bed for two is got into from both sides, a bed for one from the freer one
    expect(at('bedQueen').map((a) => [a.what, a.rects.length])).toEqual([['bed', 2], ['bed', 1]]);
    expect(at('bedTwin').map((a) => [a.what, a.rects.length])).toEqual([['bed', 1], ['bed', 1]]);
  });
  it('none of it lies on the thing itself; what is in the way is measured', () => {
    const d = put(box(), 'x', 'dresser', -3000, 0);
    const own = entityRect(d, d.entities.x!)!;
    const a = of(d, 'x')[0]!;
    const r = a.rects[0]!;
    expect(Math.min(r.maxX, own.maxX) - Math.max(r.minX, own.minX) > 1 && Math.min(r.maxY, own.maxY) - Math.max(r.minY, own.minY) > 1).toBe(false);
    expect(a.blockedMm2).toBeLessThan(1);
    const before = put(d, 'y', 'closet', (r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
    expect(of(before, 'x')[0]!.blockedMm2).toBeGreaterThan(0.2 * (r.maxX - r.minX) * (r.maxY - r.minY));
  });
  it('a hinged door swings over floor, a sliding one does not', () => {
    const swing = operatingAreas(designFacts(box())).filter((a) => a.what === 'swing');
    expect(swing).toHaveLength(1);
    expect(deep(swing[0]!.rects[0]!)).toBeCloseTo(914, 0);
    const d = box();
    const door = Object.values(d.entities).find((e) => e.kind === 'opening' && e.type === 'door')!;
    const slid = { ...d, entities: { ...d.entities, [door.id]: { ...door, type: 'pocketDoor' } } } as Design;
    expect(operatingAreas(designFacts(slid)).filter((a) => a.what === 'swing')).toEqual([]);
  });
  it('a window: reached over a counter and beside a bed, not over a row of deep things; the advice says so', () => {
    const d = box();
    const w = Object.values(d.entities).find((e) => e.kind === 'opening' && e.type === 'window')!;
    const p = openingPlacement(w as never, openingHost(d, w as never))!;
    const inY = Math.sign(-p.center.y);
    const near = (x: Design) => windowReach(designFacts(x))[0]!;
    expect(near(d).stand).not.toBeNull();
    expect(near(put(d, 'c', 'counter', p.center.x, p.center.y + inY * 420)).stand).not.toBeNull();
    // beds side by side along the wall, wider than an arm reaches past
    const deepRow = [-1400, 0, 1400].reduce((x, dx, i) => put(x, `b${i}`, 'bedFull', p.center.x + dx, p.center.y + inY * 1100), d);
    const shut = near(deepRow);
    expect(shut.stand).toBeNull();
    expect(shut.ids.length).toBeGreaterThan(0);
    const said = findings(deepRow, { takeoff: computeTakeoffV2(deepRow) }).filter((x) => x.rule === 'livable.window-reach');
    expect(said).toHaveLength(1);
    expect(said[0]!.severity).toBe('info');
    expect(said[0]!.text).toContain('full bed');
  });
  it.each(templates())('$id: areas have a size and a room, and the free floor for them is part of the floor', ({ make }) => {
    const d = make();
    const areas = operatingAreas(designFacts(d));
    expect(areas.length).toBeGreaterThan(0);
    for (const a of areas) for (const r of a.rects) expect(deep(r)).toBeGreaterThan(0);
    const whole = floorAccount(d).at(-1)!;
    expect(whole.operatingMm2).toBeGreaterThan(0);
    expect(whole.operatingMm2 + whole.furnitureMm2).toBeLessThanOrEqual(whole.finishedMm2 + whole.overStairsMm2 + 1);
  });
  it('the sample homes: every window can be reached, or is named', () => {
    const d = sampleDesign('two-bedroom', NOW)!;
    const list = windowReach(designFacts(d));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((w) => w.stand !== null || w.ids.length > 0)).toBe(true);
  });
});

describe('every kind of furniture', () => {
  it('has the floor it is used from, or is named as one that needs none', () => {
    const base = sampleDesign('one-bedroom', new Date(0))!;
    const box = Object.values(base.entities).find((e) => e.kind === 'container')!;
    const any = Object.values(base.entities).find((e) => e.kind === 'furniture')!;
    const at = box.kind === 'container' ? { cx: box.cx, cy: box.cy } : { cx: 0, cy: 0 };
    const one = (type: FurnitureType) => ({ ...base, entities: { ...Object.fromEntries(Object.entries(base.entities).filter(([, e]) => e.kind === 'container')), thing: { ...any, id: 'thing', type, rot: 0, ...at } } }) as Design;
    const without = (Object.keys(FURNITURE_DEFS) as FurnitureType[]).filter((t) => !operatingAreas(designFacts(one(t))).some((a) => a.id === 'thing'));
    expect(without.filter((t) => !NEEDS_NO_FLOOR.test(t))).toEqual([]);
    expect((Object.keys(FURNITURE_DEFS) as FurnitureType[]).filter((t) => NEEDS_NO_FLOOR.test(t) && !without.includes(t))).toEqual([]);
  });
});
