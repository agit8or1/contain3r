/** Hours of work from the quantities (cost directive, sections 10 and 11). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Costing } from '@contain3r/model/v4';
import { withElectrical, withHvac } from '@contain3r/engine';
import { planCost, unpricedWork } from '../src/costs.js';
import { BURDEN, PACE, WAGES, laborOf } from '../src/costing/labor.js';

const base = withHvac(withElectrical(sampleDesign('two-bedroom', new Date(0))!));
const at = (costing: Costing) => { const d = { ...base, costing }; const c = planCost(d); return { c, w: laborOf(d, c) }; };

describe('hours of work', () => {
  const { c, w } = at({});
  it('are the quantity times the pace, by trade, by stage and in all', () => {
    const board = c.rows.find((r) => r.key === 'plan.finBoardWall')!;
    expect(w.lines.find((x) => x.key === 'plan.finBoardWall')!.hours).toBeCloseTo(board.quantity * 0.033, 9);
    const sum = (xs: readonly { hours: number }[]) => xs.reduce((t, x) => t + x.hours, 0);
    expect(sum(w.trades)).toBeCloseTo(w.hours, 6);
    expect(sum(w.stages)).toBeCloseTo(w.hours, 6);
    expect(w.lowHours).toBeLessThan(w.hours);
    expect(w.highHours).toBeGreaterThan(w.hours);
    expect(w.ownHours).toBe(0);
  });
  it('are never in the total, and work without hours is named', () => {
    expect(at({ wages: { painter: { cents: 9000 } }, paces: { 'plan.finBoardWall': 1 }, ownHourCents: 5000 }).c.totalCents).toBe(c.totalCents);
    expect(w.unknown).toContain('Wiring of a new home');
    expect(w.lines.every((x) => x.own || PACE[x.key])).toBe(true);
  });
  it('burden is put on a wage once, and never on a full rate', () => {
    const of = (x: ReturnType<typeof at>) => x.w.trades.find((t) => t.trade === 'painter')!;
    expect(of(at({})).hourCents).toBe(Math.round(WAGES.painter * (1 + BURDEN)));
    expect(of(at({ wages: { painter: { cents: 5000 } } })).hourCents).toBe(Math.round(5000 * (1 + BURDEN)));
    expect(of(at({ wages: { painter: { cents: 5000, full: true } } })).hourCents).toBe(5000);
  });
  it('the owner’s own pace takes the place of the published one, with no range', () => {
    const line = at({ paces: { 'plan.finBase': 0.1 } }).w.lines.find((x) => x.key === 'plan.finBase')!;
    expect(line.hours).toBeCloseTo(line.quantity * 0.1, 9);
    expect([line.lowHours, line.own]).toEqual([line.hours, true]);
  });
  it('the owner’s hours have a value only when one is entered, apart from what is paid', () => {
    const own = at({ way: 'mostly' });
    expect(own.w.ownHours).toBeGreaterThan(50);
    expect(own.w.ownValueCents).toBeNull();
    const valued = at({ way: 'mostly', ownHourCents: 2000 });
    expect(valued.w.ownValueCents).toBe(Math.round(valued.w.ownHours * 2000));
    expect(valued.c.totalCents).toBe(own.c.totalCents);
  });
});
describe('ways to have it built', () => {
  const { c } = at({});
  const key = (x: typeof c, k: string) => x.rows.filter((r) => r.key === k).reduce((t, r) => t + r.cents, 0);
  it('no way takes the engineer, permits, inspections, steel or equipment away', () => {
    for (const way of ['managed', 'owner-managed', 'partial', 'mostly', 'materials', 'supplier'] as const) {
      const x = at({ way }).c;
      for (const k of ['plan.engineer', 'plan.permits', 'plan.crane', 'plan.cutWindow', 'plan.wiring']) expect(key(x, k), `${way} ${k}`).toBe(key(c, k));
      expect(unpricedWork(x).some((g) => g.label === 'Site inspections'), way).toBe(true);
    }
  });
  it('own work asks for tools and rentals; hired work does not', () => {
    const asks = (way: Costing['way']) => at({ way }).c.excluded.some((x) => x.label === 'Tools and rentals for your own work');
    expect([asks('partial'), asks('contracted'), asks('owner-managed')]).toEqual([true, false, false]);
  });
  it('more own work is less to pay', () => {
    const t = (way: Costing['way']) => at({ way }).c.totalCents;
    expect(t('partial')).toBeLessThan(t('contracted'));
    expect(t('mostly')).toBeLessThan(t('partial'));
    expect(t('materials')).toBeLessThanOrEqual(t('mostly'));
    expect(t('managed')).toBe(t('contracted'));
  });
});
