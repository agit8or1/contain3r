/** Where money can be saved, and the budget (cost directive, sections 17 and 18). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Costing, type Design } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { EditorStore, takeSavings } from '@contain3r/editor-core';
import { planCost, unpricedWork } from '../src/costs.js';
import { scopeLines } from '../src/costing/scopes.js';
import { budgetChoices, budgetState, valueIdeas, valueTogether } from '../src/checks/value.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { findings } from '../src/checks/findings.js';
import { newProblems } from '../src/checks/correct.js';

const run = <T>(g: Generator<string, T>): T => { for (;;) { const s = g.next(); if (s.done) return s.value; } };
const d = withHvac(withElectrical(sampleDesign('pinwheel-eight-c', new Date(0))!));
const before = JSON.stringify(d);
const ideas = run(valueIdeas(d));

describe('saving money', () => {
  it('every saving is the estimate of the changed home less that of this one, the largest first, and the design is untouched', () => {
    expect(ideas.map((x) => x.id)).toEqual(expect.arrayContaining(['used', 'roof', 'level', 'own']));
    for (const x of ideas) {
      const p = run(valueTogether(d, [x.id]));
      expect(p.thenCents, x.id).toBe(x.thenCents);
      expect(planCost(p.next).totalCents, x.id).toBe(x.thenCents);
      expect(x.savedCents, x.id).toBe(x.nowCents - x.thenCents);
      expect([x.gives, x.energy, x.upkeep, x.engineer, x.approval].every((t) => t.length > 3), x.id).toBe(true);
    }
    expect(ideas.map((x) => x.savedCents)).toEqual(ideas.map((x) => x.savedCents).toSorted((a, b) => b - a));
    expect(JSON.stringify(d)).toBe(before);
  });
  it('none takes a room, a bed or a bathroom, brings a problem, or saves by leaving priced work out unsaid', () => {
    const was = scopeLines(planCost(d));
    const open = new Set(unpricedWork(planCost(d)).map((x) => x.label));
    for (const x of ideas) {
      const { next } = run(valueTogether(d, [x.id]));
      expect(homeCounts(designFacts(next)), x.id).toEqual(homeCounts(designFacts(d)));
      expect(newProblems(findings(d), findings(next)), x.id).toEqual([]);
      const c = planCost(next);
      expect(unpricedWork(c).map((g) => g.label).filter((g) => !open.has(g)), x.id).toEqual(x.opens);
      const gone = scopeLines(c).filter((l) => l.cents === null && was.find((w) => w.id === l.id)!.cents !== null).map((l) => l.id);
      expect(gone, x.id).toEqual(x.id === 'roof' ? ['roofing'] : []);
    }
  });
  it('without its covering a roof insulated on the steel is insulated inside, and both are in the saving', () => {
    const { next, changes } = run(valueTogether(d, ['roof']));
    expect(changes.join(' ')).toMatch(/moves from above the steel to inside/);
    const layers = next.insulation!.systems[next.insulation!.surfaces.roof!]!.layers.map((l) => l.kind);
    expect(layers.indexOf('spray-foam-closed')).toBeGreaterThan(layers.indexOf('container-steel'));
    const foam = (x: Design) => planCost(x).rows.filter((r) => r.key === 'plan.finFoam').reduce((t, r) => t + r.cents, 0);
    expect(foam(next)).toBeGreaterThan(foam(d));
    expect(planCost(next).rows.some((r) => /^plan\.(roof|gutter)/.test(r.key))).toBe(false);
  });
  it('several together are priced together, and not by adding them up', () => {
    const p = run(valueTogether(d, ideas.map((x) => x.id)));
    expect(p.done.length).toBeGreaterThan(3);
    expect(p.thenCents).toBe(planCost(p.next).totalCents);
    // a simpler finish saves less on work the owner does: the sum of each alone is too much
    expect(p.aloneCents).not.toBe(p.nowCents - p.thenCents);
    expect(run(valueTogether(d, ['siding', 'own']))).toMatchObject({ done: expect.arrayContaining(['own']) as string[] });
  });
  it('can be taken over in one step and taken back', () => {
    const s = new EditorStore(structuredClone(d));
    const { next, thenCents } = run(valueTogether(s.doc, ['used', 'roof', 'own']));
    expect(s.execute(takeSavings(next)).ok).toBe(true);
    expect(planCost(s.doc).totalCents).toBe(thenCents);
    s.undo();
    expect(JSON.stringify(s.doc)).toBe(before);
  });
});
describe('the budget', () => {
  const total = planCost(d).totalCents;
  const at = (totalCents: number, costing: Costing = {}): Design => ({ ...d, budget: { totalCents }, costing });
  it('under it is not within it while work has no price', () => {
    const s = budgetState(at(total + 10_000_000))!;
    expect(s.state).toBe('open');
    expect(s.text).toMatch(/leaves \$100,000, but \d+ parts have no price yet: whether the budget is enough is not known/);
  });
  it('short by how much, with what is held back, and with land only when it is an all-in budget', () => {
    expect(budgetState(at(total - 5_000_000))).toMatchObject({ state: 'short', leftCents: -5_000_000 });
    expect(budgetState(at(total, { budget: { reservePct: 10 } }))!.leftCents).toBe(-Math.round(total / 10));
    const land = { scopes: { land: { say: 'sum' as const, cents: 4_000_000 } } };
    expect(budgetState(at(total, land))!.leftCents).toBe(0);
    expect(budgetState(at(total, { ...land, budget: { scope: 'all-in' } }))!.leftCents).toBe(-4_000_000);
    expect(budgetState(at(total, { budget: { cashCents: 1_000_000 } }))!.text).toMatch(/what a loan costs is not entered/);
    expect(budgetState(d)).toBeNull();
  });
  it('a reserve entered as a percentage is not held back a second time', () => {
    const r = { id: 'r', category: 'contingency' as const, unit: 'percent' as const, percentBp: 1000, percentOf: 'costs' as const, priceClass: 'allowance' as const, diy: false, include: true };
    expect(budgetState({ ...at(total, { budget: { reservePct: 10 } }), rates: { r } })).toMatchObject({ reserveCents: 0, costCents: total + Math.round(total / 10) });
  });
  it('says what could be different without taking it', () => {
    expect(budgetChoices(d).join(' ')).toMatch(/8 containers.*3 bedrooms: one less is your decision, and never made for you/);
  });
});
