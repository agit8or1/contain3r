/**
 * One area, one figure (owner's directive of 2026-12-31, sections 12 and 24): a deck or patio has the same size in the
 * area table, both takeoffs and the estimate, and floor is only called served where something serves it.
 */
import { describe, expect, it } from 'vitest';
import { AIR_STATES, computeTakeoff, computeTakeoffV2, designSnapshot, hvacPlan, servedFloor, withElectrical, withHvac } from '@contain3r/engine';
import { EditorStore, setSpaceTag } from '@contain3r/editor-core';
import { outdoorFloor } from '@contain3r/geometry';
import { validateDesign, type RoomAir, OUTDOOR_DEFS, SAMPLE_DESIGNS, sampleDesign, type Design, type DeviceEntity, type OutdoorEntity } from '@contain3r/model/v4';
import { planCost } from '../src/costs.js';

const homes = SAMPLE_DESIGNS.map((x) => [x.id, x.build()] as const);
const SF = 92903.04;
const patios = (d: Design) => Object.values(d.entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === 'patio');

describe('decks and patios have one size', () => {
  it.each(homes)('%s', (_, d) => {
    const v1 = computeTakeoff(d).lines;
    const v2 = computeTakeoffV2(d);
    for (const type of ['deck', 'patio', 'porch'] as const) {
      const es = Object.values(d.entities).filter((e): e is OutdoorEntity => e.kind === 'outdoor' && e.type === type);
      if (!es.length || OUTDOOR_DEFS[type].unit === 'ea') continue;
      const sf = es.reduce((n, e) => n + outdoorFloor(d, e).areaMm2, 0) / SF;
      expect(v1.find((l) => l.key === `outdoor.${type}`)!.quantity, type).toBeCloseTo(sf, 6);
    }
    const yard = designSnapshot(d).total.patioMm2 / SF;
    const slab = v2.records.filter((r) => r.itemKey === 'concrete.vapor-retarder' && es2(d).has(r.sources[0]?.entityId ?? '')).reduce((n, r) => n + (r.required ?? 0), 0);
    if (patios(d).length === 1) {
      expect(slab).toBeCloseTo(yard, 4);
      const row = planCost(d).rows.find((r) => r.key === 'outdoor.patio');
      if (row) expect(row.quantity).toBeCloseTo(yard, 4);
    }
  });
  const es2 = (d: Design) => new Set(patios(d).map((e) => e.id));

  it('a patio that fills the courtyard is as large as the courtyard', () => {
    const { total } = designSnapshot(sampleDesign('pinwheel-eight-b', new Date(0))!);
    expect(total.patioMm2).toBe(total.courtyardMm2);
  });
  it('an edge 5 mm from a wall is on it, one 6 mm away stays, and one beside no wall is not moved', () => {
    const d = sampleDesign('pinwheel-eight-b', new Date(0))!;
    const [p] = patios(d);
    const base = outdoorFloor(d, p!);
    const moved = (by: number) => outdoorFloor(d, { ...p!, widthMm: base.rect.maxX - base.rect.minX - 2 * by, cx: (base.rect.minX + base.rect.maxX) / 2, depthMm: base.rect.maxY - base.rect.minY, cy: (base.rect.minY + base.rect.maxY) / 2 });
    expect(moved(5).areaMm2).toBe(base.areaMm2);
    expect(moved(6).areaMm2).toBeLessThan(base.areaMm2);
    const alone: Design = { ...d, entities: { [p!.id]: p! } };
    expect(outdoorFloor(alone, p!).areaMm2).toBe(p!.widthMm * p!.depthMm);
  });
  it('what containers stand on is not counted as patio', () => {
    const d = sampleDesign('pinwheel-eight-b', new Date(0))!;
    const [p] = patios(d);
    const wide = { ...p!, widthMm: p!.widthMm + 2000 };
    expect(outdoorFloor({ ...d, entities: { ...d.entities, [p!.id]: wide } }, wide).areaMm2).toBe(designSnapshot(d).total.courtyardMm2);
  });
});

