/** Optimize Design with another number of rooms (in a file of its own so that it runs beside the others). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { intentGaps, optimizeDesign } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const NOW = new Date('2026-12-28T00:00:00Z');
const laidOut = (d: Design) => withHvac(withElectrical(d));
const home = laidOut(sampleDesign('courtyard-six', NOW)!);
const copy = JSON.stringify(home);

describe('another number of rooms, asked for', () => {
  const run = (d: Design, rooms: { bedrooms?: number; bathrooms?: number }) => optimizeDesign(d, { balanced: 3 }, { rooms });
  const was = homeCounts(designFacts(home));
  it.each([[1, 0], [-1, 0], [0, 1]])('%i bedrooms and %i bathrooms: only new plans that have them, valid, with no more problems', (bedrooms, bathrooms) => {
    const r = run(home, { bedrooms, bathrooms });
    expect(r.plans.length, JSON.stringify(r.leftOut)).toBeGreaterThan(0);
    for (const p of r.plans) {
      const is = homeCounts(designFacts(p.next));
      expect(p.kind).toBe('new');
      expect(is.bedrooms, p.name).toBe(was.bedrooms + bedrooms);
      expect(is.bathrooms, p.name).toBe(was.bathrooms + bathrooms);
      if (bedrooms >= 0) expect(is.beds).toBeGreaterThanOrEqual(was.beds);
      expect(p.problems.critical).toBeLessThanOrEqual(r.base.problems.critical);
      expect(p.changes[0]).toMatch(/^A new plan with 1 (more|fewer) (bedroom|bathroom):/);
      expect(validateDesign(p.next).ok).toBe(true);
    }
    expect(JSON.stringify(home)).toBe(copy);
  }, 120_000);
  it('what was asked for of the project follows, and only that', () => {
    const must = { want: was.bedrooms, must: true };
    const d: Design = { ...home, intent: { ...home.intent, needs: { ...home.intent?.needs, bedrooms: must } } };
    const [p] = run(d, { bedrooms: -1 }).plans;
    expect(p!.next.intent!.needs!.bedrooms!.want).toBe(was.bedrooms - 1);
    expect(intentGaps(designFacts(p!.next)).filter((g) => g.key === 'bedrooms')).toEqual([]);
    expect(d.intent!.needs!.bedrooms).toEqual(must);
  }, 120_000);
});
