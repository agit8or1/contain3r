/** The project at a glance shows the figures of their own sources (cost directive, section 62). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design } from '@contain3r/model/v4';
import { dashboard, findings, planCost, unpricedWork } from '../src/index.js';

const home = (id = 'pinwheel-eight-c'): Design => structuredClone(sampleDesign(id, new Date(0))!);
const item = (d: Design, id: string) => dashboard(d).groups.flatMap((g) => g.items).find((i) => i.id === id)!;
describe('the project at a glance', () => {
  it('works for every sample, with a label and a value everywhere', () => {
    for (const s of SAMPLE_DESIGNS) {
      const x = dashboard(home(s.id));
      const all = x.groups.flatMap((g) => g.items);
      expect(new Set(all.map((i) => i.id)).size, s.id).toBe(all.length);
      for (const i of all) {
        expect(`${i.value}${i.note}`, `${s.id} ${i.id}`).not.toMatch(/undefined|NaN|null|Infinity/);
        expect(i.value.length).toBeGreaterThan(0);
        if (i.share !== undefined) expect(i.share).toBeGreaterThanOrEqual(0);
      }
      expect(x.first.length).toBeLessThanOrEqual(5);
    }
  });
  it('says the same as the estimate and the checks', () => {
    const d = home();
    const c = planCost(d);
    expect(item(d, 'priced').value).toBe(`$${(Math.round(c.totalCents / 1000) * 10).toLocaleString('en-US')}`);
    expect(item(d, 'unpriced').value).toBe(String(unpricedWork(c).length));
    const f = findings(d);
    expect(item(d, 'faults').value).toBe(`${f.filter((x) => x.severity === 'critical').length} and ${f.filter((x) => x.severity === 'warning').length}`);
  });
  it('what is not known is not zero, and a budget is not kept while work has no price', () => {
    const d = home();
    for (const id of ['budget', 'left', 'bill', 'projected']) expect(item(d, id), id).toMatchObject({ value: 'not known', tone: 'unknown' });
    expect(item({ ...d, budget: { totalCents: 1_000_00 } } as Design, 'left').tone).toBe('bad');
    expect(item({ ...d, budget: { totalCents: 900_000_00 } } as Design, 'left').tone).toBe('watch');
  });
  it('counts bathrooms only among bathrooms', () => {
    for (const s of SAMPLE_DESIGNS) expect(item(home(s.id), 'rooms').value, s.id).not.toContain('without fixtures');
  });
  it('faults come before open entries', () => {
    const d = home();
    const f = new Map(findings(d).map((x) => [x.id, x.severity]));
    const order = ['critical', 'warning', 'missing', 'professional'];
    const got = dashboard(d).first.map((x) => order.indexOf(f.get(x.id)!));
    expect(got).toEqual([...got].sort((a, b) => a - b));
  });
});
