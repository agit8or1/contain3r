/** The owner's own distances to use things (owner's directive 2026-12-29, section 15). */
import { describe, expect, it } from 'vitest';
import { USE_DISTANCES, parseUseDistances, sampleDesign, validateDesign, type Design, type FurnitureType, type UseDistances } from '@contain3r/model/v4';
import { EditorStore, setUseDistances } from '@contain3r/editor-core';
import { designFacts } from '../src/checks/facts.js';
import { livabilityRemarks } from '../src/checks/livability.js';
import { FIT_NEEDS, furnitureFit, needsOf } from '../src/space/fit.js';
import { operatingAreas } from '../src/space/operate.js';
import { spaceReport } from '../src/space/score.js';

const home = sampleDesign('family-four-bedroom', new Date(0))!;
const as = (own?: UseDistances): Design => ({ ...structuredClone(home), ...(own ? { useDistances: own } : {}) });
const fit = (d: Design) => { const f = designFacts(d); return f.rooms.flatMap((r) => furnitureFit(f, r)); };
const deep = (d: Design, type: RegExp, what: string) => operatingAreas(designFacts(d)).filter((a) => a.what === what && type.test((d.entities[a.id] as { type: string }).type)).map((a) => Math.min(...a.rects.map((r) => Math.min(r.maxX - r.minX, r.maxY - r.minY))));

describe('the owner’s own distances', () => {
  it('the values shown are the ones used without them', () => {
    const first = (t: FurnitureType) => FIT_NEEDS[t]!.front[1];
    expect(FIT_NEEDS.bedQueen!.side![1]).toBe(USE_DISTANCES.bedSideMm.usual);
    expect(FIT_NEEDS.diningTable4!.round![1]).toBe(USE_DISTANCES.tableMm.usual);
    for (const [k, types] of Object.entries({ bedFootMm: ['bedKing', 'bedTwin'], deskMm: ['desk'], seatMm: ['sofa', 'loveseat'], kitchenMm: ['stove', 'fridge', 'sink', 'dishwasher', 'island'], laundryMm: ['washer', 'dryer'], storageMm: ['pantry', 'dresser'], vanityMm: ['vanity', 'vanityDouble'] }) as [keyof typeof USE_DISTANCES, FurnitureType[]][])
      for (const t of types) expect(first(t), t).toBe(USE_DISTANCES[k].usual);
    expect(FIT_NEEDS.closet!.front[1]).toBe(USE_DISTANCES.storageMm.other);
    for (const t of Object.keys(FIT_NEEDS) as FurnitureType[]) expect(needsOf(home, t)).toBe(FIT_NEEDS[t]);
  });
  it('every item with a need follows one of them', () => {
    const all = as(Object.fromEntries(Object.keys(USE_DISTANCES).map((k) => [k, 1234])));
    for (const t of Object.keys(FIT_NEEDS) as FurnitureType[]) {
      const n = needsOf(all, t)!;
      expect([n.front[1], ...(n.side ? [n.side[1]] : []), ...(n.round ? [n.round[1]] : [])].every((x) => x === 1234), t).toBe(true);
    }
  });
  it('more room wanted beside a bed: the areas are deeper and the score of the furniture goes by it', () => {
    const [less, usual, more] = [as({ bedSideMm: 300, bedFootMm: 300 }), as(), as({ bedSideMm: 1500, bedFootMm: 1500 })];
    expect(Math.max(...deep(more, /^bed/, 'bed'))).toBeCloseTo(1500, 0);
    const part = (d: Design) => spaceReport(d).score.parts.find((p) => p.part === 'furniture')!.value!;
    // a bed that has less than is comfortable already counts as tight: more things with a wish show it
    expect(part(more)).toBeLessThanOrEqual(part(usual));
    expect(part(as({ bedSideMm: 1500, tableMm: 1500, kitchenMm: 1500, seatMm: 1500, storageMm: 1500, vanityMm: 1500 }))).toBeLessThan(part(usual));
    expect(part(less)).toBeGreaterThanOrEqual(part(usual));
    // what is still named has less than that: a bed at a wall
    expect(fit(less).filter((x) => /^bed/.test(x.type)).flatMap((x) => x.short).every((x) => x.mm < 300 && x.goodMm === 300)).toBe(true);
  });
  it('drawers, doors and flaps come out as far as entered', () => {
    const d = as({ drawerMm: 500, applianceMm: 700, fridgeMm: 900 });
    for (const x of deep(d, /^dresser/, 'drawers')) expect(x).toBeCloseTo(500, 0);
    for (const x of deep(d, /^dishwasher/, 'appliance')) expect(x).toBeLessThanOrEqual(700.5);
    expect(operatingAreas(designFacts(d)).filter((a) => a.what === 'appliance').some((a) => a.rects.some((r) => [r.maxX - r.minX, r.maxY - r.minY].some((x) => Math.abs(x - 900) < 1)))).toBe(true);
  });
  it('kept with the design, read back, and undone; nonsense is refused or left out', () => {
    const s = new EditorStore(structuredClone(home));
    expect(s.execute(setUseDistances({ bedSideMm: 700 })).ok).toBe(true);
    expect(s.doc.entities).toEqual(home.entities);
    const back = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(back.ok && back.design.useDistances).toEqual({ bedSideMm: 700 });
    expect(s.execute(setUseDistances({ bedSideMm: 9000 })).ok).toBe(false);
    s.undo();
    expect(s.doc.useDistances).toBeUndefined();
    const odd = validateDesign({ ...JSON.parse(JSON.stringify(home)), useDistances: { bedSideMm: 'wide', deskMm: 800, other: 3 } });
    expect(odd.ok && odd.design.useDistances).toEqual({ deskMm: 800 });
    const none = validateDesign(JSON.parse(JSON.stringify(home)));
    expect(none.ok && 'useDistances' in none.design).toBe(false);
  });
});

describe('targets for the kitchen, the table and the theater', () => {
  const said = (d: Design, rule: string) => livabilityRemarks(d, designFacts(d)).find((x) => JSON.stringify(x).includes(rule));
  const pinwheel = sampleDesign('pinwheel-eight', new Date(0))!;
  const better = sampleDesign('pinwheel-eight-a', new Date(0))!;
  it('the advice goes by the owner’s own value, stricter or looser', () => {
    expect(said(pinwheel, 'kitchen-way')).toBeDefined();
    expect(said({ ...pinwheel, useDistances: { triangleMm: 12_000 } }, 'kitchen-way')).toBeUndefined();
    expect(said(better, 'kitchen-way')).toBeUndefined();
    expect(said({ ...better, useDistances: { triangleMm: 4000 } }, 'kitchen-way')).toBeDefined();
    expect(said(better, 'seat-rows')).toBeUndefined();
    expect(said({ ...better, useDistances: { seatRowMm: 1500 } }, 'seat-rows')).toBeDefined();

  });
  it('a way through the kitchen has limits of its own', () => {
    expect(parseUseDistances({ triangleMm: 9000, chairMm: 9000, aisleMm: 1200 })).toEqual({ distances: { triangleMm: 9000, aisleMm: 1200 }, bad: ['useDistances.chairMm'] });
  });
});
