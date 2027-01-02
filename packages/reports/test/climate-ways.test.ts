/** Ways to heat and cool side by side, and a central system with a price (cost directive, section 44). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type FurnitureEntity } from '@contain3r/model/v4';
import { computeTakeoffV2, withElectrical, withHvac } from '@contain3r/engine';
import { PLAN_AVERAGES } from '../src/cost-averages.js';
import { buildPlans, climateWays, planCost } from '../src/index.js';

const pinwheel = () => withHvac(withElectrical(structuredClone(sampleDesign('pinwheel-eight-c', new Date(0))!)));
describe('ways to heat and cool', () => {
  it('the way drawn costs what the estimate has for it', () => {
    const d = pinwheel();
    const w = climateWays(d)!;
    const drawn = w.ways.find((x) => x.id === 'drawn')!;
    const rows = planCost(d).rows.filter((r) => /^plan\.zone/.test(r.key)).reduce((t, r) => t + r.cents, 0);
    expect(drawn.cents!.mid).toBeCloseTo(rows, -1);
    const single = w.ways.find((x) => x.id === 'single')!;
    expect(single.cents!.mid).toBe(drawn.indoor! * PLAN_AVERAGES['plan.zoneFirst'].mid * 100);
    expect(single.cents!.mid).toBeGreaterThan(drawn.cents!.mid);
  });
  it('without a published price there is none, and the order of the range holds', () => {
    for (const x of climateWays(pinwheel())!.ways) {
      if (x.id === 'ducted' || x.id === 'mixed') expect(x.cents).toBeNull();
      else { expect(x.cents!.low).toBeLessThan(x.cents!.mid); expect(x.cents!.mid).toBeLessThan(x.cents!.high); }
      expect(x.bad.length).toBeGreaterThan(20);
    }
  });
  it('an air handler has a price now, ducts once they are laid out', () => {
    const d = structuredClone(sampleDesign('two-bedroom', new Date(0))!);
    for (const [id, e] of Object.entries(d.entities)) if (e.kind === 'device' && (e.type === 'miniSplit' || e.type === 'heatPump')) delete d.entities[id];
    const at = Object.values(d.entities).find((e): e is FurnitureEntity => e.kind === 'furniture')!;
    d.entities.ah = { ...at, id: 'ah', type: 'hvac' } as FurnitureEntity;
    const bare = planCost(d);
    expect(bare.rows.find((r) => r.key === 'plan.centralUnit')?.cents).toBe(1_030_000);
    expect(bare.excluded.some((x) => x.label === 'Heating and cooling')).toBe(false);
    expect(bare.excluded.some((x) => x.label === 'Ducts')).toBe(!bare.rows.some((r) => r.key === 'plan.ducts'));
    const laid = planCost(withHvac(d));
    expect(laid.rows.some((r) => r.key === 'plan.ducts' && r.quantity > 5)).toBe(true);
  });
  it('the plans show the ways, the fresh air and the steel', () => {
    const doc = pinwheel();
    const r = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date(0), doc, takeoff: computeTakeoffV2(doc), rooms: [], parts: ['hvac'] });
    const say = (h: string) => r.doc.sections.find((s) => s.heading === h);
    expect(say('Ways to heat and cool this home')!.table!.rows.length).toBeGreaterThanOrEqual(5);
    expect(say('Fresh air and damp rooms')!.paragraphs!.join(' ')).toContain('ASHRAE 62.2');
  });
});
