/** Owner's brief 2026-12-30, section 4: water, air, vapor and warmth, and where they are not stopped. */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type Design, type WizardOptions } from '@contain3r/model/v4';
import { computeTakeoffV2, controlLayers } from '@contain3r/engine';
import { finishHome } from '../src/checks/generate.js';
import { findings } from '../src/checks/findings.js';

const plain = wizardDesign({ layout: 'side', storeys: 1, bedrooms: 2, bathrooms: 1 } as WizardOptions, new Date(0));
const home = (insulation: 'A' | 'B'): Design => finishHome(plain, { electrical: false, hvac: false, space: false, weatherproofing: true, roofing: true, insulation }).design;
const A = home('A');
const B = home('B');
const row = (d: Design, place: RegExp) => controlLayers(d)!.rows.find((r) => place.test(r.place))!;

describe('water, air, vapor and warmth, place by place', () => {
  it('has a line for each build-up outdoors and each kind of joint that is there', () => {
    for (const d of [A, B]) {
      const places = controlLayers(d)!.rows.map((r) => r.place).join('\n');
      for (const p of [/Exterior perimeter/i, /roof/i, /Window openings/, /Exterior door/, /roof seams/, /Edges of cut steel/]) expect(places).toMatch(p);
    }
  });
  it('tells insulation outside the steel from insulation inside it', () => {
    expect(row(A, /^Exterior perimeter/i).warmth.state).toBe('entered');
    expect(row(B, /^Exterior perimeter/i).warmth).toMatchObject({ state: 'open' });
  });
  it('calls a second vapor barrier inside the steel a gap', () => {
    const d = structuredClone(B);
    for (const s of Object.values(d.insulation!.systems)) s!.layers.push({ id: 'poly', kind: 'vapor-retarder', enabled: true, vaporClass: 'I' });
    expect(row(B, /^Exterior perimeter/i).vapor.state).not.toBe('gap');
    expect(row(d, /^Exterior perimeter/i).vapor.state).toBe('gap');
  });
  it('sees a window without flashing, and a joint without anything', () => {
    const d = structuredClone(A);
    const j = d.weatherproofing!.joints;
    j.window = { enabled: true, sealant: 'polyurethane' };
    j['container-roof-seam'] = { enabled: false };
    expect(row(A, /Window/).water.state).toBe('entered');
    expect(row(d, /Window/).water.state).toBe('gap');
    expect(row(d, /roof seams/).water.state).toBe('gap');
    expect(row(d, /roof seams/).air.state).toBe('gap');
  });
  it('without weatherproofing nothing at a joint is called entered', () => {
    const d = structuredClone(A);
    delete d.weatherproofing;
    for (const r of controlLayers(d)!.rows.filter((x) => !x.mark)) expect([r.water.state, r.air.state]).not.toContain('entered');
  });
  it('names the climate as missing only while it is', () => {
    const d = structuredClone(A);
    delete d.insulation!.climate;
    // a design is never changed in place: what is worked out is kept by the object
    const humid = structuredClone(d);
    humid.insulation!.climate = 'hot-humid';
    expect(controlLayers(d)!.missing).toContain('the climate');
    expect(row(humid, /^Exterior perimeter/i).vapor.text).toMatch(/hot and humid/);
    expect(row(d, /^Exterior perimeter/i).vapor.text).not.toMatch(/hot and humid/);
    expect(controlLayers(humid)!.missing).not.toContain('the climate');
  });
  it('remarks where the insulation changes sides, as information', () => {
    const d = structuredClone(A);
    // the walls insulated outside the steel, the roof inside it
    for (const [id, s] of Object.entries(B.insulation!.systems)) d.insulation!.systems[`b-${id}`] = { ...s!, id: `b-${id}` };
    d.insulation!.surfaces.roof = `b-${B.insulation!.surfaces.roof}`;
    const says = (x: Design) => findings(x, { takeoff: computeTakeoffV2(x) } as never).filter((f) => f.rule === 'envelope.layer-break');
    expect(says(d)).toMatchObject([{ severity: 'info' }]);
    expect(says(A)).toEqual([]);
    expect(controlLayers(B)!.breaks).toEqual([]);
  });
  it('a home is built with the climate that was chosen, and with none when none was', () => {
    const made = (climate?: 'hot-humid') => finishHome(plain, { electrical: false, hvac: false, space: false, insulation: 'A', ...(climate ? { climate } : {}) }).design;
    expect(made('hot-humid').insulation!.climate).toBe('hot-humid');
    expect(made().insulation!.climate).toBeUndefined();
  });
  it('says nothing for an empty plan', () => expect(controlLayers({ ...A, entities: {} })).toBeNull());
});
