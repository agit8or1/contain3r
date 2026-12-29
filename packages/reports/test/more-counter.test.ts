/** Too little worktop: counter goes into the run beside the stove or the sink, or to a free wall near them. */
import { describe, expect, it } from 'vitest';
import { FURNITURE_DEFS, SampleBuilder, validateDesign, type Design, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { furnitureRect, intersectionArea } from '@contain3r/geometry';
import { computeTakeoffV2 } from '@contain3r/engine';
import { corrections } from '../src/checks/correct.js';
import { findings } from '../src/checks/findings.js';
import { improvingSpace } from '../src/checks/space-steps.js';
import { planCost } from '../src/costs.js';

const home = (extra?: (b: SampleBuilder) => void) => {
  const b = new SampleBuilder('Kitchen', ['Ground'], new Date(0));
  b.box('a', 0, '40hc', 0, 0, 'Home');
  b.opening('a', 'S', -4000, 'door');
  b.kitchen('a', 10, 'N', ['fridge', 'stove', 'sink', 'dishwasher']);
  extra?.(b);
  return b.d;
};
const pieces = (d: Design) => Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
const ask = (d: Design) => {
  const o = { takeoff: computeTakeoffV2(d) };
  const x = findings(d, o).find((q) => q.rule === 'livable.worktop');
  return x ? corrections(d, x, o) : null;
};

describe('more counter', () => {
  it('opens the run: what follows moves along the wall, nothing overlaps, and the advice is gone', () => {
    const d = home();
    const { proposals } = ask(d)!;
    const p = proposals.find((q) => /beside the range/.test(q.label))!;
    expect(p.asks).toBe(true);
    expect(p.affects.join(' ')).toMatch(/Along the wall by as much: sink, dishwasher/);
    expect(p.affects.join(' ')).toMatch(/Water, drains/);
    const n = p.next;
    expect(validateDesign(n).ok).toBe(true);
    const all = pieces(n);
    expect(all).toHaveLength(pieces(d).length + 1);
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(intersectionArea(furnitureRect(a), furnitureRect(b)), `${a.type} and ${b.type}`).toBeLessThan(1);
    const at = (t: RegExp) => all.find((e) => t.test(e.type))!.cx;
    expect(at(/^stove/)).toBeLessThan(at(/^counter/));
    expect(at(/^counter/)).toBeLessThan(at(/^sink/));
    expect(ask(n)).toBeNull();
  });
  it('is a kind of Auto-Correct and improve: done, or left out with the reason', () => {
    const run = improvingSpace(home(), ['kitchen']);
    let q = run.next();
    while (!q.done) q = run.next();
    const { steps, left } = q.value;
    expect(steps.length + left.length).toBe(1);
    if (steps.length) {
      expect(steps[0]).toMatchObject({ kind: 'kitchen', label: expect.stringMatching(/of counter/) });
      expect(steps[0]!.cents).toBeGreaterThan(0);
      expect(steps[0]!.to).toBeGreaterThanOrEqual(steps[0]!.from);
    } else expect(left[0]).toMatch(/under Checks/);
  });
  it('leaves locked appliances where they are', () => {
    const d = home();
    for (const e of pieces(d)) (e as { locked?: boolean }).locked = true;
    for (const p of ask(d)!.proposals) for (const e of pieces(d)) expect(p.next.entities[e.id]).toEqual(e);
  });
  it('says why when there is no room', () => {
    const b = new SampleBuilder('Tight', ['Ground'], new Date(0));
    b.box('a', 0, '10std', 0, 0, 'Home');
    b.kitchen('a', 10, 'N', ['fridge', 'stove', 'sink']);
    b.furn('a', 'sofa', 0, 10, [10]);
    const r = ask(b.d)!;
    expect(r.proposals).toEqual([]);
    expect(r.reason).toMatch(/no room for more counter/);
  });
});

describe('the shorter counters', () => {
  it.each([['counterMedium', 4], ['counterSmall', 2]] as const)('%s is counted, built and priced as %i ft of counter', (type: FurnitureType, ft) => {
    const run = (t: FurnitureType) => computeTakeoffV2(home((b) => b.furn('a', t, 0, 6000, 10))).items.filter((x) => x.itemKey === 'cabinet.base').reduce((n, x) => n + x.required, 0);
    expect(run(type) - run('trashBins')).toBeCloseTo(ft, 2);
    expect(FURNITURE_DEFS[type].depthMm).toBe(FURNITURE_DEFS.counter.depthMm);
    const line = (t: FurnitureType) => planCost(home((b) => b.furn('a', t, 0, 6000, 10))).rows.find((l) => l.key === 'plan.cabinets')!.quantity;
    expect(line(type) - line('trashBins')).toBeCloseTo(ft, 2);
  });
});
