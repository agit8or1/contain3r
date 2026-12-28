/** Valves, cleanouts and filters somebody has to reach (directive 2026-12-27, section 23). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { plumbingPlan } from '../src/index.js';
import { servicePoints } from '../src/service-points.js';

const points = (d: Design) => servicePoints(d, plumbingPlan(d));

describe('places to keep reachable', () => {
  it('every home with water has one main shut-off and a cleanout where the drain leaves', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id)!;
      const w = plumbingPlan(d);
      const ps = points(d);
      expect(new Set(ps.map((p) => p.mark)).size, s.id).toBe(ps.length);
      if (!w.fixtures.length) continue;
      expect(ps.filter((p) => /^Main shut-off/.test(p.what)).map((p) => p.at), s.id).toEqual([w.service]);
      if (w.runs.some((r) => r.system === 'drain')) expect(ps.find((p) => p.kind === 'cleanout')!.at, s.id).toEqual(w.service);
      expect(ps.filter((p) => /^Cold water to/.test(p.what)).length, s.id).toBe(w.fixtures.filter((f) => /eater/.test(f.type)).length);
    }
  });
  it('a home of more floors has one at the foot of the stack, unless another is right beside it', () => {
    const d = sampleDesign('townhouse')!;
    const w = plumbingPlan(d);
    const cleanouts = points(d).filter((p) => p.kind === 'cleanout');
    expect(cleanouts.some((p) => Math.hypot(p.at.x - w.stack!.x, p.at.y - w.stack!.y) < 1500)).toBe(true);
    for (const [i, a] of cleanouts.entries()) for (const b of cleanouts.slice(i + 1)) expect(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y)).toBeGreaterThanOrEqual(1500);
  });
  it('without water there are only filters', () => {
    const d = sampleDesign('townhouse')!;
    const dry = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind !== 'furniture' && !(e.kind === 'device' && e.type === 'tanklessHeater'))) };
    expect(points(dry).filter((p) => p.kind !== 'filter')).toEqual([]);
  });
});
