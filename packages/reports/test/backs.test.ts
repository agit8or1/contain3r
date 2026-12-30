/** What stands with its back to something: a headboard, a chest of drawers, a basin with its pipes. */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, SampleBuilder, furnitureFront, sampleDesign, wizardCombinations, wizardDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { corrections } from '../src/checks/correct.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { inGlare, standingFree, withoutBack } from '../src/checks/livability.js';
import { finishHome } from '../src/index.js';

const loose = (d: Design) => withoutBack(designFacts(d)).map((q) => q.e.id);
const of = (d: Design, t: RegExp) => Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture' && t.test(e.type));
/** one open container with a bed at `x` from its west end, its head to the west */
const room = (x: number, more?: (b: SampleBuilder) => void) => {
  const b = new SampleBuilder('Backs', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'A');
  b.opening('a', 'S', 4000, 'door');
  b.furn('a', 'bedQueen', 90, x, 50, true);
  more?.(b);
  return b.d;
};
const ask = (d: Design) => {
  const o = { takeoff: computeTakeoffV2(d) };
  const x = findings(d, o).find((q) => q.rule === 'livable.backs');
  return x ? corrections(d, x, o) : null;
};

describe('furniture with nothing behind it', () => {
  it('is a bed with its head in the open, not one at a wall or at a bookcase', () => {
    expect(loose(room(50))).toEqual([]);
    expect(loose(room(3000))).toHaveLength(1);
    expect(loose(room(3000, (b) => b.furn('a', 'bookshelf', 270, 2690, 350, true)))).toEqual([]);
    // a nightstand is no headboard
    expect(loose(room(3000, (b) => b.furn('a', 'nightstand', 90, 2470, 50, true)))).toHaveLength(1);
  });
  it('is moved to a wall, and never becomes a smaller bed', () => {
    const d = room(3000);
    const c = ask(d)!;
    expect(c.reason).toBe(null);
    expect(c.proposals.length).toBeGreaterThan(0);
    for (const p of c.proposals) {
      expect(loose(p.next)).toEqual([]);
      expect(of(p.next, /^bed/).map((e) => e.type)).toEqual(['bedQueen']);
    }
  });
  it('stays where it is when it is locked', () => {
    const d = room(3000);
    const bed = of(d, /^bed/)[0]!;
    expect(ask({ ...d, entities: { ...d.entities, [bed.id]: { ...bed, locked: true } } })!.proposals).toEqual([]);
  });
  it('is in no sample', () => {
    expect(SAMPLE_DESIGNS.filter((s) => loose(sampleDesign(s.id, new Date(0))!).length).map((s) => s.id)).toEqual([]);
  }, 120_000);
});

it('a small vanity in place of a larger one looks the same way, and a bathroom with a shower keeps its tub', () => {
  // the third floor of this home has a bathroom whose toilet is too near the tub
  const raw = wizardDesign([...wizardCombinations()][657]!);
  const done = finishHome(raw, { electrical: false, hvac: false, space: false }).design;
  expect(of(done, /^bathtub/)).toHaveLength(of(raw, /^bathtub/).length);
  expect(of(raw, /^bathtub/).length).toBeGreaterThan(0);
  expect(withoutBack(designFacts(done)).filter((q) => /^vanity/.test(q.e.type))).toEqual([]);
  for (const v of of(done, /^vanity/)) {
    const was = raw.entities[v.id] as FurnitureEntity;
    if (was.type !== v.type) expect(furnitureFront(v.type, v.rot)).toEqual(furnitureFront(was.type, was.rot));
  }
}, 120_000);

it('a tall bookcase is named where no wall can hold it, and not against one', () => {
  const free = (d: Design) => standingFree(designFacts(d)).map((q) => q.e.type);
  expect(free(room(3000, (b) => b.furn('a', 'bookshelf', 270, 2690, 350, true)))).toEqual(['bookshelf']);
  expect(free(room(50, (b) => b.furn('a', 'bookshelf', 180, 5000, 50, true)))).toEqual([]);
});

it('a television across from a window is named, one with the window at its side is not', () => {
  const tv = (x: number) => {
    const b = new SampleBuilder('Glare', ['Ground'], new Date(0));
    b.box('a', 0, '40hc', 0, 0, 'A');
    b.box('b', 0, '40hc', 0, 2438, 'B');
    b.join('a', 'b');
    b.opening('b', 'S', 0, 'largeWindow');
    b.furn('a', 'tvStand', 180, x, 50, true);
    return inGlare(designFacts(b.d)).map((q) => q.e.type);
  };
  expect(tv(5200)).toEqual(['tvStand']);
  expect(tv(300)).toEqual([]);
});
