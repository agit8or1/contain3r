/** Up to five really different plans, each named for what it is best at (directive of 2026-12-31, section 3). */
import { describe, expect, it } from 'vitest';
import { sampleDesign } from '@contain3r/model/v4';
import { FIVE_GOALS, GOALS, MEASURES, optimizeDesign } from '../src/index.js';
import { finishHome } from '../src/checks/generate.js';

const NOW = new Date(0);

describe('a set of five', () => {
  const home = finishHome(sampleDesign('two-bedroom', NOW)!, { electrical: true, hvac: true, space: false }).design;
  const r = optimizeDesign(home, {}, { each: true, goals: FIVE_GOALS, seed: 1 });
  it('every goal is named once as the best, and a next best plan stands in only where one plan is the best at several', () => {
    expect(r.plans.length).toBeLessThanOrEqual(5);
    expect([...r.plans.flatMap((p) => p.goals!), ...r.goalsKept!].sort()).toEqual([...FIVE_GOALS].sort());
    for (const p of r.plans) {
      expect(p.goals!.length + (p.nextBest ? 1 : 0), p.name).toBeGreaterThan(0);
      if (p.nextBest) expect(r.plans.find((q) => q.goals!.includes(p.nextBest!))!.goals!.length, p.name).toBeGreaterThan(1);
    }
  });
  it('the plan named for a goal is the best of those shown at it, and better than the design', () => {
    for (const p of r.plans)
      for (const g of p.goals!.filter((x) => x !== 'J')) {
        const id = GOALS[g].measure;
        const v = (x: typeof p) => (MEASURES[id].less ? 1 : -1) * x.measures[id]!;
        for (const q of r.plans) expect(v(p), `${g}: ${p.name} against ${q.name}`).toBeLessThanOrEqual(v(q) + Math.abs(v(q)) * 0.03);
        expect(v(p)).toBeLessThan((MEASURES[id].less ? 1 : -1) * r.base.measures[id]!);
      }
  });
  it('a goal is only said to be served best by the design when no plan shown is better at it', () => {
    for (const g of r.goalsKept!) for (const p of r.plans) {
      const [was, is] = [r.base.measures[GOALS[g].measure]!, p.measures[GOALS[g].measure]!];
      const better = MEASURES[GOALS[g].measure].less ? (was - is) / was : (is - was) / is;
      if (g !== 'J') expect(better, `${g} ${p.name}`).toBeLessThan(0.02);
    }
  });
  it('says why there are fewer than asked for, and sets every figure side by side', () => {
    if (r.plans.length < 5) expect(r.fewer).toMatch(new RegExp(`^${r.plans.length} of 5 plans\\. .+: .+`));
    else expect(r.fewer).toBeNull();
    const size = r.figures!.find((x) => x.heading === 'Size')!.table!;
    expect(size.columns).toHaveLength(r.plans.length + 2);
  });
  it('another choice of goals is kept to, and one that does not exist is left out', () => {
    const own = optimizeDesign(sampleDesign('two-bedroom', NOW)!, {}, { each: true, goals: ['L', 'N', 'X' as never], seed: 1 });
    expect([...own.plans.flatMap((p) => p.goals!), ...own.goalsKept!].sort()).toEqual(['L', 'N']);
  });
  it('a home with short containers is offered plans in long ones too, and none that is much larger', () => {
    const d = sampleDesign('l-shaped', NOW)!;
    const own = optimizeDesign(d, {}, { each: true, goals: FIVE_GOALS, seed: 1 });
    const feet = (x: typeof d) => Object.values(x.entities).reduce((n, e) => n + (e.kind === 'container' ? Number(/^\d+/.exec(e.spec)![0]) : 0), 0);
    expect(own.plans.filter((p) => p.kind === 'new').length).toBeGreaterThan(0);
    for (const p of own.plans) expect(feet(p.next), p.name).toBeLessThanOrEqual(feet(d) * 1.5);
    for (const x of own.leftOut.filter((y) => y.why.includes('much larger'))) expect(x.why).toMatch(/\d+ ft of containers instead of 120 ft/);
  }, 120_000);
});
