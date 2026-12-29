/** Heat in a year, by hand (directive R1 2026-12-27, phase 31). 1 Btu/h·°F over 1,000 °F·days = 24,000 Btu = 7.0337 kWh. */
import { describe, expect, it } from 'vitest';
import { ENERGY_FIGURES, SampleBuilder, presetDesign, sampleDesign, starterFoundation, validateDesign, type Design, type EnergyFigures, type InsulationDesign } from '@contain3r/model/v4';
import { energyIdeas, energyOf } from '../src/index.js';

const NOW = new Date(0);
/** preset A with polyiso at a round R 6 an inch: 51 mm = 2.008 in, so R 12.05 */
const rated = (): InsulationDesign => {
  const i = presetDesign('A');
  for (const s of Object.values(i.systems)) for (const l of s.layers) if (l.kind === 'rigid-board') l.rPerInch = 6;
  return i;
};
const all: EnergyFigures = { hdd: 1000, windowU: 0.3, airChanges: 0.5, heatCop: 3, priceKwh: 0.15 };
const box = (more: Partial<Design> = {}): Design => {
  const b = new SampleBuilder('One', ['Ground'], NOW);
  b.box('a', 0, '20std', 0, 0, 'Box');
  return { ...b.d, insulation: rated(), energyFigures: all, ...more };
};
const part = (d: Design, k: string) => energyOf(d).parts.find((p) => p.key === k)!;

describe('heat in a year', () => {
  it('one box without openings: each surface by its area and R, the bare floor by the air at both sides alone', () => {
    const d = box();
    // interior 5,898 × 2,352 × 2,393 mm: roof and floor 149.3 sf
    const roof = part(d, 'roof');
    expect(roof.areaSf).toBeCloseTo((5898 * 2352) / 92903.04, 0);
    expect(roof.ua).toBeCloseTo(roof.areaSf / (0.85 + 12.05), 2);
    const floor = part(d, 'floor');
    expect(floor.ua).toBeCloseTo(floor.areaSf / 0.85, 4);
    const e = energyOf(d);
    expect(e.missing).toEqual([]);
    expect(e.ua).toBeCloseTo(e.parts.reduce((n, p) => n + p.ua, 0), 9);
    expect(e.heat!.kwh).toBeCloseTo(e.ua! * 7.0337, 1);
    expect(e.heat!.electricKwh).toBeCloseTo(e.heat!.kwh / 3, 6);
    expect(e.heat!.dollars).toBeCloseTo((e.heat!.kwh / 3) * 0.15, 6);
    expect(e.atBest).toBe(true);
  });
  it('leaks: 0.018 Btu for each cubic foot and °F, by the finished volume', () => {
    const d = box({ insulation: undefined } as never);
    // without a build-up the finished volume is the interior: 33.196 m³ = 1,172.3 ft³; × 0.5 × 0.018 = 10.55
    expect(part(d, 'leaks').ua).toBeCloseTo(10.55, 1);
  });
  it('says what is missing and gives no figure without it, never a zero', () => {
    const none = energyOf(box({ energyFigures: {} }));
    expect(none.heat).toBeNull();
    expect(none.missing.map((m) => m.id)).toEqual(['airChanges', 'hdd', 'priceKwh']);
    const noR = energyOf(box({ insulation: presetDesign('A') }));
    expect(noR.ua).toBeNull();
    expect(noR.missing.map((m) => m.id)).toContain('r-values');
    const noPrice = energyOf(box({ energyFigures: { ...all, priceKwh: undefined } as never }));
    expect(noPrice.heat!.kwh).toBeGreaterThan(0);
    expect(noPrice.heat!.dollars).toBeNull();
    expect(energyOf(box({ entities: {} })).parts).toEqual([]);
  });
  it('insulation that works in part loses more', () => {
    expect(energyOf(box({ energyFigures: { ...all, worksPct: 50 } })).ua!).toBeGreaterThan(energyOf(box()).ua!);
  });
  it('windows and outside doors count, doors between containers do not', () => {
    const d = { ...sampleDesign('two-bedroom', NOW)!, insulation: rated(), energyFigures: all };
    const outside = part(d, 'openings');
    const every = Object.values(d.entities).reduce((n, e) => n + (e.kind === 'opening' ? (e.widthMm * e.heightMm) / 92903.04 : 0), 0);
    expect(outside.areaSf).toBeGreaterThan(0);
    expect(outside.areaSf).toBeLessThan(every);
    expect(outside.ua).toBeCloseTo(outside.areaSf * 0.3, 6);
  });
});
describe('what would lower it', () => {
  it('the bare floor comes first; every idea saves, and its saving is what the changed design shows', () => {
    const d = { ...sampleDesign('two-bedroom', NOW)!, insulation: rated(), energyFigures: all };
    const ideas = energyIdeas(d);
    expect(ideas.map((i) => i.id).sort()).toEqual(['floor', 'leaks', 'thicker', 'windows']);
    expect(ideas[0]!.id).toBe('floor');
    const better = energyOf({ ...d, energyFigures: { ...all, windowU: 0.2 } });
    expect(ideas.find((i) => i.id === 'windows')!.savedKwh).toBeCloseTo(energyOf(d).heat!.kwh - better.heat!.kwh, 6);
    for (const i of ideas) expect(i.savedDollars).toBeCloseTo((i.savedKwh / 3) * 0.15, 6);
  });
  it('on a slab the floor is said to count too high, and insulating it is not offered', () => {
    const d = { ...sampleDesign('two-bedroom', NOW)!, insulation: rated(), energyFigures: all, foundation: { ...starterFoundation(), system: 'slab' as const } };
    expect(energyOf(d).notes[0]).toContain('slab');
    expect(energyIdeas(d).map((i) => i.id)).not.toContain('floor');
  });
  it('none before heat can be worked out', () => expect(energyIdeas(box({ energyFigures: {} }))).toEqual([]));
});
it('heat needed at the design temperatures, only when they are entered', () => {
  expect(energyOf(box()).peak).toEqual({ heatBtuh: null, coolBtuh: null });
  const e = energyOf(box({ energyFigures: { ...all, coldF: 20, hotF: 95 } }));
  expect(e.peak.heatBtuh).toBeCloseTo(e.ua! * 50, 6);
  expect(e.peak.coolBtuh).toBeCloseTo(e.ua! * 20, 6);
  // no figure is made up for what is not known
  expect(energyOf(box({ energyFigures: { coldF: 20 } })).peak.heatBtuh).toBeNull();
});
it('figures are saved with the design, and one out of its range is left out', () => {
  const r = validateDesign(JSON.parse(JSON.stringify(box({ energyFigures: { ...all, priceKwh: 99, more: 1 } as never }))));
  expect(r.ok && r.design.energyFigures).toEqual({ hdd: 1000, windowU: 0.3, airChanges: 0.5, heatCop: 3 });
  for (const f of Object.values(ENERGY_FIGURES)) expect(f.from.length).toBeGreaterThan(20);
});

