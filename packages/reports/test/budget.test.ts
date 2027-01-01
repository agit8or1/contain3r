/** A budget as a limit in Optimize Design, and cheaper parts for the plan as drawn (directive sections 30.3, 30.4, 30.10). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { budgetText, optimizeDesign, planCost } from '../src/index.js';
import { newProblems } from '../src/checks/correct.js';
import { findings } from '../src/checks/findings.js';
import { saving } from '../src/checks/savings.js';

const NOW = new Date('2026-12-28T00:00:00Z');
const laidOut = (id: string) => withHvac(withElectrical(sampleDesign(id, NOW)!));
const cheaper = (d: Design) => {
  const g = saving(d);
  for (;;) {
    const s = g.next();
    if (s.done) return s.value;
  }
};
const openings = (d: Design) => Object.values(d.entities).filter((e): e is OpeningEntity => e.kind === 'opening');

describe('cheaper parts', () => {
  const d = laidOut('office-guest');
  const was = JSON.stringify(d);
  const s = cheaper(d)!;
  it('saves what it says by the estimate, with a hinged door and a narrower window', () => {
    expect(s.savedCents).toBe(planCost(d).totalCents - planCost(s.next).totalCents);
    expect(s.savedCents).toBeGreaterThan(0);
    expect(s.changes).toHaveLength(2);
    expect(s.changes[0]).toMatch(/hinged door, about \$930 less/);
    expect(s.changes[1]).toMatch(/4'-0" wide.*about \$1,590 less/);
    expect(validateDesign(JSON.parse(JSON.stringify(s.next)))).toMatchObject({ ok: true, issues: [] });
    expect(JSON.stringify(d)).toBe(was);
  });
  it('brings no new problem and changes nothing but openings', () => {
    expect(newProblems(findings(d), findings(s.next))).toEqual([]);
    for (const e of Object.values(d.entities)) if (e.kind !== 'opening') expect(s.next.entities[e.id]).toBe(e);
  });
  it('leaves what is locked, and what a product was chosen for', () => {
    const locked: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).map(([id, e]) => [id, e.kind === 'opening' ? { ...e, locked: true } : e])) };
    expect(cheaper(locked)).toBeNull();
    const changed = openings(d).filter((o) => s.next.entities[o.id] !== o);
    const selections = Object.fromEntries(changed.map((o) => [`s-${o.id}`, { id: `s-${o.id}`, entityId: o.id, slot: 'main' as const, product: {} as never, selectedAt: '' }]));
    const got = cheaper({ ...d, selections });
    for (const o of changed) expect(got?.next.entities[o.id] ?? o).toBe(o);
  });
  it('is nothing where nothing can be had cheaper', () => {
    expect(cheaper(laidOut('one-bedroom'))).toBeNull();
  });
});

describe('a budget as a limit', () => {
  const d = laidOut('courtyard-six');
  const cost = planCost(d).totalCents;
  const at = (totalCents: number, on = true) => optimizeDesign({ ...d, budget: { totalCents } }, { structure: 3, cost: 1 }, { withinBudget: on });
  it('offers no plan over it when the design is under it', () => {
    const r = at(cost + 100);
    expect(r.budgetCents).toBe(cost + 100);
    for (const p of r.plans) expect(p.measures.cost!, p.name).toBeLessThanOrEqual(cost + 100);
  });
  it('a design over it gets cheaper plans, those within it first, and no more problems for it', () => {
    const budget = Math.round(cost * 0.85);
    const r = at(budget);
    expect(r.plans.length).toBeGreaterThan(0);
    const over = r.plans.map((p) => p.measures.cost! > budget);
    expect(over).toEqual([...over].sort((a, b) => Number(a) - Number(b)));
    for (const p of r.plans) {
      expect(p.measures.cost!, p.name).toBeLessThan(cost);
      expect(p.problems.critical).toBeLessThanOrEqual(r.base.problems.critical);
      expect(p.traits.counts.bedrooms).toBeGreaterThanOrEqual(r.base.traits.counts.bedrooms);
    }
  });
  it('one that nothing meets is not hidden: what is offered is still over it, and says by how much', () => {
    const r = at(100_00);
    for (const p of r.plans) expect(budgetText(p.measures.cost, r.budgetCents!)).toMatch(/^\$[\d,]+ over$/);
  });
  it('counts only when it is asked for', () => {
    expect(at(100_00, false).budgetCents).toBeNull();
    expect(at(100_00, false).plans.map((p) => p.name)).toEqual(optimizeDesign(d, { structure: 3, cost: 1 }).plans.map((p) => p.name));
  });
  it('says over, under and not known', () => {
    expect(budgetText(120_000_00, 100_000_00)).toBe('$20,000 over');
    expect(budgetText(90_000_00, 100_000_00)).toBe('$10,000 under, before the work without a price');
    expect(budgetText(null, 1)).toBe('not known');
  });
}, 300_000);
