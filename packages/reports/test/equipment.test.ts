/** Section 9 of the owner's directive of 2026-12-27: one choice of electric or gas, and every list says the same about it. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTakeoffV2, equipment, plumbingPlan, withElectrical } from '@contain3r/engine';
import { EditorStore, setEnergy } from '@contain3r/editor-core';
import { validateDesign, type Design, type EnergyChoices } from '@contain3r/model/v4';
import { buildPlans, correctAll, findings, planCost } from '../src/index.js';

const v = validateDesign(JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')));
const HOME = correctAll((v as { design: Design }).design).next;
const as = (energy?: EnergyChoices): Design => {
  const d = structuredClone(HOME);
  if (energy) d.energy = energy;
  return withElectrical(d);
};
const rules = (d: Design) => findings(d).map((x) => x.rule);
const heater = (d: Design) => equipment(d).find((q) => /water heater/i.test(q.label))!;
const table = (d: Design, heading: string) => buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: new Date('2026-12-28'), doc: d, takeoff: computeTakeoffV2(d), rooms: [], parts: ['costs', 'electrical', 'plumbing'] }).doc.sections.find((s) => s.heading === heading)?.table!.rows.map((r) => r.join(' | ')) ?? [];

describe('electric, gas or not chosen', () => {
  it('not chosen: nothing calls the water heater connected, and every list says that it is open', () => {
    const d = as();
    expect(heater(d)).toMatchObject({ energy: 'undecided', supply: null });
    expect(findings(d).find((x) => x.rule === 'electrical.no-circuit')).toMatchObject({ severity: 'missing', action: { open: 'site' } });
    expect(plumbingPlan(d).fixtures.find((f) => f.type === 'tanklessHeater')!.note).toMatch(/not chosen/);
    expect(planCost(d).rows.find((r) => r.key === 'plan.heaterTankless')!.label).toMatch(/not chosen: priced as electric/);
    expect(table(d, 'Equipment and its connections').find((r) => /water heater/i.test(r))).toMatch(/Not chosen \| none/);
    // drawn as electric: said as a note, not as a fault
    expect(findings(d).find((x) => x.rule === 'electrical.undecided')!.severity).toBe('info');
  });
  it('electric: still open until a product is chosen, and never taken as supplied', () => {
    const d = as({ water: 'electric' });
    expect(findings(d).find((x) => x.rule === 'electrical.no-circuit')!.text).toMatch(/is electric and has no circuit yet/);
    expect(planCost(d).rows.find((r) => r.key === 'plan.heaterTankless')!.label).not.toMatch(/not chosen/);
    expect(rules(d)).not.toContain('plumbing.gas');
  });
  it('gas: no price of an electric one, no 240 V circuit, and the gas work is said to be missing', () => {
    const d = as({ water: 'gas', range: 'gas', dryer: 'gas' });
    expect(Object.values(d.entities).some((e) => e.kind === 'device' && ['outletRange', 'outletDryer'].includes(e.type))).toBe(false);
    const gear = equipment(d);
    for (const q of gear.filter((x) => x.energy === 'gas')) expect(q, q.label).toMatchObject({ mismatch: false });
    expect(gear.filter((x) => x.energy === 'gas')).toHaveLength(3);
    expect(gear.find((q) => q.label === 'Range')!.supply).toMatchObject({ volts: 120 });
    const cost = planCost(d);
    expect(cost.rows.some((r) => r.key.startsWith('plan.heater'))).toBe(false);
    expect(cost.excluded.map((x) => x.label)).toEqual(expect.arrayContaining(['Gas water heater', 'Gas pipe and connection']));
    expect(rules(d)).toContain('plumbing.gas');
    for (const r of ['electrical.no-circuit', 'electrical.appliance', 'electrical.energy', 'electrical.undecided']) expect(rules(d), r).not.toContain(r);
    expect(table(d, 'Plumbing plans and fixture schedule').find((r) => /water heater/i.test(r))).toMatch(/Gas, as chosen/);
  });
  it('gas chosen after the outlets were drawn for electric: said until they are laid out again', () => {
    const d = { ...as(), energy: { range: 'gas' } } as Design;
    expect(rules(d)).toContain('electrical.energy');
    expect(rules(withElectrical(d))).not.toContain('electrical.energy');
  });
  it('every connected appliance and unit is listed, with what is open', () => {
    const gear = equipment(as());
    expect(gear.map((q) => q.label)).toEqual(expect.arrayContaining(['Range', 'Dryer', 'Fridge', 'Dishwasher', 'Washer', 'Tankless water heater (wall-hung)', 'Outdoor unit (heat pump)', 'Range hood, vented outside']));
    expect(gear.filter((q) => q.label === 'Outdoor unit (heat pump)').every((q) => q.place === 'Outdoors' && q.supply?.volts === 240)).toBe(true);
    expect(table(as(), 'Equipment and its connections')).toHaveLength(gear.length);
  });
  it('is one step to undo, is saved, and a bad value is dropped with a warning', () => {
    const store = new EditorStore(structuredClone(HOME));
    store.execute(setEnergy('range', 'gas'));
    expect(store.doc.energy).toEqual({ range: 'gas' });
    const again = validateDesign(JSON.parse(JSON.stringify(store.doc)));
    expect((again as { design: Design }).design.energy).toEqual({ range: 'gas' });
    store.undo();
    expect(store.doc.energy).toBeUndefined();
    const bad = validateDesign({ ...JSON.parse(JSON.stringify(HOME)), energy: { range: 'coal', water: 'gas', x: 'gas' } });
    expect((bad as { design: Design }).design.energy).toEqual({ water: 'gas' });
  });
});
