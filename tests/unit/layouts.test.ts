// The generated large-home layouts must be valid, overlap-free and structurally "clean"
// (every upper box on castings) so that performance runs measure realistic designs.
import { describe, expect, it } from 'vitest';
import { validateDesign } from '../../packages/model/src/v4/index.js';
import { SpatialIndex, supportCheck } from '../../packages/geometry/src/index.js';
import { computeTakeoff, designWarnings } from '../../packages/engine/src/index.js';
import { PERF_SIZES, largeHome, levelsFor } from '../support/layouts.js';

describe('largeHome fixture generator', () => {
  for (const n of [...PERF_SIZES, 250]) {
    it(`${n} containers: valid, no overlaps, upper levels on castings`, () => {
      const d = largeHome(n);
      const v = validateDesign(JSON.parse(JSON.stringify(d)));
      expect(v.ok).toBe(true);
      if (!v.ok) return;
      expect(v.issues).toEqual([]);
      const idx = new SpatialIndex();
      idx.rebuild(v.design);
      const warn = designWarnings(v.design, idx);
      expect(warn.filter((w) => w.code === 'overlap' || w.code === 'unsupported' || w.code === 'bearing' || w.code === 'join-broken')).toEqual([]);
      const sup = supportCheck(v.design, idx);
      expect(sup.every((s) => s.status === 'ground' || s.status === 'castings')).toBe(true);
      const t = computeTakeoff(v.design);
      expect(t.totals.containers).toBe(n);
      expect(v.design.levels).toHaveLength(levelsFor(n));
    });
  }
});
