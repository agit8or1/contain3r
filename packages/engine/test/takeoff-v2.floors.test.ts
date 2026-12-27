/**
 * Golden fixtures: floor systems by floor finish, room floors and the bathroom deduction
 * (MATERIAL-ESTIMATING.md §11). Values are worked by hand from millimetres (1 ft = 304.8 mm,
 * 1 sf = 92,903.04 mm²), not read back from the engine.
 *
 *   20' std interior 5898 × 2352 mm (typical, unverified)
 *   floor A = 13,872,096 mm² = 149.3180 sf;  interior perimeter 2 × (5898 + 2352) = 16,500 mm = 54.1339 ft
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, validateDesign } from '@contain3r/model/v4';
import { EditorStore, addEntities, makeContainer, makeWall, setFinish, setSpaceTag, setTakeoffAssembly } from '@contain3r/editor-core';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { computeTakeoffV2, type QuantityRecord, type TakeoffV2 } from '../src/index.js';

function box20() {
  const s = new EditorStore(emptyDesign('floors'));
  const lv = s.doc.levels[0]!.id;
  const c = makeContainer('20std', { levelId: lv, cx: 0, cy: 0 });
  s.execute(addEntities([c]));
  return { s, lv, c, k: `container:${c.id}` };
}
const recs = (t: TakeoffV2, subject: string) => t.records.filter((r) => r.subject.kind + ':' + r.subject.id === subject);
function one(t: TakeoffV2, subject: string, item: string): QuantityRecord {
  const r = recs(t, subject).filter((x) => x.itemKey === item);
  if (r.length !== 1) throw new Error(`${r.length} records of ${item} for ${subject}; have ${recs(t, subject).map((x) => x.itemKey).join(', ')}`);
  return r[0]!;
}
const items = (t: TakeoffV2, subject: string) => new Set(recs(t, subject).map((r) => r.itemKey));

describe('golden: floor systems by floor finish (20 ft standard)', () => {
  it('F01 no floor chosen: the generic floor as before (149.32 × 1.10 → 165 sf; underlayment × 1.05 → 157 sf)', () => {
    const { s, k } = box20();
    const t = computeTakeoffV2(s.doc);
    expect(one(t, k, 'flooring.finish').withWaste).toBe(165);
    expect(one(t, k, 'flooring.underlayment').withWaste).toBe(157);
  });

  it('F02 vinyl plank: 149.32 × 1.10 = 164.25 → 165 sf; no separate underlayment by default', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'vinyl-plank' }));
    const t = computeTakeoffV2(s.doc);
    const r = one(t, k, 'flooring.vinyl-plank');
    expect(r.required).toBeCloseTo(149.318, 3);
    expect(r.withWaste).toBe(165);
    expect(r.assembly.id).toBe('container.floor.vinyl-plank');
    expect(items(t, k).has('flooring.underlayment')).toBe(false);
    expect(items(t, k).has('flooring.finish')).toBe(false);
  });

  it('F03 laminate: 165 sf and foam underlayment 149.32 × 1.05 = 156.78 → 157 sf', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'laminate' }));
    const t = computeTakeoffV2(s.doc);
    expect(one(t, k, 'flooring.laminate').withWaste).toBe(165);
    expect(one(t, k, 'flooring.underlayment').withWaste).toBe(157);
  });

  it('F04 porcelain tile: tile 165 sf, thin-set and grout over 149.32 → 150 sf, backer × 1.10 → 165 sf', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'tile-porcelain' }));
    const t = computeTakeoffV2(s.doc);
    expect(one(t, k, 'tile.floor-porcelain').withWaste).toBe(165);
    expect(one(t, k, 'tile.thinset').withWaste).toBe(150);
    expect(one(t, k, 'tile.grout').withWaste).toBe(150);
    expect(one(t, k, 'tile.backer-board').withWaste).toBe(165);
  });

  it('F05 carpet: carpet 165 sf, pad 157 sf, tack strip on the perimeter 54.13 → 55 lf', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'carpet' }));
    const t = computeTakeoffV2(s.doc);
    expect(one(t, k, 'flooring.carpet').withWaste).toBe(165);
    expect(one(t, k, 'flooring.carpet-pad').withWaste).toBe(157);
    const ts = one(t, k, 'flooring.tack-strip');
    expect(ts.required).toBeCloseTo(54.1339, 3);
    expect(ts.withWaste).toBe(55);
  });

  it('F06 plywood kept and sealed: 2 coats × 149.32 = 298.64 sf of coverage', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'plywood' }));
    const t = computeTakeoffV2(s.doc);
    expect(one(t, k, 'coating.floor-sealer').required).toBeCloseTo(298.636, 2);
  });

  it('F07 a finish with no floor system (gravel) keeps the generic floor', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'gravel' }));
    expect(one(computeTakeoffV2(s.doc), k, 'flooring.finish').withWaste).toBe(165);
  });

  it('F08 an item setting for the floor slot still wins over the finish', () => {
    const { s, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'carpet' }));
    expect(s.execute(setTakeoffAssembly('container.floor', 'none', c.id)).ok).toBe(true);
    expect(recs(computeTakeoffV2(s.doc), k).some((r) => r.itemKey.startsWith('flooring.'))).toBe(false);
  });
});

describe('golden: room floors and bathrooms come off the container floor', () => {
  it('F09 a bathroom container: tile in the room, nothing left on the container floor', () => {
    const { s, c, k } = box20();
    s.execute(setSpaceTag(c.id, { use: 'bathroom' }));
    const t = computeTakeoffV2(s.doc);
    expect(one(t, `room:${c.id}`, 'tile.floor').withWaste).toBe(165);
    // 149.318 − 149.318 = 0 sf: no flooring on the container
    expect(recs(t, k).filter((r) => r.itemKey === 'flooring.finish').every((r) => r.withWaste === 0)).toBe(true);
  });

  it('F10 a bathroom with its own floor (vinyl): no floor tile; thin-set and backer on the walls only', () => {
    const { s, c } = box20();
    s.execute(setSpaceTag(c.id, { use: 'bathroom', floor: { id: 'vinyl-plank' } }));
    const t = computeTakeoffV2(s.doc);
    const rk = `room:${c.id}`;
    expect(items(t, rk).has('tile.floor')).toBe(false);
    expect(one(t, rk, 'flooring.vinyl-plank').withWaste).toBe(165);
    // walls only: P × 4 ft = 54.1339 × 4 = 216.54 sf; backer × 1.10 = 238.19 → 239 sf
    expect(one(t, rk, 'tile.thinset').required).toBeCloseTo(216.5354, 3);
    expect(one(t, rk, 'tile.backer-board').withWaste).toBe(239);
  });

  it('F11 a wall splits the container; the left room is carpeted, the rest keeps vinyl', () => {
    // wall at x = 0, 100 mm thick: the left room runs x −2949 … −50 = 2899 × 2352 mm
    //   = 6,818,448 mm² = 73.3932 sf → carpet × 1.10 = 80.73 → 81 sf; perimeter 2 × (2899 + 2352) = 34.455 ft → 35 lf
    // container floor: 13,872,096 − 6,818,448 = 7,053,648 mm² = 75.9248 sf → vinyl × 1.10 = 83.52 → 84 sf
    const { s, lv, c, k } = box20();
    s.execute(setFinish(c.id, 'floor', { id: 'vinyl-plank' }));
    s.execute(addEntities([{ ...makeWall('interior', lv, 0, -1176, 0, 1176), thicknessMm: 100 } as never]));
    const left = detectRooms(s.doc, detectSpaces(s.doc)).rooms.find((r) => r.bounds.maxX < 0)!;
    expect(left.areaMm2).toBeCloseTo(6_818_448, 0);
    expect(left.floorByContainer[c.id]).toBeCloseTo(6_818_448, 0);
    s.execute(setSpaceTag(left.key, { use: 'bedroom', floor: { id: 'carpet' } }));
    const t = computeTakeoffV2(s.doc);
    const rk = `room:${left.key}`;
    const cp = one(t, rk, 'flooring.carpet');
    expect(cp.required).toBeCloseTo(73.3932, 3);
    expect(cp.withWaste).toBe(81);
    expect(one(t, rk, 'flooring.tack-strip').withWaste).toBe(35);
    const v = one(t, k, 'flooring.vinyl-plank');
    expect(v.required).toBeCloseTo(75.9248, 3);
    expect(v.withWaste).toBe(84);
    expect(v.inputs.floor!.from).toMatch(/with its own floor \(bedroom\)/);
  });

  it('F12 room floors survive a save: the file keeps them; a non-floor finish in a file is dropped', () => {
    const { s, c } = box20();
    s.execute(setSpaceTag(c.id, { use: 'living', floor: { id: 'hardwood' } }));
    expect(s.doc.spaces[c.id]).toEqual({ use: 'living', floor: { id: 'hardwood' } });
    expect(s.execute(setSpaceTag(c.id, { use: 'living', floor: { id: 'brick' as never } })).ok).toBe(false);
    const v = validateDesign(JSON.parse(JSON.stringify({ ...s.doc, spaces: { a: { use: 'living', floor: { id: 'hardwood' } }, b: { use: 'living', floor: { id: 'brick' } } } })));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.design.spaces.a).toEqual({ use: 'living', floor: { id: 'hardwood' } });
    expect(v.design.spaces.b).toEqual({ use: 'living' });
    expect(v.issues.some((i) => i.path === 'spaces.b.floor')).toBe(true);
  });
});