describe('floor that is served, and floor that is only inside the shell', () => {
  it.each(homes)('%s: the states add up to the finished floor, without and with units', (_, d) => {
    for (const x of [d, withHvac(d)]) {
      const f = servedFloor(x);
      const { total } = designSnapshot(x);
      expect(AIR_STATES.reduce((n, k) => n + f.total[k], 0)).toBeCloseTo(total.finishedMm2, 0);
      expect(f.thermalMm2).toBeCloseTo(total.thermalMm2, 0);
      for (const l of total.levelId ? [] : x.levels) expect(f.byLevel.has(l.id)).toBe(true);
    }
  });
  it('nothing is called served before a unit is drawn', () => {
    const d = sampleDesign('pinwheel-eight-b', new Date(0))!;
    const f = servedFloor({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => e.kind !== 'device')) });
    expect(f.total.undecided).toBeCloseTo(designSnapshot(d).total.finishedMm2, 0);
    expect(planCost(d).servedSf).toBe(0);
  });
  it('Pinwheel B: the five rooms without a unit are not counted as served', () => {
    const d = withHvac(sampleDesign('pinwheel-eight-b', new Date(0))!);
    const f = servedFloor(d);
    expect(f.rooms.filter((r) => r.state === 'unserved').map((r) => r.room.name).sort()).toEqual(['Bathroom 1', 'Bathroom 2', 'Half bathroom', 'Laundry', 'Storage']);
    expect(f.total.unserved).toBeGreaterThan(20 * 1e6);
    expect(f.total.direct).toBeLessThan(designSnapshot(d).total.finishedMm2);
    expect(planCost(d).servedSf).toBeCloseTo(f.total.direct / SF, 6);
  });
  it('a room without a unit: what was decided is said, never concluded, and a fan has to be drawn for exhaust', () => {
    const s = new EditorStore(withElectrical(withHvac(sampleDesign('pinwheel-eight-b', new Date(0))!)));
    const room = (name: string) => servedFloor(s.doc).rooms.find((r) => r.room.name === name)!;
    const say = (name: string, air: RoomAir) => s.execute(setSpaceTag(room(name).room.room.key, { ...room(name).room.room.tag, air }));
    const shell = servedFloor(s.doc).thermalMm2;
    say('Bathroom 1', 'exhaust');
    say('Laundry', 'transfer');
    say('Storage', 'none');
    expect(['Bathroom 1', 'Laundry', 'Storage', 'Half bathroom'].map((n) => room(n).state)).toEqual(['exhaust', 'transfer', 'unheated', 'unserved']);
    // a decision moves no wall of the insulated shell
    expect(servedFloor(s.doc).thermalMm2).toBeCloseTo(shell, 0);
    const fans = Object.values(s.doc.entities).filter((e) => e.kind === 'device' && e.type === 'exhaustFan').map((e) => e.id);
    const fanless = { ...s.doc, entities: Object.fromEntries(Object.entries(s.doc.entities).filter(([id]) => !fans.includes(id))) };
    expect(servedFloor(fanless).rooms.find((r) => r.room.name === 'Bathroom 1')!.state).toBe('unserved');
    const r = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(r.ok && r.design.spaces).toEqual(s.doc.spaces);
  });
  it('a room meant to get its air from the next one gets no unit laid out, and is no open point', () => {
    const s = new EditorStore(sampleDesign('pinwheel-eight-b', new Date(0))!);
    const study = designSnapshot(s.doc).rooms.find((r) => r.name === 'Study')!.room;
    const units = () => hvacPlan(withHvac(s.doc));
    expect(units().zones.some((z) => z.name === 'Study')).toBe(true);
    s.execute(setSpaceTag(study.key, { ...study.tag, air: 'transfer' }));
    expect(units().zones.some((z) => z.name === 'Study')).toBe(false);
    expect(units().unserved).toEqual([]);
  });
  it('a return grille serves a room indirectly; a container marked unheated stays apart', () => {
    const d = withHvac(sampleDesign('pinwheel-eight-b', new Date(0))!);
    const bath = servedFloor(d).rooms.find((r) => r.room.name === 'Bathroom 1')!.room;
    const grille = { ...Object.values(d.entities).find((e): e is DeviceEntity => e.kind === 'device' && e.type === 'miniSplit')!, id: 'rg1', type: 'returnGrille', levelId: bath.levelId, cx: bath.room.labelAt.x, cy: bath.room.labelAt.y } as DeviceEntity;
    const x: Design = { ...d, entities: { ...d.entities, rg1: grille } };
    expect(servedFloor(x).rooms.find((r) => r.room.name === 'Bathroom 1')!.state).toBe('indirect');
    const box = Object.values(d.entities).find((e) => e.kind === 'container')!;
    const cold: Design = { ...d, insulation: { ...d.insulation!, unconditioned: [box.id] } };
    const f = servedFloor(cold);
    expect(f.total.unheated).toBeGreaterThan(0);
    expect(f.thermalMm2).toBeLessThan(designSnapshot(cold).total.finishedMm2);
  });
});
