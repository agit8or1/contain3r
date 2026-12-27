/**
 * Golden takeoff fixtures for door types and options (D01–D10, owner request 2026-12-18).
 *
 * Worked by hand from the millimetre sizes (1 ft = 304.8 mm, 1 sf = 92,903.04 mm²), not read back
 * from the engine, then recomputed independently (docs/status/takeoff-golden-check.md).
 *
 * Sizes (catalog): door 914.4 × 2032 (3 ft × 6'-8"), pocket 762 (2'-6"), barn 914.4 (3 ft),
 * bifold 1219.2 (4 ft), French pair 1524 (5 ft); all 2032 high (h = 6.6667 ft).
 * Parameters (defaults): hinges 3 per leaf, barn leaf 2 in past each jamb and the head (fixed), weatherstrip on (exterior doors),
 * primer 1 coat, paint 2 coats, stain 1 coat, clear coat 2 coats. No waste on these lines; ea, lf
 * and sf round up, the threshold is not rounded.
 */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type DoorOptions, type OpeningType } from '@contain3r/model/v4';
import { EditorStore, addEntities, makeContainer, makeHostedOpening, makeWall, setProps } from '@contain3r/editor-core';
import { computeTakeoffV2, type TakeoffV2 } from '../src/index.js';

/** One door, on an interior wall (12 ft, 4 in) or in the S side of a 20 ft container. */
function one(type: OpeningType, host: 'wall' | 'container', door?: DoorOptions) {
  const s = new EditorStore(emptyDesign('doors-golden'));
  const lv = s.doc.levels[0]!.id;
  const h = host === 'wall' ? makeWall('interior', lv, 0, 10000, 3657.6, 10000) : makeContainer('20std', { levelId: lv, cx: 0, cy: 0 });
  s.execute(addEntities([h]));
  const o = makeHostedOpening(type, lv, h.id, 'S', host === 'wall' ? 1828.8 : 3029);
  s.execute(addEntities([o]));
  if (door) s.execute(setProps(o.id, { door }));
  return { t: computeTakeoffV2(s.doc), k: `opening:${o.id}` };
}
const find = (t: TakeoffV2, assembly: string, k: string, item: string) => t.records.find((x) => x.id === `${assembly}|${k}|${item}`);
const get = (t: TakeoffV2, assembly: string, k: string, item: string) => {
  const r = find(t, assembly, k, item);
  if (!r) throw new Error(`no record ${assembly}|${k}|${item}; have:\n${t.records.filter((x) => x.id.includes(k)).map((x) => x.id).join('\n')}`);
  return r;
};
const HW = 'opening.door.hardware';
const FIN = 'opening.door.finish';