describe('the sun through the glass', () => {
  const base = (): Design => ({ ...sampleDesign('two-bedroom', NOW)!, insulation: rated(), energyFigures: { ...all, cdd: 3000, coolCop: 4 } });
  const sun = (d: Design, windowShgc: number, sunKbtu: number): Design => ({ ...d, energyFigures: { ...d.energyFigures, windowShgc, sunKbtu } });
  it('glass by its share by the sun on it, on top of what comes through the surfaces', () => {
    const [d, e] = [base(), energyOf(sun(base(), 0.25, 100))];
    const without = energyOf(d);
    expect(without.sunKwh).toBeNull();
    expect(without.notes.join(' ')).toMatch(/sun through the glass is not counted/);
    expect(e.glassSf).toBeGreaterThan(20);
    // 100 kBtu a square foot, a quarter of it let in: 25,000 Btu = 7.3268 kWh
    expect(e.sunKwh).toBeCloseTo(e.glassSf * 7.3268, 1);
    expect(e.cool!.kwh).toBeCloseTo(without.cool!.kwh + e.sunKwh!, 6);
    expect(e.cool!.electricKwh).toBeCloseTo(e.cool!.kwh / 4, 6);
    // winter sun is not counted, and that is said
    expect(e.heat).toEqual(without.heat);
    expect(e.notes.join(' ')).toMatch(/not counted/);
  });
  it('one figure of the two is not enough, and neither is asked for', () => {
    const d = base();
    const e = energyOf({ ...d, energyFigures: { ...d.energyFigures, windowShgc: 0.25 } });
    expect(e.sunKwh).toBeNull();
    expect(e.missing).toEqual([]);
  });
  it('better glass is offered with what it saves', () => {
    const x = energyIdeas(sun(base(), 0.4, 100)).find((i) => i.id === 'sun')!;
    expect(x.savedKwh).toBeCloseTo(energyOf(sun(base(), 0.4, 100)).glassSf * 0.1 * 100000 / 3412.14, 1);
    expect(energyIdeas(sun(base(), 0.1, 100)).some((i) => i.id === 'sun')).toBe(false);
  });
});
