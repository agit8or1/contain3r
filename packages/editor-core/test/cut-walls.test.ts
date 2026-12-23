import { describe, expect, it } from 'vitest';
import { OPENING_DEFS, emptyDesign, resolveDoor, validateDesign, type ContainerEntity, type Design, type Entity } from '@contain3r/model/v4';
import { containerRect, interiorHeightMm, interiorRect } from '@contain3r/geometry';
import { interiorSize, computeTakeoffV2 } from '@contain3r/engine';
import { EditorStore, addEntities, cutWallSection, makeContainer, makeDevice, makeHostedOpening, makeWall, setProps } from '../src/index.js';

function setup(...make: ((L: string) => Entity)[]) {
  const st = new EditorStore(emptyDesign());
  const es = make.map((f) => f(st.activeLevelId));
  if (es.length) expect(st.execute(addEntities(es)).ok).toBe(true);
  return { st, es, L: st.activeLevelId };
}
const box = (cx: number, cy: number) => (L: string) => makeContainer('40std', { levelId: L, cx, cy });
const of = <K extends Entity['kind']>(d: Design, k: K) => Object.values(d.entities).filter((e): e is Extract<Entity, { kind: K }> => e.kind === k);
const W = containerRect({ spec: '40std', cx: 0, cy: 0, rot: 0 } as ContainerEntity);
const depth = W.maxY - W.minY;

