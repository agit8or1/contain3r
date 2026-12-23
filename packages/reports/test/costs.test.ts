import { describe, expect, it } from 'vitest';
import { MARKET_AVERAGES, defaultAllowances, emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2, projectEstimate, withElectrical, withHvac } from '@contain3r/engine';
import { costSections, planCost } from '../src/costs.js';
import { buildPlans } from '../src/index.js';

const home = (): Design => withHvac(withElectrical(sampleDesign('demonstration-home')!));
const two = (): Design => {
  const d = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.a = { id: 'a', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  d.entities.b = { id: 'b', levelId, kind: 'container', spec: '40std', cx: 0, cy: 6000, rot: 0 };
  return d;
};

describe('estimated cost in the build plans', () => {
  it('by hand: two containers and their finish, with the published range', () => {
    const c = planCost(two());
    const box = c.rows.find((r) => r.key === 'container.40std')!;
    const m = MARKET_AVERAGES['container.40std']!;
    expect(box).toMatchObject({ quantity: 2, cents: 2 * m.mid * 100, lowCents: 2 * m.low * 100, highCents: 2 * m.high * 100, own: false });
    // 12,192 × 2,438 mm each, at $40 a square foot
    const finish = c.rows.find((r) => r.key === 'finish.interior')!;
    expect(finish.cents).toBe(Math.round(((2 * 12192 * 2438) / 92903.04) * 40 * 100));
    expect(c.totalCents).toBe(box.cents + finish.cents);
  });
  it('adds up: lines, parts and range', () => {
    const c = planCost(home());
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    expect(sum(c.rows.map((r) => r.cents))).toBe(c.totalCents);
    expect(sum(c.groups.map((g) => g.cents))).toBe(c.totalCents);
    expect(sum(c.groups.map((g) => g.lowCents))).toBe(c.lowCents);
    for (const r of c.rows) expect(r.lowCents <= r.cents && r.cents <= r.highCents, r.key).toBe(true);
  });
  it('a rate the owner entered has no made-up range and is marked as theirs', () => {
    const d = two();
    const t = defaultAllowances();
    d.allowances = { ...t, 'container.40std': { ...t['container.40std']!, rateCents: 700000, source: 'user', updatedAt: '2026-12-01T00:00:00Z' } };
    const r = planCost(d).rows.find((x) => x.key === 'container.40std')!;
    expect(r).toMatchObject({ own: true, cents: 1400000, lowCents: 1400000, highCents: 1400000 });
    expect(r.source).toMatch(/user-entered/);
  });
  it('lists what is not in the total, and says that it is not the whole home', () => {
    const c = planCost(home());
    const labels = c.excluded.map((x) => x.label).join('; ');
    for (const w of ['Electrical', 'Plumbing', 'Heating', 'steel', 'Foundation', 'crane', 'permits']) expect(labels).toContain(w);
    const text = JSON.stringify(costSections(c, null, 'Estimated cost'));
    expect(text).toMatch(/not the cost of the finished home/);
    expect(text).toMatch(/NOT an estimate, a quote or a supplier price/);
    expect(text).not.toMatch(/undefined|NaN/);
  });
  it('an empty design has no total, not $0', () => {
    expect(JSON.stringify(costSections(planCost(emptyDesign()), null, 'x'))).toMatch(/no total/);
  });
  it('is in the plans and on the cover; entered prices are apart and not added', () => {
    const d = home();
    const takeoff = computeTakeoffV2(d);
    const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date('2026-12-23'), doc: d, takeoff, rooms: [], parts: ['costs'] });
    expect(r.doc.meta.find((m) => m[0] === 'Estimated cost')![1]).toMatch(/^\$[\d,]+ for the parts listed, typically \$[\d,]+ to \$[\d,]+; not the whole home$/);
    expect(r.doc.sections.map((s) => s.heading)).toEqual(['Estimated cost with breakdown', 'Not in the total', 'Cost by item', 'What each rate includes, and its sources']);
    for (const s of r.doc.sections) for (const row of [...s.table!.rows, ...(s.table!.total ? [s.table!.total] : [])]) expect(row.length, s.heading).toBe(s.table!.columns.length);
    const e = projectEstimate({ doc: d, takeoff, prices: null, now: new Date('2026-12-23') });
    const entered = { ...e, totals: { ...e.totals, contractCents: 500000, totalCents: 500000 } };
    const s = costSections(planCost(d), entered, 'x');
    expect(s.at(-1)!.heading).toBe('From the prices entered in this project');
    expect(s.at(-1)!.paragraphs!.join(' ')).toMatch(/Do not add it/);
    expect(s[0]!.table!.total![2]).toBe(planCost(d).totalCents);
  });
});
