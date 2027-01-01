/** The kind of water heater (directive of 2027-01-01, section 53): one choice, and nothing on the plans says otherwise. */
import { describe, expect, it } from 'vitest';
import { EditorStore, setEnergy, setWaterHeater } from '@contain3r/editor-core';
import { equipment, plumbingPlan, withElectrical } from '@contain3r/engine';
import { WATER_HEATERS, sampleDesign, validateDesign, type Design, type WaterHeaterKind } from '@contain3r/model/v4';
import { findings, planCost } from '../src/index.js';

const store = () => new EditorStore(sampleDesign('pinwheel-eight', new Date(0))!);
const heater = (d: Design) => equipment(d).find((q) => /^Water Heater/i.test(q.label))!;
const circuit = (d: Design) => Object.values(withElectrical(d).entities).some((e) => e.kind === 'device' && e.type === 'connection240' && /^Water heater/.test(e.circuit ?? ''));

describe('the kind of water heater', () => {
  it.each(Object.keys(WATER_HEATERS) as WaterHeaterKind[])('%s: energy, circuit, pipes, air and price follow it', (kind) => {
    const s = store();
    s.execute(setWaterHeater(kind));
    const [d, def] = [s.doc, WATER_HEATERS[kind]];
    expect(d.energy?.water ?? null).toBe(def.energy);
    expect(circuit(d)).toBe(def.energy !== 'gas');
    const q = heater(withElectrical(d));
    expect(q.air).toBe(def.air);
    for (const o of def.open) expect(q.open).toContain(o);
    expect(plumbingPlan(d).fixtures.find((f) => f.type === 'waterHeater')!.note).toContain(`${def.label}, as chosen`);
    // electric or gas is open only for a kind that does not say it
    expect(findings(withElectrical(d)).some((f) => f.rule === 'electrical.no-circuit' && /electric or gas is not chosen/.test(f.text))).toBe(def.energy === null);
    const c = planCost(d);
    const priced = c.rows.filter((r) => /^Water heater with tank|^Tankless water heater/.test(r.label)).map((r) => r.label);
    const open = c.excluded.filter((x) => /water heater/i.test(x.label));
    if (kind === 'electric-tank') expect(priced).toEqual(['Water heater with tank']);
    else if (kind === 'electric-tankless') expect(priced).toEqual(['Tankless water heater, electric']);
    else if (kind === 'heat-pump') {
      expect(c.rows.find((r) => r.key === 'plan.heaterHeatPump')!.cents).toBeGreaterThan(0);
      expect(open).toEqual([]);
    } else {
      expect(priced).toEqual([]);
      expect(open).toHaveLength(1);
    }
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.waterHeater).toBe(kind);
  });
  it('a kind without a tank where a tank is drawn is said, not redrawn', () => {
    const s = store();
    const was = JSON.stringify(s.doc.entities);
    s.execute(setWaterHeater('electric-tankless'));
    expect(JSON.stringify(s.doc.entities)).toBe(was);
    expect(heater(s.doc).open.join()).toMatch(/a tank is drawn, and one without a tank is chosen/);
  });
  it('electric or gas chosen against the kind takes the kind back; a file that contradicts itself is mended and says so', () => {
    const s = store();
    s.execute(setWaterHeater('heat-pump'));
    s.execute(setEnergy('water', 'electric'));
    expect(s.doc.waterHeater).toBe('heat-pump');
    s.execute(setEnergy('water', 'gas'));
    expect(s.doc.waterHeater).toBeUndefined();
    s.undo();
    expect(s.doc.waterHeater).toBe('heat-pump');
    const r = validateDesign({ ...JSON.parse(JSON.stringify(s.doc)), energy: { water: 'gas' } });
    expect(r.ok && [r.design.energy, r.design.waterHeater]).toEqual([{ water: 'gas' }, undefined]);
  });
});