describe('cut a section out of a wall', () => {
  it('interior wall: the middle goes, two walls stay, their doors stay where they are', () => {
    const { st, es, L } = setup((l) => makeWall('interior', l, 0, 0, 6000, 0));
    const w = es[0]!.id;
    st.execute(addEntities([makeHostedOpening('door', L, w, 'N', 1000), makeHostedOpening('door', L, w, 'N', 5000)]));
    const out = {} as { widthMm: number };
    expect(st.execute(cutWallSection({ hostId: w, side: 'N', fromMm: 3500, toMm: 2000 }, out)).ok).toBe(true);
    expect(out.widthMm).toBe(1500);
    expect(of(st.doc, 'wall').map((x) => [x.x1, x.x2]).sort()).toEqual([[0, 2000], [3500, 6000]]);
    const at = of(st.doc, 'opening').map((o) => (st.doc.entities[o.hostId!] as { x1: number }).x1 + (o as { offsetMm: number }).offsetMm).sort();
    expect(at).toEqual([1000, 5000]);
    expect(validateDesign(JSON.parse(JSON.stringify(st.doc))).ok).toBe(true);
    st.undo();
    expect(of(st.doc, 'wall')).toHaveLength(1);
    expect((st.doc.entities[w] as { x2: number }).x2).toBe(6000);
  });
  it('interior wall: from an end shortens it and moves its doors; the whole wall goes with what is on it', () => {
    const { st, es, L } = setup((l) => makeWall('interior', l, 0, 0, 6000, 0));
    const w = es[0]!.id;
    st.execute(addEntities([makeHostedOpening('door', L, w, 'N', 5000), { ...makeDevice('switch', { levelId: L, cx: 4000, cy: 70 }) }]));
    expect(st.execute(cutWallSection({ hostId: w, side: 'N', fromMm: 40, toMm: 2000 })).ok).toBe(true);
    expect(st.doc.entities[w]).toMatchObject({ x1: 2000, x2: 6000 });
    expect((of(st.doc, 'opening')[0] as { offsetMm: number }).offsetMm).toBe(3000);
    expect(of(st.doc, 'device')).toHaveLength(1);
    const out = {} as { openings: number; devices: number };
    expect(st.execute(cutWallSection({ hostId: w, side: 'N', fromMm: 0, toMm: 4000 }, out)).ok).toBe(true);
    expect(Object.keys(st.doc.entities)).toHaveLength(0);
    expect(out).toMatchObject({ openings: 1, devices: 1 });
  });
  it('refuses to cut through part of a door, and changes nothing', () => {
    const { st, es, L } = setup((l) => makeWall('interior', l, 0, 0, 6000, 0));
    st.execute(addEntities([makeHostedOpening('door', L, es[0]!.id, 'N', 3000)]));
    const before = st.doc;
    const r = st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 3000, toMm: 5000 }));
    expect(r.ok).toBe(false);
    expect(st.doc).toBe(before);
  });
  it.each(['N', 'S', 'E', 'W'] as const)('outside steel wall, side %s: a cut-out, floor to ceiling, between the corner posts', (side) => {
    const { st, es } = setup(box(0, 0));
    expect(st.execute(cutWallSection({ hostId: es[0]!.id, side, fromMm: 0, toMm: 99999 })).ok).toBe(true);
    const c = st.doc.entities[es[0]!.id] as ContainerEntity;
    const [o] = of(st.doc, 'opening');
    const ir = interiorRect(c);
    expect(o).toMatchObject({ type: 'cutout', side, sillMm: 0, heightMm: interiorHeightMm(c) });
    expect(o!.widthMm).toBeCloseTo(side === 'N' || side === 'S' ? ir.maxX - ir.minX : ir.maxY - ir.minY, 3);
  });
  it('a second cut beside the first makes one wider cut-out', () => {
    const { st, es } = setup(box(0, 0));
    st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 2000, toMm: 4000 }));
    st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 3500, toMm: 5000 }));
    expect(of(st.doc, 'opening')).toHaveLength(1);
    expect(of(st.doc, 'opening')[0]).toMatchObject({ widthMm: 3000, offsetMm: 3500 });
  });
  it.each([0, 1])('shared steel wall, from either side: through both walls, once (%i)', (i) => {
    const { st, es, L } = setup(box(0, 0), box(0, depth));
    const c = es[i]! as ContainerEntity;
    st.execute(addEntities([makeHostedOpening('door', L, c.id, i ? 'N' : 'S', 5000)]));
    const cut = (a: number, b: number) => st.execute(cutWallSection({ hostId: c.id, side: i ? 'N' : 'S', fromMm: a, toMm: b }));
    expect(cut(4000, 6000).ok).toBe(true);
    expect(of(st.doc, 'opening')).toHaveLength(0);
    const [j] = of(st.doc, 'join');
    expect(j!.removal).toMatchObject({ widthMm: 2000, sillMm: 0 });
    expect(cut(5500, 8000).ok).toBe(true);
    expect(of(st.doc, 'join')).toHaveLength(1);
    expect(of(st.doc, 'join')[0]!.removal!.widthMm).toBe(4000);
    // both walls' steel, counted once each
    const t = computeTakeoffV2(st.doc);
    const sf = t.records.filter((r) => r.itemKey === 'container.panel-removed').reduce((s, r) => s + (r.required ?? 0), 0);
    expect(sf).toBeCloseTo((2 * 4000 * interiorHeightMm(c)) / 92903.04, 1);
  });
  it('a wall partly shared: through both where shared, open where not', () => {
    const { st, es } = setup(box(0, 0), box(6000, depth));
    expect(st.execute(cutWallSection({ hostId: es[0]!.id, side: 'S', fromMm: 0, toMm: 99999 })).ok).toBe(true);
    expect(of(st.doc, 'join')).toHaveLength(1);
    expect(of(st.doc, 'opening')).toHaveLength(1);
  });
  it('locked walls and tiny sections are refused', () => {
    const { st, es } = setup(box(0, 0));
    expect(st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 2000, toMm: 2050 })).ok).toBe(false);
    st.execute(setProps(es[0]!.id, { locked: true }));
    expect(st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 2000, toMm: 4000 })).ok).toBe(false);
  });
  it('a cut-out is no door: no leaf, unit or hardware; steel, frame and edges are counted', () => {
    const { st, es } = setup(box(0, 0));
    st.execute(cutWallSection({ hostId: es[0]!.id, side: 'N', fromMm: 2000, toMm: 4000 }));
    const o = of(st.doc, 'opening')[0]!;
    expect(resolveDoor(o)).toBeNull();
    expect(st.execute(setProps(o.id, { door: { style: 'flush' } })).ok).toBe(false);
    const keys = computeTakeoffV2(st.doc).records.filter((r) => r.subject.id === o.id).map((r) => r.itemKey);
    expect(keys).toEqual(expect.arrayContaining(['container.panel-removed', 'steel.opening-frame', 'trim.casing']));
    expect(keys.filter((k) => /^(opening|hardware|paint|stain|flashing)\./.test(k))).toEqual([]);
    expect(OPENING_DEFS.cutout.kind).toBe('door');
  });
  it('the heights used are the takeoff’s', () => {
    for (const spec of ['40std', '20std', '40hc'] as const) {
      const c = makeContainer(spec, { levelId: 'l', cx: 0, cy: 0 }) as ContainerEntity;
      expect(interiorHeightMm(c)).toBe(interiorSize(c).H);
    }
  });
});
