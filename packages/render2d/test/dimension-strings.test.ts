import { describe, expect, it } from 'vitest';
import { dimensionFaults, dimensionString, type Prim } from '../src/drawing.js';

const drawn = (vals: number[], units: 'imperial' | 'metric' = 'imperial', o: Parameters<typeof dimensionString>[6] = {}) => {
  const prims: Prim[] = [];
  dimensionString(prims, vals, (v) => v / 20, 50, 'x', units, o);
  return prims;
};
const words = (ps: readonly Prim[]) => ps.flatMap((p) => (p.t === 'text' ? [p.text] : []));

describe('strings of dimensions', () => {
  it('each is rounded by itself: a string may differ from its total by rounding, and that is no fault', () => {
    // three parts of 1/16 in more than an eighth each, as drawn: the exact lengths add up
    const third = 25.4 * (40 + 1 / 16 - 0.001);
    const ps = drawn([0, third, 2 * third, 3 * third]);
    expect(words(ps)).toEqual([`3'-4"`, `3'-4"`, `3'-4"`]);
    expect(dimensionFaults('plan', ps)).toEqual([]);
    expect(dimensionFaults('plan', drawn([0, 1000.4, 2000.8, 3001.2], 'metric'))).toEqual([]);
  });
  it('a number that is not its length is found', () => {
    const ps = drawn([0, 1000, 2500, 4000]).map((p) => (p.t === 'text' && p.text === `4'-11"` ? { ...p, text: `4'-11 1/2"` } : p));
    expect(dimensionFaults('plan', ps)).toEqual([expect.stringMatching(/“4'-11 1\/2"” is written on a length of 1500\.0 mm/), expect.stringMatching(/is written on/)]);
  });
  it('a string that leaves something out does not come to its total', () => {
    const ps = drawn([0, 1000, 2500, 4000]).map((p) => (p.t === 'text' && p.dim ? { ...p, dim: { ...p.dim, string: STRING } } : p));
    expect(dimensionFaults('plan', ps)).toEqual([expect.stringMatching(/do not come to 4300\.0 mm/)]);
  });
  it('boxes stored in whole millimetres may come to a whole foot', () => {
    expect(dimensionFaults('plan', drawn([0, 17069], 'imperial', { boxes: 7 }))).toEqual([]);
    expect(words(drawn([0, 17066], 'imperial', { boxes: 7 }))).toEqual([`56'-0"`]);
  });
});
const STRING = [1000, 1500, 1800];
