import { describe, expect, it } from 'vitest';
import { DEVICE_DEFS, SAMPLE_DESIGNS, emptyDesign, sampleDesign, wizardDesign, type Design, type DeviceEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, facing, furnitureRect, openingHost, openingPlacement } from '@contain3r/geometry';
import { circuits, electricalMaterials, hvacPlan, hvacSummary, isHvac, loadInputs, outsideRuns, withElectrical, withHvac } from '../src/index.js';

const units = (d: Design) => Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && isHvac(e));
const full = (d: Design) => withHvac(withElectrical(d));

describe('HVAC layout', () => {
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: every room people use is served, outdoor units stand clear outside, runs are measured', (id) => {
    const d = full(sampleDesign(id)!);
    const p = hvacPlan(d);
    expect(p.unserved.map((r) => `${r.levelId} ${Math.round(r.areaMm2 / 1e6)}`)).toEqual([]);
    expect(p.unvented.filter((v) => v.what === 'bathroom')).toEqual([]);
    const us = units(d);
    const boxes = Object.values(d.entities).filter((e) => e.kind === 'container');
    for (const u of us.filter((x) => x.type === 'heatPump')) {
      const f = facing(u.rot);
      const [w, , deep] = DEVICE_DEFS.heatPump.size;
      expect(u.levelId).toBe(d.levels[0]!.id);
      for (const c of boxes) if (c.levelId === u.levelId) for (const s of [-w / 2, 0, w / 2]) for (const n of [0, deep, deep + 800]) {
        const q = { x: u.cx + f.x * n + f.y * s, y: u.cy + f.y * n + f.x * s };
        expect(containsPt(containerRect(c), q), `${u.id} in or against ${c.id}`).toBe(false);
      }
      for (const o of Object.values(d.entities)) {
        if (o.kind === 'opening' && o.levelId === u.levelId) {
          const at = openingPlacement(o, openingHost(d, o));
          if (at && Math.abs(at.normal.x - f.x) + Math.abs(at.normal.y - f.y) < 0.1) expect(Math.hypot(at.center.x - u.cx, at.center.y - u.cy), `${u.id} before ${o.id}`).toBeGreaterThan(o.widthMm / 2 + w / 2);
        }
        if (o.kind === 'outdoor' && o.levelId === u.levelId && !o.type.startsWith('roof')) expect(containsPt(entityRect(d, o)!, { x: u.cx + f.x * 170, y: u.cy + f.y * 170 }), `${u.id} on ${o.type}`).toBe(false);
      }
    }
    // indoor units clear of windows, doors, tall furniture and each other
    const heads = us.filter((x) => x.type === 'miniSplit');
    for (const h of heads) {
      const f = facing(h.rot);
      for (const o of Object.values(d.entities)) {
        if (o.kind === 'opening' && o.levelId === h.levelId) {
          const at = openingPlacement(o, openingHost(d, o));
          if (at && Math.abs(at.dir.x * f.x + at.dir.y * f.y) < 0.1 && Math.abs((at.center.x - h.cx) * f.x + (at.center.y - h.cy) * f.y) < 250) expect(Math.abs((at.center.x - h.cx) * f.y - (at.center.y - h.cy) * f.x), `${h.id} over ${o.id}`).toBeGreaterThan(o.widthMm / 2 + 400);
        }
        if (o.kind === 'furniture' && o.levelId === h.levelId && /closet|pantry/.test(o.type)) expect(containsPt(furnitureRect(o), { x: h.cx + f.x * 110, y: h.cy + f.y * 110 }), `${h.id} in ${o.id}`).toBe(false);
      }
    }
    expect(p.units.filter((u) => u.type === 'miniSplit' && !u.outdoor)).toEqual([]);
    for (const r of p.runs) expect(Number.isFinite(r.lengthMm) && r.pts.length > 1).toBe(true);
    if (heads.length) expect(circuits(d).some((c) => c.name.startsWith('Heat pump') && c.poles === 2)).toBe(true);
    expect(electricalMaterials(d).some((m) => /mini-split|heat pump/i.test(m.label))).toBe(false);
  });
  it('is repeatable, replaces its own units only, and leaves the electrical layout alone', () => {
    const d = full(wizardDesign({}));
    expect(withHvac(d)).toEqual(d);
    expect(units(withElectrical(d))).toEqual(units(d));
    const one = units(d).find((e) => e.type === 'miniSplit')!;
    const mine = { ...one, id: 'mine', cx: one.cx + (facing(one.rot).x ? 0 : 200), cy: one.cy + (facing(one.rot).x ? 200 : 0) } as DeviceEntity;
    delete mine.auto;
    const { [one.id]: _gone, ...rest } = d.entities;
    void _gone;
    const again = withHvac({ ...d, entities: { ...rest, mine } });
    expect(again.entities.mine).toEqual(mine);
    expect(units(again).filter((e) => e.type === 'miniSplit')).toHaveLength(units(d).filter((e) => e.type === 'miniSplit').length);
  });
  it('an air handler in the design: grilles and ducts to it instead of ductless units', () => {
    const d = sampleDesign('demonstration-home')!;
    const wh = Object.values(d.entities).find((e) => e.kind === 'furniture')!;
    if (wh.kind !== 'furniture') throw new Error('none');
    d.entities.ahu = { ...wh, id: 'ahu', type: 'hvac' };
    const p = hvacPlan(withHvac(d));
    expect(p.central).toBe(true);
    expect(p.units.some((u) => u.type === 'miniSplit')).toBe(false);
    expect(p.unserved).toEqual([]);
    expect(p.totals.map((t) => t.system)).toEqual(expect.arrayContaining(['lineset', 'supply', 'return']));
  });
  it('an outside wall is what no other container touches; an empty design is fine', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    const box = (id: string, cy: number) => ({ id, levelId: L, kind: 'container' as const, spec: '40std' as const, cx: 0, cy, rot: 0 as const });
    d.entities.a = box('a', 0);
    d.entities.b = box('b', 2438);
    expect(outsideRuns(d, L).filter((r) => r.horiz)).toHaveLength(2);
    expect(outsideRuns(d, L).filter((r) => !r.horiz)).toHaveLength(4);
    expect(units(withHvac(emptyDesign()))).toEqual([]);
    expect(hvacPlan(emptyDesign()).units).toEqual([]);
  });
  it.each(SAMPLE_DESIGNS.map((s) => [s.id] as const))('%s: exhaust and condensate end on an outside wall, every room is served or named as not, ids are by place', (id) => {
    const d = full(sampleDesign(id)!);
    const p = hvacPlan(d);
    for (const e of p.ends) {
      const on = outsideRuns(d, e.levelId).some((w) => Math.abs((w.horiz ? e.at.y : e.at.x) - w.at) < 1 && (w.horiz ? e.at.x : e.at.y) >= w.from && (w.horiz ? e.at.x : e.at.y) <= w.to);
      expect(on, `${e.mark} ${e.what}`).toBe(true);
    }
    for (const u of p.units) if (['exhaustFan', 'rangeHood', 'dryer'].includes(u.type)) expect(p.ends.filter((e) => e.mark === u.mark && e.what === 'exhaust'), u.mark).toHaveLength(1);
    for (const u of p.units) if (u.type === 'miniSplit') expect(p.ends.filter((e) => e.mark === u.mark && e.what === 'condensate'), u.mark).toHaveLength(1);
    const keys = [...p.zones, ...p.indirect].map((z) => `${z.room.levelId} ${z.room.key}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const u of units(d)) expect(u.id).toMatch(/^hvac-[a-zA-Z]+-/);
  });
  it('says only what is there: a dryer vent is no heating, cooling or ventilation', () => {
    const d = wizardDesign({});
    const p = hvacPlan(d);
    expect(p.units.some((u) => u.type === 'miniSplit' || u.type === 'heatPump')).toBe(false);
    const text = hvacSummary(p).join(' ');
    expect(text).toMatch(/No heating or cooling equipment/);
    expect(text).not.toMatch(/ductless|air handler/i);
    expect(hvacSummary(hvacPlan(full(d))).join(' ')).toMatch(/ductless/);
  });
  it('gives the measures for a load calculation and no load', () => {
    const d = full(wizardDesign({}));
    const l = loadInputs(d);
    expect(l.length).toBeGreaterThan(2);
    for (const r of l) expect(r.areaMm2 > 0 && r.ceilingMm > 1800, r.name).toBe(true);
    expect(l.some((r) => Object.values(r.outsideOpenings).some((a) => a > 0))).toBe(true);
    expect(Object.keys(l[0]!).some((k) => /btu|load|watt/i.test(k))).toBe(false);
  });
});
