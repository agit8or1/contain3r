/** Plans side by side, in figures (directive of 2026-12-31, the required comparison report). */
import { describe, expect, it } from 'vitest';
import { designSnapshot, servedFloor, withElectrical, withHvac } from '@contain3r/engine';
import { emptyDesign, sampleDesign, type Design } from '@contain3r/model/v4';
import { comparisonFigures, comparisonReport, comparisonSections, rankPlans } from '../src/comparison.js';
import { planCost } from '../src/costs.js';
import { steelImpact } from '../src/checks/steel.js';

const home = (id: string): Design => withHvac(withElectrical(sampleDesign(id)!));
const [a, b] = [home('pinwheel-eight-a'), home('pinwheel-eight-b')];
const of = (d: Design) => new Map(comparisonFigures({ name: 'x', design: d }).map((x) => [x.id, x]));

describe('the comparison report', () => {
  const fa = of(a);
  const fb = of(b);
  it('has the figures of the other pages, not figures of its own', () => {
    expect(fb.get('finished')!.value).toBe(designSnapshot(b).total.finishedMm2);
    expect(fb.get('served')!.value).toBe(servedFloor(b).total.direct);
    expect(fb.get('removed')!.value).toBe(steelImpact(b).removedMm2);
    expect(fb.get('total')!.value).toBe(planCost(b).totalCents);
    expect(fb.get('containers')!.value).toBe(8);
  });
  it('names what nobody knows, with the reason and without a figure', () => {
    for (const id of ['duration', 'upkeep', 'complete', 'operating', 'labor']) expect(fb.get(id), id).toMatchObject({ value: null, text: expect.stringMatching(/^not known/) });
    const none = of(emptyDesign());
    for (const x of none.values()) {
      expect(x.text, x.id).not.toMatch(/NaN|Infinity|undefined/);
      expect(x.text.length, x.id).toBeGreaterThan(0);
    }
    expect(none.get('served')!.value).toBeNull();
  });
  it('sets each plan against the first, and writes no difference that the figures do not show', () => {
    const rows = comparisonSections([{ name: 'A', design: a }, { name: 'B', design: b, compromises: [] }]).flatMap((s) => s.table!.rows);
    const row = (w: RegExp) => rows.find((r) => w.test(String(r[0])))!;
    expect(row(/^Containers$/)[2]).toBe('8');
    expect(fb.get('removed')!.value!).toBeLessThan(fa.get('removed')!.value!);
    expect(row(/^Container walls cut away/)[2]).toMatch(/ \(−[\d,.]+ sq ft\)$/);
    expect(row(/^Container walls cut away/)[1]).not.toMatch(/\(/);
    expect(row(/^What was given up/).slice(1)).toEqual(['not recorded for this plan', 'nothing that was asked for']);
    // the same plan twice differs in nothing
    for (const r of comparisonSections([{ name: 'A', design: a }, { name: 'A', design: a }]).flatMap((s) => s.table!.rows)) expect(r[2], String(r[0])).toBe(r[1]);
  });
  it('is one document with every plan named', () => {
    const doc = comparisonReport({ project: { name: 'Home', revision: 3, appVersion: '1.0.0' }, at: new Date('2027-01-01T00:00:00Z'), plans: [{ name: 'A', design: a }, { name: 'B', design: b }] });
    expect(doc.sections.length).toBe(7);
    for (const s of doc.sections.slice(0, 6)) expect(s.table!.columns.map((c) => c.label)).toEqual(['What', 'A', 'B']);
    expect(doc.footer).toMatch(/no quotes/);
    expect(comparisonSections([])).toEqual([]);
  });
  it('ranks by measured figures only, and plans that are the same share a place', () => {
    const same = rankPlans([{ name: 'A', design: a }, { name: 'Again', design: a }]);
    expect(same.map((r) => r.place)).toEqual([1, 1]);
    expect(same.flatMap((r) => [...r.ahead, ...r.behind])).toEqual([]);
    const two = rankPlans([{ name: 'A', design: a }, { name: 'B', design: b }]);
    const B = two.find((r) => r.name === 'B')!;
    expect(B.goals.find((g) => g.goal === 'Steel')!.mean).toBe(1);
    expect(B.ahead.some((x) => x.startsWith('container walls cut away'))).toBe(true);
    // a third of a percent in the estimate is no difference
    expect([...B.ahead, ...B.behind].some((x) => x.startsWith('all that has a price'))).toBe(false);
    // a figure nobody knows ranks nobody
    const none = rankPlans([{ name: 'A', design: a }, { name: 'Empty', design: emptyDesign() }]);
    for (const r of none) expect(Number.isFinite(r.mean)).toBe(true);
  });
});