describe('golden: door hardware by type', () => {
  it('D01 barn door 3 ft on a wall: track 2 × (3 + 2 × 2/12) = 6.6667 → 7 lf; one hanger set, one pull set; no hinges or lockset', () => {
    const { t, k } = one('barnDoor', 'wall');
    const track = get(t, HW, k, 'hardware.barn-track');
    expect(track.required).toBeCloseTo(6.6667, 4);
    expect(track.withWaste).toBe(7);
    expect(get(t, HW, k, 'hardware.barn-hangers').withWaste).toBe(1);
    expect(get(t, HW, k, 'hardware.barn-pull').withWaste).toBe(1);
    for (const item of ['hardware.hinge', 'hardware.lockset', 'hardware.door-stop', 'hardware.weatherstrip']) expect(find(t, HW, k, item)).toBeUndefined();
  });

  it('D02 barn leaf stained: 2 faces × (914.4 + 2 × 50.8) × (2032 + 50.8) mm² = 45.5556 sf; stain × 1 → 46 sf, clear × 2 = 91.1111 → 92 sf', () => {
    const { t, k } = one('barnDoor', 'wall');
    const st = get(t, FIN, k, 'stain.wood');
    expect(st.required).toBeCloseTo(45.5556, 4);
    expect(st.withWaste).toBe(46);
    const cc = get(t, FIN, k, 'finish.clear-coat');
    expect(cc.required).toBeCloseTo(91.1111, 4);
    expect(cc.withWaste).toBe(92);
    expect(find(t, FIN, k, 'paint.door')).toBeUndefined();
  });

  it('D03 pocket door 2\'-6" on a wall: one frame kit, one pull set; painted leaf 2 × 762 × 2032 mm² = 33.3333 sf → primer 34, paint × 2 = 66.6667 → 67 sf', () => {
    const { t, k } = one('pocketDoor', 'wall');
    expect(get(t, HW, k, 'hardware.pocket-frame').withWaste).toBe(1);
    expect(get(t, HW, k, 'hardware.pocket-pull').withWaste).toBe(1);
    expect(find(t, HW, k, 'hardware.hinge')).toBeUndefined();
    const pr = get(t, FIN, k, 'paint.primer-door');
    expect(pr.required).toBeCloseTo(33.3333, 4);
    expect(pr.withWaste).toBe(34);
    const pt = get(t, FIN, k, 'paint.door');
    expect(pt.required).toBeCloseTo(66.6667, 4);
    expect(pt.withWaste).toBe(67);
  });

  it('D04 bifold 4 ft: four panels = two pairs → 2 track sets, 2 knobs; a 3 ft bifold: one pair → 1 and 1', () => {
    const a = one('bifoldDoor', 'wall');
    expect(get(a.t, HW, a.k, 'hardware.bifold-track').withWaste).toBe(2);
    expect(get(a.t, HW, a.k, 'hardware.bifold-knob').withWaste).toBe(2);
    // painted leaf: 2 × 1219.2 × 2032 mm² = 53.3333 sf → paint × 2 = 106.6667 → 107 sf
    expect(get(a.t, FIN, a.k, 'paint.door').withWaste).toBe(107);
    const s = new EditorStore(emptyDesign('bifold-3'));
    const lv = s.doc.levels[0]!.id;
    const w = makeWall('interior', lv, 0, 0, 3657.6, 0);
    const o = makeHostedOpening('bifoldDoor', lv, w.id, 'S', 1828.8);
    s.execute(addEntities([w, o]));
    s.execute(setProps(o.id, { widthMm: 914.4 }));
    const t = computeTakeoffV2(s.doc);
    expect(get(t, HW, `opening:${o.id}`, 'hardware.bifold-track').withWaste).toBe(1);
  });

  it('D05 French pair 5 ft in a container (exterior): hinges 2 × 3 = 6, lockset 1, flush bolts 1, stops 2', () => {
    const { t, k } = one('frenchDoor', 'container');
    expect(get(t, HW, k, 'hardware.hinge').withWaste).toBe(6);
    expect(get(t, HW, k, 'hardware.lockset').withWaste).toBe(1);
    expect(get(t, HW, k, 'hardware.flush-bolt').withWaste).toBe(1);
    expect(get(t, HW, k, 'hardware.door-stop').withWaste).toBe(2);
  });

  it('D06 French pair exterior: weatherstrip w + 2h = 5 + 13.3333 = 18.3333 → 19 lf; threshold 5 lf (not rounded)', () => {
    const { t, k } = one('frenchDoor', 'container');
    const ws = get(t, HW, k, 'hardware.weatherstrip');
    expect(ws.required).toBeCloseTo(18.3333, 4);
    expect(ws.withWaste).toBe(19);
    expect(get(t, HW, k, 'hardware.threshold').withWaste).toBeCloseTo(5, 6);
  });

  it('D07 French pair painted: 2 × 1524 × 2032 mm² = 66.6667 sf → primer 67, paint × 2 = 133.3333 → 134 sf', () => {
    const { t, k } = one('frenchDoor', 'container');
    expect(get(t, FIN, k, 'paint.primer-door').withWaste).toBe(67);
    expect(get(t, FIN, k, 'paint.door').required).toBeCloseTo(133.3333, 4);
    expect(get(t, FIN, k, 'paint.door').withWaste).toBe(134);
  });

  it('D08 door 3 ft in a container, factory finished: weatherstrip 3 + 13.3333 = 16.3333 → 17 lf, threshold 3 lf; no on-site finishing', () => {
    const { t, k } = one('door', 'container', { finish: 'prefinished' });
    expect(get(t, HW, k, 'hardware.weatherstrip').withWaste).toBe(17);
    expect(get(t, HW, k, 'hardware.threshold').withWaste).toBeCloseTo(3, 6);
    for (const item of ['paint.primer-door', 'paint.door', 'stain.wood', 'finish.clear-coat']) expect(find(t, FIN, k, item)).toBeUndefined();
  });

  it('D09 door 3 ft on an interior wall (default stained): stain 2 × 914.4 × 2032 mm² = 40 sf → 40; no weatherstrip or threshold', () => {
    const { t, k } = one('door', 'wall');
    const st = get(t, FIN, k, 'stain.wood');
    expect(st.required).toBeCloseTo(40, 4);
    expect(st.withWaste).toBe(40);
    expect(get(t, FIN, k, 'finish.clear-coat').withWaste).toBe(80);
    expect(find(t, HW, k, 'hardware.weatherstrip')).toBeUndefined();
    expect(find(t, HW, k, 'hardware.threshold')).toBeUndefined();
  });

  it('D10 hinge side and colour change no quantity', () => {
    const a = one('door', 'wall');
    const b = one('door', 'wall', { hinge: 'end', color: '#1f2937' });
    const q = (t: TakeoffV2) => t.records.map((r) => `${r.id.split('|')[0]}|${r.id.split('|')[2]}=${r.withWaste}`).sort();
    expect(q(b.t)).toEqual(q(a.t));
  });
});
