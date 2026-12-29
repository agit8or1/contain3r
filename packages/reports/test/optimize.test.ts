import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, wizardDesign, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { MAX_PLANS, MEASURES, MEASURE_IDS, intentGaps, measureText, optimizeDesign, optimizing } from '../src/index.js';
import { bedroomsFor } from '../src/checks/optimize.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';

const NOW = new Date('2026-12-28T00:00:00Z');
const laidOut = (d: Design) => withHvac(withElectrical(d));
const home = laidOut(sampleDesign('courtyard-six', NOW)!);
const copy = JSON.stringify(home);

describe('Optimize Design', () => {
  const r = optimizeDesign(home, { cost: 5 });
  it('makes up to three plans, each a whole valid home that costs less when that is what matters', () => {
    expect(r.plans.length).toBeGreaterThan(0);
    expect(r.plans.length).toBeLessThanOrEqual(MAX_PLANS);
    for (const p of r.plans) {
      expect(validateDesign(p.next).ok, p.name).toBe(true);
      expect(p.measures.cost!, p.name).toBeLessThan(r.base.measures.cost!);
      expect(p.better.some((x) => x.startsWith('Estimated cost')), p.name).toBe(true);
    }
    // new plans of four containers save more, and the owner's own plan with changes is still among them
    expect(r.plans.some((p) => p.kind === 'own')).toBe(true);
    expect(new Set(r.plans.map((p) => p.name)).size).toBe(r.plans.length);
  });
  it('gives up no bedroom, bathroom or floor, and adds no critical problem', () => {
    const was = homeCounts(designFacts(home));
    for (const p of r.plans) {
      const is = homeCounts(designFacts(p.next));
      for (const k of ['bedrooms', 'bathrooms', 'floors'] as const) expect(is[k], `${p.name} ${k}`).toBeGreaterThanOrEqual(was[k]);
      expect(p.problems.critical).toBeLessThanOrEqual(r.base.problems.critical);
      expect(p.problems.critical + p.problems.warning).toBeLessThanOrEqual(r.base.problems.critical + r.base.problems.warning);
    }
  });
  it('never touches the design, and says what gets worse and what was left out', () => {
    expect(JSON.stringify(home)).toBe(copy);
    expect(r.leftOut.every((x) => x.name && x.why)).toBe(true);
    // every measure that is clearly worse is named
    for (const p of r.plans) {
      const [was, is] = [r.base.measures.space!, p.measures.space!];
      expect(p.worse.some((x) => x.startsWith('Usable floor')), p.name).toBe((was - is) / Math.max(was, is) >= 0.02);
    }
  });
  it('other priorities choose other plans, and the same ones the same plans', () => {
    const names = (x: typeof r) => x.plans.map((p) => p.name);
    const steel = optimizeDesign(home, { structure: 5 });
    expect(steel.plans[0]!.measures.structure!).toBeLessThan(steel.base.measures.structure!);
    expect(names(steel)).not.toEqual(names(r));
    expect(names(optimizeDesign(home, { structure: 5 }))).toEqual(names(steel));
  });
  it('keeps what has to be: the courtyard asked for, and the number of containers', () => {
    const d = laidOut(wizardDesign({ bedrooms: 2, bathrooms: 1, layout: 'square', containers: 6 }, NOW));
    const x = optimizeDesign(d, { cost: 3, plumbing: 3 });
    for (const p of x.plans) {
      expect(intentGaps(designFacts({ ...p.next, intent: d.intent! })).filter((g) => g.must), p.name).toEqual([]);
      expect(p.traits.counts.containers).toBe(6);
    }
    expect(x.leftOut.some((q) => /Courtyard|containers/.test(q.why))).toBe(true);
  });
  it('keeps the construction and rates of the design, and leaves what belongs to its old parts', () => {
    const box = Object.values(home.entities).find((e) => e.kind === 'container')!;
    const d: Design = { ...home, insulation: { systems: {}, surfaces: {}, climate: 'hot-humid', unconditioned: [box.id] }, access: { level: 'walker' } };
    const p = optimizeDesign(d, { cost: 5 }).plans.find((q) => q.kind === 'new')!;
    expect(p.next.insulation).toEqual({ systems: {}, surfaces: {}, climate: 'hot-humid' });
    expect(p.next.access).toEqual({ level: 'walker' });
    expect(p.next.allowances).toEqual(d.allowances);
  });
  it('minimal changes alone finds nothing better than changing nothing', () => {
    expect(optimizeDesign(home, { changes: 5 }).plans).toEqual([]);
  });
  it('says why there is no new plan of a workshop, and never offers a home of another size', () => {
    const shop = optimizeDesign(sampleDesign('workshop-cabin', NOW)!, { cost: 3 });
    const small = optimizeDesign(laidOut(sampleDesign('one-bedroom', NOW)!), { space: 5 });
    for (const p of small.plans) expect(p.traits.counts.containers).toBeLessThanOrEqual(2);
    expect(small.leftOut.some((x) => x.why.includes('much larger'))).toBe(true);
    expect(shop.noNew ?? '').toBe(homeCounts(designFacts(sampleDesign('workshop-cabin', NOW)!)).bedrooms ? '' : 'New plans are made for homes with a bedroom and a bathroom.');
  });
  it('least hallway, shortest cable, fewest whole walls, one large room, least work: each leads to a plan that has more of it', () => {
    for (const id of ['hall', 'electrical', 'whole', 'together', 'simple'] as const) {
      const x = optimizeDesign(home, { [id]: 5 });
      expect(x.base.measures[id], id).not.toBeNull();
      if (!x.plans.length) {
        // nothing better was found, and that is what is said of each plan that was tried
        expect(x.leftOut.length, id).toBeGreaterThan(0);
        continue;
      }
      const [was, is] = [x.base.measures[id]!, x.plans[0]!.measures[id]!];
      expect(MEASURES[id].less ? is < was : is > was, `${id}: ${is} instead of ${was}`).toBe(true);
    }
  });
  it('what cannot be measured is said, never shown as zero', () => {
    for (const id of MEASURE_IDS) expect(measureText(id, null, 'imperial')).toMatch(/not known|no clear way/);
  });
  it('reports each step and can be left at any of them', () => {
    const g = optimizing(home, {});
    expect(g.next().value).toBe('your design');
    expect(typeof g.next().value).toBe('string');
    g.return(undefined as never);
    expect(JSON.stringify(home)).toBe(copy);
  });
}, 300_000);
it('every bed that is drawn keeps its place: the reference home has two in its open room', () => {
  const d = JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
  expect(bedroomsFor(designFacts(d))).toEqual(['king', 'queen', 'queen', 'twin']);
  const beds = homeCounts(designFacts(d)).beds;
  const r = optimizeDesign(d, { cost: 5, structure: 3 });
  expect(r.plans.length).toBeGreaterThan(0);
  for (const p of r.plans) expect(homeCounts(designFacts(p.next)).beds, p.name).toBeGreaterThanOrEqual(beds);
}, 240_000);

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
