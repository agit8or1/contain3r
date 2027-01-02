/** The home turned and mirrored (cost directive, section 51). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { turnings } from '../src/index.js';
describe('turnings', () => {
  it('no glass is lost or gained by turning, and a quarter turn moves each side one on', () => {
    for (const s of SAMPLE_DESIGNS) {
      const t = turnings(sampleDesign(s.id, new Date(0))!);
      if (!t) continue;
      const sum = (x: typeof t.now) => Object.values(x.sf).reduce((a, b) => a + b, 0);
      expect(t.all).toHaveLength(16);
      for (const x of t.all) expect(sum(x), s.id).toBeCloseTo(sum(t.now), 6);
      const q = t.all.find((x) => x.turnDeg === 90 && !x.mirrored)!;
      expect([q.sf.north, q.sf.east, q.sf.south, q.sf.west].map((v) => v.toFixed(6))).toEqual([t.now.sf.west, t.now.sf.north, t.now.sf.east, t.now.sf.south].map((v) => v.toFixed(6)));
      const m = t.all.find((x) => x.turnDeg === 0 && x.mirrored)!;
      expect(m.sf.east).toBeCloseTo(t.now.sf.west, 6);
      expect(t.all[0]!.lowSunSf).toBeLessThanOrEqual(t.now.lowSunSf + 0.051);
    }
  });
  it('starts from the way entered', () => {
    const d = structuredClone(sampleDesign('two-bedroom', new Date(0))!);
    expect(turnings(d)!.known).toBe(false);
    d.conditions = { facingDeg: { value: 90, source: 'own' } } as never;
    const t = turnings(d)!;
    expect(t.known).toBe(true);
    expect(t.now.facingDeg).toBe(90);
    expect(t.all.find((x) => x.turnDeg === 270 && !x.mirrored)!.facingDeg).toBe(0);
  });
});
