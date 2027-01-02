/** Electricity in a year, by hand (cost directive, section 49). */
import { describe, expect, it } from 'vitest';
import { sampleDesign, type Design } from '@contain3r/model/v4';
import { energyYear } from '../src/index.js';

const home = (f: NonNullable<Design['energyFigures']>, gas = false): Design => ({ ...structuredClone(sampleDesign('two-bedroom', new Date(0))!), energyFigures: f, energy: { water: gas ? 'gas' : 'electric' } });
const of = (d: Design, id: string) => energyYear(d).lines.find((l) => l.id === id)!;
describe('electricity in a year', () => {
  it('nothing entered: no sum, and each line names what is missing', () => {
    const y = energyYear(home({}));
    expect(y.kwh).toBe(0);
    expect(y.dollars).toBeNull();
    expect(y.eui).toBeNull();
    expect(y.open).toHaveLength(6);
    for (const l of y.lines) expect(l.missing.length, l.id).toBeGreaterThan(0);
  });
  it('50 gallons a day from 60 to 120 °F at UEF 0.93: 2,875 kWh', () => {
    const d = home({ hotGallons: 50, tankF: 120, mainsF: 60, waterEf: 0.93, priceKwh: 0.14 });
    expect(of(d, 'water').kwh).toBeCloseTo((50 * 365 * 8.33 * 60) / 3412.14 / 0.93, 6);
    expect(of(d, 'water').kwh!).toBeGreaterThan(2870);
    expect(of(d, 'water').kwh!).toBeLessThan(2880);
    const y = energyYear(d);
    expect(y.dollars).toBeCloseTo(y.kwh * 0.14, 9);
    expect(y.eui).toBeNull();
  });
  it('gas takes no electricity for water, and then there is no energy of the whole floor', () => {
    const y = energyYear(home({ lightKwh: 500, applianceKwh: 3000, fanKwh: 200, hdd: 0, cdd: 0 }, true));
    expect(y.lines.find((l) => l.id === 'water')!.kwh).toBe(0);
    expect(y.eui).toBeNull();
    expect(y.kwh).toBe(3700);
  });
});
