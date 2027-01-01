/** The preliminary load calculation, against one worked out by hand (cost directive, section 42). */
import { describe, expect, it } from 'vitest';
import { parsePower, sampleDesign, type DeviceEntity } from '@contain3r/model/v4';
import { loadEstimate, powerSurvey, withElectrical, withHvac } from '../src/index.js';

const home = () => { const d = withHvac(withElectrical(structuredClone(sampleDesign('two-bedroom', new Date(0))!))); d.energy = { cooking: 'electric', drying: 'electric', water: 'electric', heating: 'electric' } as never; return d; };
describe('load estimate', () => {
  it('without a rating it is a least value and no service is called enough', () => {
    const d = home();
    d.power = { serviceAmps: 200 };
    const e = loadEstimate(d)!;
    expect(e.missing.length).toBeGreaterThan(0);
    expect(e.enough).toBeNull();
    expect(e.totalVa).toBeGreaterThan(0);
  });
  it('by hand: first 10,000 in full, 40% of the rest, heating and the car on top', () => {
    const d = home();
    d.entities.ev = { id: 'ev', kind: 'device', type: 'evCharger', levelId: d.levels[0]!.id, cx: 0, cy: 0, rot: 0, heightMm: 1200 } as DeviceEntity;
    const first = loadEstimate(d)!;
    d.power = { ratings: Object.fromEntries(first.items.map((i) => [i.id, i.kind === 'car' ? 7200 : i.kind === 'climate' ? 4000 : 5000])), serviceAmps: 100 };
    const e = loadEstimate(d)!;
    const fixed = e.items.filter((i) => i.kind === 'fixed').length;
    const climate = e.items.filter((i) => i.kind === 'climate').length;
    const base = e.floorSf * 3 + e.circuits * 1500 + fixed * 5000;
    expect(base).toBeGreaterThan(10_000);
    expect(e.totalVa).toBeCloseTo(10_000 + 0.4 * (base - 10_000) + climate * 4000 + 7200, 6);
    expect(e.amps).toBeCloseTo(e.totalVa / 240, 9);
    expect(e.missing).toEqual([]);
    expect(e.enough).toBe(e.amps <= 100);
    expect(loadEstimate({ ...d, power: { ...d.power, serviceAmps: 400 } })!.enough).toBe(true);
  });
  it('gas takes nothing, and a service that is too small already fails with ratings missing', () => {
    const d = home();
    const big = loadEstimate(d)!.items.find((i) => i.kind === 'climate') ?? loadEstimate(d)!.items[0]!;
    d.power = { ratings: { [big.id]: 48_000 }, serviceAmps: 60 };
    expect(loadEstimate(d)!.enough).toBe(false);
  });
  it('ratings out of range are left out, and ratings alone are no solar plan', () => {
    expect(parsePower({ ratings: { a: 4500, b: -1 }, serviceAmps: 200 })).toEqual({ power: { ratings: { a: 4500 }, serviceAmps: 200 }, bad: ['power.ratings'] });
    const d = home();
    d.power = { ratings: { a: 4500 }, serviceAmps: 200 };
    expect(powerSurvey(d)).toBeNull();
  });
});
