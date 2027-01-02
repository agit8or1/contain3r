/** The cost over the years, by hand (cost directive, section 53). */
import { describe, expect, it } from 'vitest';
import { costingSchema, sampleDesign, type Design } from '@contain3r/model/v4';
import { computeTakeoffV2 } from '@contain3r/engine';
import { LIVES, buildPlans, lifecycle, planCost } from '../src/index.js';

const home = (life?: NonNullable<Design['costing']>['life']): Design => ({ ...structuredClone(sampleDesign('two-bedroom', new Date(0))!), ...(life ? { costing: { life } } : {}) });
describe('the cost over the years', () => {
  it('with no rates it is the home, the years of upkeep and each part as often as it wears out', () => {
    const d = home();
    const x = lifecycle(d);
    const each = x.yearly.reduce((t, y) => t + y.cents, 0);
    for (const t of x.totals) {
      const parts = x.items.reduce((s, i) => s + i.cents * Math.floor(t.years / i.years + 1e-9), 0);
      expect(t.cents, String(t.years)).toBe(Math.round(planCost(d).totalCents + each * t.years + parts));
      expect(t.presentCents).toBeNull();
    }
    expect(x.open.join()).toContain('electricity');
    expect(x.items.length).toBeGreaterThan(4);
  });
  it('a rise and a discount of the same size leave the value of today', () => {
    const flat = lifecycle(home()).totals;
    const both = lifecycle(home({ inflationPct: 3, discountPct: 3 })).totals;
    both.forEach((t, i) => {
      expect(Math.abs(t.presentCents! - flat[i]!.cents)).toBeLessThan(5);
      expect(t.cents).toBeGreaterThan(flat[i]!.cents);
    });
  });
  it('years and yearly amounts of the owner take the place of the published ones', () => {
    const x = lifecycle(home({ lives: { 'plan.fridge': 20 }, yearly: { pests: 0, water: 60_000 } }));
    expect(x.items.find((i) => i.key === 'plan.fridge')).toMatchObject({ years: 20, own: true, times: 1 });
    expect(x.yearly.find((y) => y.id === 'pests')!.cents).toBe(0);
    expect(x.yearly.find((y) => y.id === 'water')!.cents).toBe(60_000);
    expect(costingSchema.safeParse({ life: { lives: { 'plan.fridge': 0 } } }).success).toBe(false);
  });
  it('lives are in order, and the total of the home does not change', () => {
    for (const [k, l] of Object.entries(LIVES)) expect(l.low, k).toBeLessThanOrEqual(l.high);
    expect(planCost(home({ inflationPct: 3 })).totalCents).toBe(planCost(home()).totalCents);
  });
  it('is in the cost pages', () => {
    const doc = home();
    const s = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['costs'] }).doc.sections.find((q) => q.heading === 'What the home costs over the years')!;
    expect(s.paragraphs!.join(' ')).toContain('InterNACHI');
  });
});
