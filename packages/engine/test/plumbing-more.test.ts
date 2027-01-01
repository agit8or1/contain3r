/** Hot water on its way, and traps that can share a vent (cost directive, section 41). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign } from '@contain3r/model/v4';
import { FLOW_GPM, TRAP_ARM_FT, galPerFt, hotWaits, plumbingPlan, ventGroups, type PlumbingFixture, type PlumbingPlan } from '../src/index.js';

const FT = 304.8;
const fx = (mark: string, type: string, x: number, y: number, levelId = 'g', drainIn = 1.25): PlumbingFixture => ({ id: mark, mark, type: type as never, levelId, label: type, at: { x, y }, cold: true, hot: true, drainIn });
const plan = (fixtures: PlumbingFixture[], runs: PlumbingPlan['runs'], stack: PlumbingPlan['stack'] = null): PlumbingPlan => ({ fixtures, runs, service: null, stack, pipe: [], fittings: [], drain: null, noHeater: false });

describe('hot water', () => {
  it('a foot of 1/2 in tube holds 0.0092 gallons, of 3/4 in 0.0184', () => {
    expect(galPerFt(0.5)).toBeCloseTo(0.0092, 4);
    expect(galPerFt(0.75)).toBeCloseTo(0.0184, 4);
  });
  it('20 ft of 3/4 and then 10 ft of 1/2 to a basin: 0.460 gallons, 12.5 seconds at 2.2 a minute', () => {
    const p = plan([fx('P1', 'waterHeater', 0, 0), fx('P2', 'sink', 20 * FT, 0), fx('P3', 'vanity', 20 * FT, 10 * FT)], [
      { system: 'hot', levelId: 'g', sizeIn: 0.75, pts: [{ x: 40, y: 40 }, { x: Math.round(20 * FT + 40), y: 40 }] },
      { system: 'hot', levelId: 'g', sizeIn: 0.5, pts: [{ x: Math.round(20 * FT + 40), y: 40 }, { x: Math.round(20 * FT + 40), y: Math.round(10 * FT + 40) }] },
    ]);
    const [far, near] = hotWaits(p);
    expect(far!.fixture.mark).toBe('P3');
    expect(far!.lengthMm / FT).toBeCloseTo(30, 2);
    expect(far!.gallons).toBeCloseTo(0.4596, 3);
    expect(far!.seconds).toBeCloseTo((0.4596 / FLOW_GPM.faucet) * 60, 1);
    expect(near!.lengthMm / FT).toBeCloseTo(20, 2);
  });
  it('every sample with a heater: each basin and shower is reached, none sooner than the straight way', () => {
    let seen = 0;
    for (const s of SAMPLE_DESIGNS) {
      const w = plumbingPlan(sampleDesign(s.id, new Date(0))!);
      const heater = w.fixtures.find((f) => /Heater$/.test(f.type));
      const waits = hotWaits(w);
      if (!heater) { expect(waits).toEqual([]); continue; }
      expect(waits.length, s.id).toBe(w.fixtures.filter((f) => /^(sink|vanity)|shower/i.test(f.type)).length);
      for (const x of waits) {
        seen++;
        if (x.fixture.levelId === heater.levelId) expect(x.lengthMm + 200, `${s.id} ${x.fixture.mark}`).toBeGreaterThanOrEqual(Math.hypot(x.fixture.at.x - heater.at.x, x.fixture.at.y - heater.at.y));
        else expect(x.lengthMm, s.id).toBeGreaterThan(2800);
      }
    }
    expect(seen).toBeGreaterThan(50);
  });
});
describe('the order of the file', () => {
  it('changes neither the pipes nor the waiting', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id, new Date(0))!;
      const back = { ...d, entities: Object.fromEntries(Object.entries(d.entities).reverse()) };
      const say = (x: typeof d) => hotWaits(plumbingPlan(x)).map((q) => [q.fixture.id, q.fixture.mark, Math.round(q.lengthMm)]);
      expect(say(back), s.id).toEqual(say(d));
    }
  });
});
describe('vents', () => {
  it('every trap is in one group and within its usual distance', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id, new Date(0))!;
      const w = plumbingPlan(d);
      const g = ventGroups(d, w);
      const all = g.flatMap((x) => x.fixtures.map((f) => f.id));
      expect(new Set(all).size, s.id).toBe(all.length);
      for (const f of w.fixtures) if (f.drainIn > 0 && f.type !== 'dishwasher') expect(all, `${s.id} ${f.mark}`).toContain(f.id);
      for (const x of g) for (const f of x.fixtures) expect(Math.abs(f.at.x - x.at.x) + Math.abs(f.at.y - x.at.y)).toBeLessThanOrEqual(TRAP_ARM_FT[f.drainIn]! * FT + 0.01);
      expect(ventGroups(d, w)).toEqual(g);
    }
  });
});
