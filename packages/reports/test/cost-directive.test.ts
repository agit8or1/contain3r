import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, courtyardWater, roofAreaParts, roofingSurvey, withElectrical, withHvac } from '@contain3r/engine';
import { sampleDesign, slopeFactor, type Design } from '@contain3r/model/v4';
import { roofQuantities } from '../src/costs.js';
import base from './fixtures/pinwheel-c-build107.json' with { type: 'json' };

/** The tests section 80 of the cost directive asks for, by its numbers; the fixture is what build 107 printed and never changes. */
const pinwheel = (): Design => withHvac(withElectrical(sampleDesign('pinwheel-eight-c', new Date(0))!));
const row = (key: string, label?: RegExp) => base.rows.filter((r) => r.key === key && (!label || label.test(r.label)));
const cents = (rows: { cents: number }[]) => rows.reduce((t, r) => t + r.cents, 0);

describe('the estimate of build 107, as it was', () => {
  it('adds up to $443,423.32, by rows and by groups', () => {
    expect(base.totalCents).toBe(44_342_332);
    expect(cents(base.rows)).toBe(base.totalCents);
    expect(cents(base.groups)).toBe(base.totalCents);
  });
  it('1, 3, 4, 5: containers and interior doors', () => {
    expect(cents(row('container.40hc'))).toBe(8 * 5_000_00);
    expect(row('plan.doorPocket')[0]).toMatchObject({ quantity: 6, cents: 9_150_00 });
    expect(6 * row('plan.doorInside')[0]!.rateCents).toBe(3_570_00);
    expect(6 * (row('plan.doorPocket')[0]!.rateCents - row('plan.doorInside')[0]!.rateCents)).toBe(5_580_00);
  });
  it('6 to 9: removed walls and the steel in all', () => {
    expect(row('plan.wallRemoved', /40 ft/)[0]).toMatchObject({ quantity: 4, cents: 56_000_00 });
    expect(row('plan.wallRemoved', /8 ft/)[0]).toMatchObject({ quantity: 3, cents: 16_500_00 });
    expect(cents(row('plan.wallRemoved'))).toBe(72_500_00);
    expect(cents(base.rows.filter((r) => /^plan\.(cut|wallRemoved)/.test(r.key)))).toBe(94_010_00);
  });
});

describe('the roof, one number everywhere', () => {
  it('12: the slope of 1 in 12 explains a third of a percent, the overhang the rest', () => {
    expect(slopeFactor(1) - 1).toBeLessThan(0.0035);
    const { parts } = roofQuantities(pinwheel());
    expect(parts.total / parts.plan - 1).toBeCloseTo(0.192, 2);
    expect(parts.slope / parts.plan).toBeLessThan(0.005);
    expect(parts.overhang / parts.plan).toBeGreaterThan(0.18);
    expect(parts.plan + parts.overhang - parts.openings + parts.slope).toBeCloseTo(parts.total, 6);
  });
  it('13: geometry, takeoff and estimate agree on covering and gutters', () => {
    const d = pinwheel();
    const t = computeTakeoffV2(d).items;
    const of = (key: string) => t.find((i) => i.itemKey === key)!.required;
    const rs = roofingSurvey(d)!;
    const geometry = rs.plans.reduce((s, p) => s + roofAreaParts(rs.facts.get(p.part.containerId)!, p.pitchIn12, d.roofing!.overhangIn).total, 0);
    const q = roofQuantities(d);
    expect(q.sf).toBeCloseTo(of('roof.area-standing-seam'), 3);
    expect(q.sf).toBeCloseTo(geometry, 3);
    expect(q.gutterFt).toBeCloseTo(of('roof.gutter'), 3);
  });
});

describe('rain', () => {
  it('11: an inch on the courtyard is about 359 gallons', () => {
    const w = courtyardWater(pinwheel())[0]!;
    expect(w.areaSf).toBeCloseTo(575.8, 1);
    expect((w.galPerInch * w.areaSf) / (w.areaSf + (w.roofSf ?? 0))).toBeCloseTo(359, 0);
  });
});
