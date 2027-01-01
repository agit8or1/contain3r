/** The courtyard's drainage as one concept: surfaces, peak flow, gravity or pump, price (cost directive, section 36). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, validateDesign, type YardDrainage } from '@contain3r/model/v4';
import { EditorStore, setWeatherproofingOptions } from '@contain3r/editor-core';
import { courtyardWater, yardFlow, yardPipeFall } from '@contain3r/engine';
import { planCost } from '../src/costs.js';
import { scopeLines } from '../src/costing/scopes.js';
import { courtyardSection } from '../src/roofsheet.js';

const home = (yard?: YardDrainage) => {
  const s = new EditorStore(sampleDesign('pinwheel-eight-c', new Date(0))!);
  if (yard) s.execute(setWeatherproofingOptions({ courtyardDrainage: true, yard }));
  return s.doc;
};
const PLAN: YardDrainage = { surface: 'pavers', mixed: [{ surface: 'planting', sf: 100 }, { surface: 'concrete', sf: 76 }], drains: 2, overflow: 'opening', stepMm: 150, fallPct: 2, dropMm: 304.8, runMm: 30480, rain: { inches: 2, minutes: 30, source: 'Synthetic record' } };

describe('a courtyard with an entered drainage concept', () => {
  it('the main surface covers what the parts leave', () => {
    const w = courtyardWater(home(PLAN))[0]!;
    const by = Object.fromEntries(w.surfaces.map((x) => [x.surface, x.sf]));
    expect(by.planting).toBe(100);
    expect(by.concrete).toBe(76);
    expect(by.pavers).toBeCloseTo(w.areaSf - 176, 6);
    expect(w.faults).toEqual([]);
  });
  it('peak flow is a rate: the same rain in half the time comes twice as fast, and is as much', () => {
    const w = courtyardWater(home(PLAN))[0]!;
    const slow = yardFlow(w)!;
    const fast = yardFlow(courtyardWater(home({ ...PLAN, rain: { ...PLAN.rain!, minutes: 15 } }))[0]!)!;
    expect(slow.inPerHour).toBe(4);
    expect(slow.gpm).toBeCloseTo((w.galPerInch * 2) / 30, 9);
    expect(fast.gpm).toBeCloseTo(slow.gpm * 2, 9);
    expect(fast.gallons).toBe(slow.gallons);
    expect(yardFlow(courtyardWater(home({ surface: 'gravel' }))[0]!)).toBeNull();
  });
  it('1 ft down over 100 ft is 1%; an outlet that is no lower needs a pump, and a pump has consequences', () => {
    expect(yardPipeFall(PLAN)).toBeCloseTo(1, 9);
    const high = courtyardWater(home({ ...PLAN, dropMm: -100 }))[0]!;
    expect(high.faults.join()).toContain('not lower than the drain');
    const pumped = courtyardWater(home({ ...PLAN, dropMm: -100, pump: 'mains' }))[0]!;
    expect(pumped.faults).toEqual([]);
    expect(pumped.notes[0]).toContain('a storm that cuts the power stops it');
    expect(courtyardWater(home({ ...PLAN, pump: 'backup' }))[0]!.notes[1]).toContain('without a pump');
  });
  it('parts larger than the courtyard are a fault', () => expect(courtyardWater(home({ ...PLAN, mixed: [{ surface: 'pool', sf: 900 }] }))[0]!.faults.join()).toContain('more than its'));
  it('priced once what has a price; the rest is named, and without an entry nothing is counted', () => {
    const before = planCost(home());
    expect(before.rows.some((r) => r.key.startsWith('plan.yard'))).toBe(false);
    expect(before.excluded.some((x) => x.label === 'Drainage and surface of the courtyard')).toBe(true);
    const c = planCost(home(PLAN));
    const q = Object.fromEntries(c.rows.filter((r) => r.key.startsWith('plan.yard')).map((r) => [r.key, r.quantity]));
    expect(q).toMatchObject({ 'plan.yardConcrete': 76, 'plan.yardDrain': 2 });
    expect(q['plan.yardPipe']).toBeCloseTo(100, 6);
    expect(c.excluded.find((x) => x.label === 'Drainage and surface of the courtyard')!.what).toContain('planting');
    const line = scopeLines(c).find((x) => x.id === 'courtyard')!;
    expect(line.cents).toBe(c.rows.filter((r) => r.key.startsWith('plan.yard')).reduce((t, r) => t + r.cents, 0));
  });
  it('the sheet gives the rate with its source and says that no capacity is shown; the file keeps it all', () => {
    const d = home(PLAN);
    const t = courtyardSection(d, (mm) => `${Math.round(mm / 304.8)} ft`)!.paragraphs!.join(' ');
    expect(t).toContain('gallons a minute');
    expect(t).toContain('Synthetic record');
    expect(t).toContain('that they can take it is not shown here');
    expect(validateDesign(JSON.parse(JSON.stringify(d))).ok).toBe(true);
  });
});
