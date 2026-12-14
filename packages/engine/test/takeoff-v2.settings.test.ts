/**
 * T1 settings: project overrides, reset, slot choice (project and per item), 'none', custom
 * assemblies (valid and invalid), missing specifications as gaps, and incremental behaviour.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, parseDesignFile, serializeDesignV4, type Assembly } from '@contain3r/model/v4';
import {
  EditorStore,
  addEntities,
  deleteCustomAssembly,
  makeContainer,
  putCustomAssembly,
  resetTakeoffParams,
  setTakeoffAssembly,
  setTakeoffParam,
} from '@contain3r/editor-core';
import { ASSEMBLIES, TakeoffV2Engine, computeTakeoffV2, validateAssembly, type TakeoffV2 } from '../src/index.js';

function box() {
  const s = new EditorStore(emptyDesign('settings'));
  const c = makeContainer('20std', { levelId: s.doc.levels[0]!.id, cx: 0, cy: 0 });
  s.execute(addEntities([c]));
  return { s, c, k: `container:${c.id}` };
}
const find = (t: TakeoffV2, id: string) => t.records.find((r) => r.id === id);

describe('takeoff settings', () => {
  it('a missing specification is a gap naming the setting; entering it produces the quantity', () => {
    const { s, k } = box();
    let r = find(computeTakeoffV2(s.doc), `container.exterior|${k}|coating.exterior`)!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/Missing specification: Wall corrugation surface factor/);
    expect(r.formula).toBe('skinWalls*corrugationFactor*coats');
    s.execute(setTakeoffParam('container.exterior', 'corrugationFactor', 1.2));
    r = find(computeTakeoffV2(s.doc), `container.exterior|${k}|coating.exterior`)!;
    expect(r.gap).toBeUndefined();
    expect(r.required).toBeCloseTo(r.inputs.skinWalls!.value * 1.2 * r.inputs.coats!.value, 6);
    expect(r.inputs.corrugationFactor!.from).toMatch(/design override/);
  });

  it('overrides are saved in the file, reset individually and all at once', () => {
    const { s, k } = box();
    s.execute(setTakeoffParam('container.interior-finish', 'waste_drywall', 0.2));
    s.execute(setTakeoffParam('container.interior-finish', 'furringSpacing_in', 16));
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.takeoff?.overrides?.['container.interior-finish']).toEqual({ waste_drywall: 0.2, furringSpacing_in: 16 });
    expect(find(computeTakeoffV2(s.doc), `container.interior-finish|${k}|drywall.gypsum-board`)!.withWaste).toBe(Math.ceil(574.3256 * 1.2));
    s.execute(setTakeoffParam('container.interior-finish', 'waste_drywall', null));
    expect(s.doc.takeoff?.overrides?.['container.interior-finish']).toEqual({ furringSpacing_in: 16 });
    s.execute(resetTakeoffParams('container.interior-finish'));
    expect(s.doc.takeoff).toBeUndefined();
    expect(find(computeTakeoffV2(s.doc), `container.interior-finish|${k}|drywall.gypsum-board`)!.withWaste).toBe(632);
    expect(s.execute(setTakeoffParam('container.interior-finish', 'waste_drywall', -1)).ok).toBe(false);
  });

  it('project slot choice, per-item choice and "none"', () => {
    const { s, c, k } = box();
    s.execute(setTakeoffAssembly('container.interior', 'container.interior-rigid-board'));
    let t = computeTakeoffV2(s.doc);
    expect(t.records.some((r) => r.assembly.id === 'container.interior-rigid-board' && r.subject.id === c.id)).toBe(true);
    expect(t.records.some((r) => r.assembly.id === 'container.interior-finish')).toBe(false);
    s.execute(setTakeoffAssembly('container.interior', 'container.interior-finish', c.id));
    t = computeTakeoffV2(s.doc);
    expect(find(t, `container.interior-finish|${k}|drywall.gypsum-board`)).toBeDefined();
    s.execute(setTakeoffAssembly('container.floor', 'none', c.id));
    t = computeTakeoffV2(s.doc);
    expect(t.records.some((r) => r.slot === 'container.floor')).toBe(false);
    s.execute(setTakeoffAssembly('container.floor', null, c.id));
    expect(computeTakeoffV2(s.doc).records.some((r) => r.slot === 'container.floor')).toBe(true);
  });

  it('custom assemblies: validated, used, versioned, deleted (references return to default)', () => {
    const { s, k } = box();
    const base = ASSEMBLIES.containerFloor;
    const a: Assembly = {
      ...structuredClone(base),
      id: 'custom.floor-lvp',
      label: 'LVP floating floor',
      version: 1,
      params: { ...structuredClone(base.params), extra: { value: 0.02, unit: 'fraction', label: 'Extra', source: 'owner' } },
      lines: [{ item: 'flooring.finish', label: 'LVP', unit: 'sf', formula: 'floor*(1+extra)', rounding: 'ceil', confidence: 'measured', trade: 'flooring', csi: '09 65 00' }],
      custom: { createdAt: '2026-12-14T00:00:00Z' },
    };
    expect(validateAssembly(a)).toEqual([]);
    s.execute(putCustomAssembly(a));
    s.execute(setTakeoffAssembly('container.floor', a.id));
    let r = find(computeTakeoffV2(s.doc), `custom.floor-lvp|${k}|flooring.finish`)!;
    expect(r.required).toBeCloseTo(149.318 * 1.02, 3);
    expect(r.assembly).toEqual({ id: 'custom.floor-lvp', version: 1, custom: true });
    s.execute(putCustomAssembly({ ...a, lines: [{ ...a.lines[0]!, formula: 'floor' }] }));
    r = find(computeTakeoffV2(s.doc), `custom.floor-lvp|${k}|flooring.finish`)!;
    expect(r.assembly.version).toBe(2);
    expect(r.required).toBeCloseTo(149.318, 3);
    s.execute(deleteCustomAssembly(a.id));
    expect(s.doc.takeoff).toBeUndefined();
    expect(find(computeTakeoffV2(s.doc), `container.floor|${k}|flooring.finish`)).toBeDefined();
  });

  it('an invalid custom assembly (unknown fact, other unit) becomes one gap record, not a wrong quantity', () => {
    const bad: Assembly = {
      ...structuredClone(ASSEMBLIES.containerFloor),
      id: 'custom.bad',
      label: 'Bad',
      lines: [{ item: 'flooring.finish', label: 'x', unit: 'lf', formula: 'floorArea*2', rounding: 'ceil', confidence: 'measured', trade: 'flooring', csi: '' }],
      custom: { createdAt: '2026-12-14T00:00:00Z' },
    };
    const errs = validateAssembly(bad);
    expect(errs.some((e) => /floorArea/.test(e))).toBe(true);
    expect(errs.some((e) => /measured in sf/.test(e))).toBe(true);
    const { s, k } = box();
    // a design file edited by hand can contain it; the engine must not trust it
    s.execute(putCustomAssembly({ ...bad, lines: [{ ...bad.lines[0]!, unit: 'sf', formula: 'floor' }] }));
    const doc = { ...s.doc, takeoff: { ...s.doc.takeoff, custom: { 'custom.bad': bad }, slots: { 'container.floor': 'custom.bad' } } };
    const r = find(computeTakeoffV2(doc), `custom.bad|${k}|assembly.invalid`)!;
    expect(r.required).toBeNull();
    expect(r.gap).toMatch(/floorArea/);
  });

  it('changing one assembly setting recomputes only subjects using that assembly', () => {
    const { s } = box();
    const lv = s.doc.levels[0]!.id;
    s.execute(addEntities([makeContainer('40hc', { levelId: lv, cx: 0, cy: 10000 })]));
    const eng = new TakeoffV2Engine();
    eng.update(s.doc, 1);
    s.execute(setTakeoffParam('container.floor', 'waste_flooring', 0.2));
    const t = eng.update(s.doc, 2);
    expect(t.recomputed.length).toBe(2);
    expect(t.changed.every((id) => id.startsWith('container.floor|'))).toBe(true);
    expect(t).toEqual({ ...computeTakeoffV2(s.doc, 2), records: t.records, changed: t.changed, recomputed: t.recomputed });
  });
});
