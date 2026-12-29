/** One plan for each goal, only plans that differ, the same for the same seed (directive 2026-12-28, section 17). */
import { describe, expect, it } from 'vitest';
import { WIZARD_LAYOUTS, sampleDesign, validateDesign, wizardDesign, type Design, type WizardLayout } from '@contain3r/model/v4';
import { mirrored } from './random-designs.js';
import { GOALS, GOAL_IDS, optimizeDesign } from '../src/index.js';
import { OTHER_LAYOUT, apart, floorPattern, numbersFrom, variants } from '../src/checks/goals.js';
import { designFacts } from '../src/checks/facts.js';
import { finishHome } from '../src/checks/generate.js';

const pattern = (d: Design) => floorPattern(designFacts(d));
const NOW = new Date(0);

describe('what makes two plans different', () => {
  const home = sampleDesign('l-shaped', NOW)!;
  it('not the furniture, and not the way the home is turned', () => {
    const bare: Design = { ...home, entities: Object.fromEntries(Object.entries(home.entities).filter(([, e]) => e.kind !== 'furniture' || e.type !== 'closet')) };
    expect(apart(pattern(home), pattern(bare))).toBeLessThan(OTHER_LAYOUT);
    expect(apart(pattern(home), pattern(home))).toBe(0);
    expect(apart(pattern(home), pattern(mirrored(home)))).toBeLessThan(0.05);
  });
  it('another layout for the same rooms is another plan', () => {
    const of = (layout: WizardLayout) => pattern(wizardDesign({ layout, bedrooms: 3, bathrooms: 2 }, NOW));
    expect(apart(of('side'), of('pinwheel'))).toBeGreaterThan(OTHER_LAYOUT);
    expect(apart(of('l'), of('u'))).toBeGreaterThan(OTHER_LAYOUT);
  });
});
describe('other arrangements by a seed', () => {
  const all = (seed: number, must = false) => variants({ bedrooms: 3, bathrooms: 2, bedroomTypes: ['king', 'twin', 'twin'] }, Object.keys(WIZARD_LAYOUTS) as WizardLayout[], (l) => l, must, seed).map((v) => v.name);
  it('the same seed gives the same order, another one another order of the same', () => {
    expect(all(7)).toEqual(all(7));
    expect(all(8)).not.toEqual(all(7));
    expect([...all(8)].sort()).toEqual([...all(7)].sort());
    const n = numbersFrom(3);
    for (let i = 0; i < 1000; i++) expect(Math.abs(n() - 0.5)).toBeLessThanOrEqual(0.5);
  });
  it('the number of containers stays when it was asked for', () => {
    expect(all(1).some((x) => /containers$/.test(x))).toBe(true);
    expect(all(1, true).some((x) => /containers$/.test(x))).toBe(false);
  });
});
describe('one plan for each goal', () => {
  const home = finishHome(sampleDesign('family-four-bedroom', NOW)!, { electrical: true, hvac: true, space: false }).design;
  const copy = JSON.stringify(home);
  const r = optimizeDesign(home, {}, { each: true, seed: 1 });
  it('every goal has one plan that is better at it, or is said to be served best by the design', () => {
    expect([...r.plans.flatMap((p) => p.goals!), ...r.goalsKept!].sort()).toEqual(GOAL_IDS);
    expect(r.plans.length).toBeGreaterThan(1);
    for (const p of r.plans) {
      expect(validateDesign(p.next).ok, p.name).toBe(true);
      for (const g of p.goals!) expect(p.better.some((x) => x.includes(' instead of ')) && p.measures[GOALS[g].measure] !== r.base.measures[GOALS[g].measure], `${p.name} ${g}`).toBe(true);
    }
  });
  it('no two of them are the same rooms in the same places with the same steel', () => {
    for (const [i, p] of r.plans.entries())
      for (const q of r.plans.slice(i + 1)) {
        const [a, b] = [p.measures.structure!, q.measures.structure!];
        expect(apart(pattern(p.next), pattern(q.next)) >= OTHER_LAYOUT * 0.8 || Math.abs(a - b) / Math.max(a, b) >= 0.25, `${p.name} and ${q.name}`).toBe(true);
      }
  });
  it('gives up no room and adds no problem, leaves the design alone, and gives the same again', () => {
    for (const p of r.plans) {
      for (const k of ['bedrooms', 'bathrooms', 'floors'] as const) expect(p.traits.counts[k]).toBeGreaterThanOrEqual(r.base.traits.counts[k]);
      expect(p.problems.critical + p.problems.warning).toBeLessThanOrEqual(r.base.problems.critical + r.base.problems.warning);
    }
    expect(JSON.stringify(home)).toBe(copy);
    const again = optimizeDesign(home, {}, { each: true, seed: 1 });
    expect(again.plans.map((p) => [p.name, p.goals, p.measures])).toEqual(r.plans.map((p) => [p.name, p.goals, p.measures]));
  }, 300_000);
});
