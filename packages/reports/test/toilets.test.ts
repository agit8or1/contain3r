import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, wizardCombinations, wizardDesign, type Design } from '@contain3r/model/v4';
import { clearAround, designFacts } from '../src/checks/facts.js';

/** toilets with less than 15 in from the middle to a side, or 21 in in front, as the code check measures them */
const tight = (d: Design): string[] => {
  const f = designFacts(d);
  return f.rooms.flatMap((r) =>
    r.furniture.flatMap((e) => {
      if (e.type !== 'toilet') return [];
      const c = clearAround(f, r, e);
      return c.sideMm >= 381 && c.frontMm >= 533.4 ? [] : [`${r.name}: side ${Math.round(c.sideMm)}, front ${Math.round(c.frontMm)}`];
    }),
  );
};

describe('room around every toilet', () => {
  it.each(SAMPLE_DESIGNS.map((s) => s.id))('sample %s', (id) => expect(tight(sampleDesign(id)!)).toEqual([]));
  // every seventh of the wizard's combinations, which reaches every kind and size of bathroom
  it('design wizard', () => {
    const some = wizardCombinations().filter((_, i) => i % 7 === 0);
    expect(some.flatMap((o) => tight(wizardDesign(o, new Date(0))))).toEqual([]);
  }, 60_000);
});
