/** Dew points, cold steel and fresh air, against figures worked out by hand (cost directive, section 45). */
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, type Design, type InsulationLayer } from '@contain3r/model/v4';
import { dampRooms, dewPointF, freshAirNeed, rhAtDew, steelTemps, withElectrical, withHvac } from '../src/index.js';

const home = () => structuredClone(sampleDesign('two-bedroom', new Date(0))!);
const layered = (layers: Partial<InsulationLayer>[], f: NonNullable<Design['energyFigures']>): Design => {
  const d = home();
  d.insulation = { systems: { a: { id: 'a', name: 'A', layers: layers.map((l, i) => ({ id: `l${i}`, enabled: true, ...l })) } }, surfaces: { 'exterior-wall': 'a' } } as never;
  d.energyFigures = f;
  return d;
};
describe('dew point', () => {
  it('70 °F at 50% is 50.5 °F, 75 at 60% is 60.1, and back again', () => {
    expect(dewPointF(70, 50)).toBeCloseTo(50.5, 0);
    expect(dewPointF(75, 60)).toBeCloseTo(60.1, 0);
    expect(dewPointF(70, 100)).toBeCloseTo(70, 6);
    expect(rhAtDew(70, dewPointF(70, 37))).toBeCloseTo(37, 6);
  });
});
describe('fresh air', () => {
  it('follows the floor and the bedrooms', () => {
    const n = freshAirNeed(home())!;
    expect(n.bedrooms).toBe(2);
    expect(n.wholeCfm).toBeCloseTo(0.03 * n.floorSf + 22.5, 9);
  });
});
describe('damp rooms', () => {
  it('a bathroom without a fan is one, and the layout of the program settles it', () => {
    const fans = (d: Design) => dampRooms(d).filter((r) => r.open.includes('fan to outdoors')).length;
    const bare = home();
    for (const [id, e] of Object.entries(bare.entities)) if (e.kind === 'device') delete bare.entities[id];
    expect(fans(bare)).toBeGreaterThan(0);
    expect(fans(withHvac(withElectrical(bare)))).toBe(0);
  });
  it('holds for every sample and does not hang on the order of the file', () => {
    for (const s of SAMPLE_DESIGNS) {
      const d = sampleDesign(s.id, new Date(0))!;
      const back = { ...d, entities: Object.fromEntries(Object.entries(d.entities).reverse()) };
      expect(dampRooms(back).map((r) => [r.name, r.from]).sort(), s.id).toEqual(dampRooms(d).map((r) => [r.name, r.from]).sort());
    }
  });
});
describe('cold steel', () => {
  const wool = { kind: 'batt', thicknessMm: 89, rValue: 15 } as const;
  const board = { kind: 'rigid-board', thicknessMm: 50, rValue: 10 } as const;
  it('without the figures nothing is said to be dry', () => {
    const s = steelTemps(layered([{ kind: 'container-steel' }, wool], {}));
    expect(s.missing).toContain('the winter design temperature outside');
    for (const r of s.rows) expect(r.state).toBe('open');
  });
  it('R 15 inside: steel near the cold, wet; R 10 outside of it: by hand 27.6 °F', () => {
    const f = { coldF: 0, winterRh: 40 };
    const only = steelTemps(layered([{ kind: 'container-steel' }, wool], f)).rows.find((r) => r.surface === 'exterior-wall')!;
    expect(only.winterF).toBeCloseTo((70 * 0.17) / 15.85, 3);
    expect(only.state).toBe('wet');
    const both = steelTemps(layered([board, { kind: 'container-steel' }, wool], f)).rows.find((r) => r.surface === 'exterior-wall')!;
    expect(both.winterF).toBeCloseTo((70 * 10.17) / 25.85, 3);
    const out = steelTemps(layered([board, { kind: 'container-steel' }], f)).rows.find((r) => r.surface === 'exterior-wall')!;
    expect(out.winterF).toBeCloseTo((70 * 10.17) / 10.85, 3);
    expect(out.state).toBe('dry');
    expect(out.maxRhPct!).toBeGreaterThan(40);
  });
});
