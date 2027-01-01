import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, courtyardWater, roofAreaParts, roofingSurvey, withElectrical, withHvac } from '@contain3r/engine';
import { sampleDesign, slopeFactor, type Design } from '@contain3r/model/v4';
import { planCost, roofQuantities, unpricedWork } from '../src/costs.js';
import { PLAN_AVERAGES } from '../src/cost-averages.js';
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

describe('one price for each piece of work', () => {
  const d = pinwheel();
  const c = planCost(d);
  const keys = (x: typeof c) => new Set(x.rows.map((r) => r.key));
  const blanket = planCost({ ...d, costing: { interior: 'blanket' } });
  it('2: eight used containers at $2,500 are $20,000, and what making them ready costs is asked for', () => {
    const used = planCost({ ...d, containerSupply: { chosen: 'used', offers: { used: { buy: { '40hc': 250_000 } } } } });
    expect(cents(used.rows.filter((r) => r.key.startsWith('container.')))).toBe(20_000_00);
    expect(used.excluded.some((x) => x.label === 'Making the containers ready')).toBe(true);
  });
  it('10: the interior part by part, or one price for the floor, never both', () => {
    expect(c.interior.method).toBe('detailed');
    expect([keys(c).has('finish.interior'), keys(c).has('wall.interior'), keys(c).has('plan.finBoardWall')]).toEqual([false, false, true]);
    expect([keys(blanket).has('finish.interior'), [...keys(blanket)].some((k) => k.startsWith('plan.fin'))]).toEqual([true, false]);
    expect(c.interior.otherCents).toBe(blanket.interior.cents);
    expect(blanket.interior.otherCents).toBe(c.interior.cents);
    expect(c.totalCents - blanket.totalCents).toBe(c.interior.cents - blanket.interior.cents);
  });
  it('14, 15: installed prices on the quantity in place: no labor line beside them and no waste on top', () => {
    const t = computeTakeoffV2(d).items;
    const of = (key: string) => t.find((i) => i.itemKey === key)!;
    const q = (key: string) => c.rows.filter((r) => r.key === key).reduce((n, r) => n + r.quantity, 0);
    expect(q('plan.finBoardWall') + q('plan.finBoardCeiling')).toBeCloseTo(of('drywall.gypsum-board').required, 3);
    expect(of('drywall.gypsum-board').withWaste).toBeGreaterThan(of('drywall.gypsum-board').required);
    expect(q('plan.finFloorLaminate')).toBeCloseTo(of('flooring.laminate').required, 3);
    expect(q('plan.finBase')).toBeCloseTo(of('trim.baseboard').required, 3);
    expect(q('plan.outSidingCement')).toBeCloseTo(of('siding.exterior').required, 3);
    expect(c.rows.some((r) => /labor|labour|crew/i.test(r.key))).toBe(false);
  });
  it('the price for the floor beside the price of the interior walls is found, and only the owner settles it', () => {
    const o = blanket.overlaps.find((x) => x.id === 'interior.walls')!;
    expect(o).toMatchObject({ sure: true, chosen: null });
    expect(o.cents).toBeGreaterThan(0);
    const settled = planCost({ ...d, costing: { interior: 'blanket', settled: { 'interior.walls': 'leave.walls' } } });
    expect(blanket.totalCents - settled.totalCents).toBe(cents(blanket.rows.filter((r) => r.key.startsWith('wall.'))));
    expect(settled.excluded.some((x) => x.label.includes('left out on your word'))).toBe(true);
    expect(settled.overlaps.find((x) => x.id === 'interior.walls'), 'nothing is left to overlap, and the choice can still be seen').toMatchObject({ chosen: 'leave.walls' });
  });
  it('16: a container price entered without a word on transport asks about the delivery; one that says so has none', () => {
    const offer = (more: object) => planCost({ ...d, containerSupply: { chosen: 'used', offers: { used: { buy: { '40hc': 250_000 }, ...more } } } });
    const asked = offer({});
    expect(asked.overlaps.some((o) => o.id === 'containers.delivery')).toBe(true);
    const with0 = offer({ transportCents: 0 });
    expect(cents(with0.rows.filter((r) => r.key === 'plan.delivery'))).toBe(0);
    expect(with0.overlaps.some((o) => o.id === 'containers.delivery')).toBe(false);
  });
  it('17: the same percentage entered twice is found', () => {
    const line = (id: string) => ({ id, category: 'overhead' as const, unit: 'percent' as const, percentBp: 1000, percentOf: 'costs' as const, priceClass: 'allowance' as const, diy: false, include: true });
    expect(planCost({ ...d, rates: { a: line('a') } }).overlaps.some((o) => o.id === 'percent.twice')).toBe(false);
    expect(planCost({ ...d, rates: { a: line('a'), b: line('b') } }).overlaps.some((o) => o.id === 'percent.twice')).toBe(true);
  });
  it('18: what has no price is named and never a line of nothing', () => {
    expect(c.rows.every((r) => r.cents > 0)).toBe(true);
    expect(unpricedWork(c).map((x) => x.label)).toEqual(expect.arrayContaining(['Joining and sealing the containers to each other', 'Extra steel from the engineer', 'Sales tax']));
  });
  it('19: the half bathroom has the pipes of a toilet and a basin', () => {
    expect(c.rows.find((r) => r.key === 'plan.roughHalf')).toMatchObject({ quantity: 1, cents: PLAN_AVERAGES['plan.roughHalf'].mid * 100 });
    expect(c.rows.find((r) => r.key === 'plan.roughBath')!.quantity).toBe(2);
  });
  it('22: the same design gives the same estimate', () => {
    expect(planCost(pinwheel())).toEqual(c);
  });
  it('work of the owner: the material is still paid, and work without a price for its material stays at the contractor’s', () => {
    const own = planCost({ ...d, costing: { way: 'mostly' } });
    const row = (k: string) => own.rows.find((r) => r.key === k)!;
    expect(row('plan.finBoardWall')).toMatchObject({ self: true, method: 'material' });
    expect(row('plan.finBoardWall').hiredCents).toBe(c.rows.find((r) => r.key === 'plan.finBoardWall')!.cents);
    expect(row('plan.finLining').self).toBeUndefined();
    expect(row('plan.finLining').cents).toBe(c.rows.find((r) => r.key === 'plan.finLining')!.cents);
    expect(own.rows.filter((r) => r.self).every((r) => r.cents > 0 && r.cents < r.hiredCents!)).toBe(true);
  });
  it('levels of finish go up in price, and only the interior and the outside walls move', () => {
    const at = (level: 'utility' | 'economy' | 'standard' | 'mid-grade' | 'premium' | 'luxury') => planCost({ ...d, costing: { level } });
    const all = (['utility', 'economy', 'standard', 'mid-grade', 'premium', 'luxury'] as const).map(at);
    for (let i = 1; i < all.length; i++) expect(all[i]!.totalCents).toBeGreaterThan(all[i - 1]!.totalCents);
    const rest = (x: typeof c) => cents(x.rows.filter((r) => !/^plan\.(fin|out)/.test(r.key)));
    expect(new Set(all.map(rest)).size).toBe(1);
  });
});
