/** The ways to join an upper floor side by side (space-planning directive, section 11). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { costDifference } from '../src/index.js';
import { designFacts } from '../src/checks/facts.js';
import { FLOOR_WAYS, comparingFloors } from '../src/checks/floor-ways.js';
import { floorParts } from '../src/checks/floor-parts.js';
import { drawnBefore } from './drawn-before.js';

const compared = (d: Design) => {
  const g = comparingFloors(d);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
};
describe('ways to join an upper floor, side by side', () => {
  const d = drawnBefore('courtyard-ten');
  const was = JSON.stringify(d);
  const [floor, ...more] = compared(d);
  const way = (id: keyof typeof FLOOR_WAYS) => floor!.ways.find((w) => w.id === id)!;
  it('lists every way once, the design unchanged', () => {
    expect(more).toEqual([]);
    expect(floor!.ways.map((w) => w.id).sort()).toEqual(Object.keys(FLOOR_WAYS).sort());
    expect(JSON.stringify(d)).toBe(was);
  });
  it('what can be tried is a whole design, joined, and has the figures of the estimate', () => {
    for (const id of ['container', 'deck'] as const) {
      const w = way(id);
      expect(w.state).toBe('drawn');
      expect(validateDesign(JSON.parse(JSON.stringify(w.next)))).toMatchObject({ ok: true });
      expect(floorParts(designFacts(w.next!))).toEqual([]);
      const c = costDifference(d, w.next!);
      expect(w.cents).toEqual({ is: c.cents, low: c.lowCents, high: c.highCents });
      expect(w.cents!.is).toBeGreaterThan(0);
      expect(w.walkMm!).toBeLessThan(way('apart').walkMm!);
    }
    // a 40 ft container gives floor; a deck gives none indoors, and its way is outdoors
    expect(way('container').floorMm2!).toBeGreaterThan(20e6);
    expect(way('container').outdoorsMm).toBe(0);
    expect(way('deck').floorMm2).toBe(0);
    expect(way('deck').outdoorsMm).toBeGreaterThan(12_000);
  });
  it('one stair for all: worked out, never offered, with the longer walk and the question of ways out', () => {
    const w = way('one-stair');
    expect(w.next).toBeNull();
    expect(w.farthestMm!).toBeGreaterThan(way('container').farthestMm!);
    expect(w.points.join(' ')).toMatch(/one way down.*building department/);
    expect(w.points.join(' ')).toMatch(/not in the estimate/);
  });
  it('what is not drawn has no figures, and unknown is not nothing', () => {
    for (const id of ['bridge', 'moved'] as const) expect(way(id)).toMatchObject({ state: 'not-drawn', next: null, cents: null, floorMm2: null, walkMm: null });
    // the open middle between the upper wings is the length of the container that stands below, 40 ft
    expect(way('bridge').structure).toMatch(/about 40'-0" with nothing below.*only an engineer/);
  });
  it('says nothing about homes whose upper floor is in one piece', () => {
    expect(compared(sampleDesign('two-bedroom', new Date(0))!)).toEqual([]);
    expect(compared(wizardDesign({ layout: 'side', bedrooms: 3, bathrooms: 2, floors: 2 } as never, new Date(0)))).toEqual([]);
  });
});
