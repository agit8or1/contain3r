/** Phase 3 model and command additions: openings on interior walls, stairs, wall and polar snapping, blocked openings. */
import { describe, expect, it } from 'vitest';
import { emptyDesign, serializeDesignV4, parseDesignFile, stairRisers, validateDesign, type Design, type HostedOpening } from '@contain3r/model/v4';
import { SpatialIndex, entityRect, nearestWall, openingPlacement, polar, snapMove, snapWallPoint } from '@contain3r/geometry';
import { designWarnings } from '@contain3r/engine';
import { EditorStore, addEntities, deleteEntities, duplicateEntities, makeContainer, makeHostedOpening, makeOutdoor, makeWall, placeOpeningRecipe, setProps } from '../src/index.js';

function store() {
  const s = new EditorStore(emptyDesign());
  return { s, L: s.doc.levels[0]!.id };
}

describe('openings on interior walls', () => {
  it('attach to a wall, clamp to it, follow it, and go with it when it is deleted or duplicated', () => {
    const { s, L } = store();
    const w = makeWall('interior', L, 0, 0, 4000, 0);
    expect(s.execute(addEntities([w])).ok).toBe(true);
    const o = makeHostedOpening('door', L, w.id, 'E', 9000) as HostedOpening; // E on a wall becomes N; offset clamps
    expect(s.execute(addEntities([o])).ok).toBe(true);
    let got = s.doc.entities[o.id] as HostedOpening;
    expect(got.side).toBe('N');
    expect(got.offsetMm).toBeCloseTo(4000 - got.widthMm / 2, 9);
    // shortening the wall re-clamps the door
    expect(s.execute(setProps(w.id, { x2: 2000 })).ok).toBe(true);
    got = s.doc.entities[o.id] as HostedOpening;
    expect(got.offsetMm).toBeCloseTo(2000 - got.widthMm / 2, 9);
    // the door's plan position follows the wall
    const p = openingPlacement(got, s.doc.entities[w.id] as never)!;
    expect(p.center.y).toBe(0);
    expect(p.normal).toEqual({ x: 0, y: -1 }); // N = left of start→end on screen (+y down)
    expect(s.execute(setProps(o.id, { side: 'S' })).ok).toBe(true);
    expect(openingPlacement(s.doc.entities[o.id] as HostedOpening, s.doc.entities[w.id] as never)!.normal.y).toBe(1);
    expect(s.execute(setProps(o.id, { side: 'W' })).ok).toBe(false); // walls have two faces
    // duplicate the wall: its door is copied onto the copy
    expect(s.execute(duplicateEntities(s.doc, [w.id], 0, 3000)).ok).toBe(true);
    const copies = Object.values(s.doc.entities).filter((e) => e.kind === 'opening');
    expect(copies).toHaveLength(2);
    // deleting the wall deletes its door
    expect(s.execute(deleteEntities([w.id])).ok).toBe(true);
    expect(s.doc.entities[o.id]).toBeUndefined();
  });
  it('can be slid onto a wall from a container side (and back)', () => {
    const { s, L } = store();
    const c = makeContainer('20std', { levelId: L, cx: 0, cy: 0 });
    const w = makeWall('interior', L, 0, 5000, 3000, 5000);
    const o = makeHostedOpening('door', L, c.id, 'N', 1000);
    s.execute(addEntities([c, w, o]));
    s.begin('Move opening');
    s.preview(placeOpeningRecipe(o.id, w.id, 'S', 1500));
    s.commit();
    expect((s.doc.entities[o.id] as HostedOpening).hostId).toBe(w.id);
    s.undo();
    expect((s.doc.entities[o.id] as HostedOpening).hostId).toBe(c.id);
  });
  it('validation keeps openings on walls, maps E/W to N/S and drops openings on missing hosts', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    d.entities.w = { id: 'w', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: 0, x2: 0, y2: 3000, thicknessMm: 100 };
    d.entities.o = { id: 'o', levelId: L, kind: 'opening', type: 'door', hostId: 'w', side: 'W', offsetMm: 99999, widthMm: 900, heightMm: 2000, sillMm: 0 };
    d.entities.x = { id: 'x', levelId: L, kind: 'opening', type: 'door', hostId: 'nope', side: 'N', offsetMm: 0, widthMm: 900, heightMm: 2000, sillMm: 0 };
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const o = r.design.entities.o as HostedOpening;
    expect([o.side, o.offsetMm]).toEqual(['S', 2550]);
    expect(r.design.entities.x).toBeUndefined();
    // and survives a save/open round trip
    const back = parseDesignFile(serializeDesignV4(r.design));
    expect(back.ok && back.design.entities.o).toEqual(o);
  });
  it('nearestWall picks an interior wall when it is closer than any container side, on the pointer side', () => {
    const d = emptyDesign();
    const L = d.levels[0]!.id;
    d.entities.c = { id: 'c', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.w = { id: 'w', levelId: L, kind: 'wall', type: 'interior', x1: 0, y1: -1176, x2: 0, y2: 1176, thicknessMm: 100 };
    const i = new SpatialIndex();
    i.rebuild(d);
    const a = nearestWall({ x: 80, y: 300 }, d, i, L, 900, 1200)!;
    expect([a.hostId, a.side]).toEqual(['w', 'N']); // x1→x2 runs down the screen (+y); its left-hand face is +x
    expect(nearestWall({ x: -80, y: 300 }, d, i, L, 900, 1200)!.side).toBe('S');
    expect(nearestWall({ x: 3000, y: -1200 }, d, i, L, 900, 1200)!.hostId).toBe('c');
    // its bounds are indexed (hit testing, marquee)
    const o = makeHostedOpening('door', L, 'w', 'N', 1000);
    d.entities[o.id] = o;
    i.rebuild(d);
    expect(i.get(o.id)).toBeDefined();
    expect(entityRect(d, o)).not.toBeNull();
  });
});

describe('stairs', () => {
  it('risers: drawing default from the floor height, or the user value; riser and going follow', () => {
    const def = stairRisers({ rot: 0, widthMm: 1000, depthMm: 3600 }, 2896);
    expect(def).toMatchObject({ risers: 16, userSet: false, runMm: 3600 });
    expect(def.riserMm).toBeCloseTo(181, 0);
    expect(def.goingMm).toBe(225);
    const user = stairRisers({ rot: 0, widthMm: 1000, depthMm: 3600, risers: 15 }, 2896);
    expect(user.userSet).toBe(true);
    expect(user.riserMm).toBeCloseTo(2896 / 15, 9);
  });
  it('setProps validates risers and only on stairs', () => {
    const { s, L } = store();
    const st = makeOutdoor('stairs', { levelId: L, cx: 0, cy: 0 });
    const dk = makeOutdoor('deck', { levelId: L, cx: 9000, cy: 0 });
    s.execute(addEntities([st, dk]));
    expect(s.execute(setProps(st.id, { risers: 14 })).ok).toBe(true);
    expect(s.execute(setProps(st.id, { risers: 1 })).ok).toBe(false);
    expect(s.execute(setProps(st.id, { risers: 2.5 })).ok).toBe(false);
    expect(s.execute(setProps(dk.id, { risers: 10 })).ok).toBe(false);
    expect((s.doc.entities[st.id] as { risers?: number }).risers).toBe(14);
    const r = validateDesign(JSON.parse(serializeDesignV4(s.doc)));
    expect(r.ok && (r.design.entities[st.id] as { risers?: number }).risers).toBe(14);
  });
});

describe('snapping additions', () => {
  it('polar snap rounds to 15° steps and keeps exact axes', () => {
    expect(polar(1000, 3)).toEqual({ x: expect.closeTo(1000.0045, 3), y: 0 });
    const p = polar(1000, 560); // ~29.25° → 30°
    expect(Math.atan2(p.y, p.x) * (180 / Math.PI)).toBeCloseTo(30, 9);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(Math.hypot(1000, 560), 6);
    expect(polar(0, 0)).toEqual({ x: 0, y: 0 });
  });
  it('snapped moves are exact (no float residue)', () => {
    const r = snapMove([{ minX: -6096, minY: 0, maxX: 6096, maxY: 2438 }], 1e-7 + 0.3, 0, [], { tolerance: 10, grid: 152.4, objectSnap: true });
    expect(r.dx).toBe(0);
  });
  it('wall ends snap to wall ends, container inner corners, wall lines and inner faces, else the grid', () => {
    const d: Design = emptyDesign();
    const L = d.levels[0]!.id;
    d.entities.c = { id: 'c', levelId: L, kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 };
    d.entities.w = { id: 'w', levelId: L, kind: 'wall', type: 'interior', x1: 1000, y1: -1176, x2: 1000, y2: 1176, thicknessMm: 100 };
    const i = new SpatialIndex();
    i.rebuild(d);
    const o = { tolerance: 50, grid: 152.4, objectSnap: true };
    expect(snapWallPoint({ x: 1010, y: 1170 }, d, i, L, o)).toEqual({ p: { x: 1000, y: 1176 }, snapped: 'wall-end' });
    expect(snapWallPoint({ x: -6000, y: -1170 }, d, i, L, o)).toEqual({ p: { x: -6016, y: -1176 }, snapped: 'inner-corner' });
    expect(snapWallPoint({ x: 1020, y: 300 }, d, i, L, o)).toEqual({ p: { x: 1000, y: 304.8 }, snapped: 'on-wall' });
    expect(snapWallPoint({ x: 3000, y: 1160 }, d, i, L, o)).toEqual({ p: { x: 3048, y: 1176 }, snapped: 'inner-face' });
    expect(snapWallPoint({ x: 3000, y: 400 }, d, i, L, o).snapped).toBe('grid');
    // the wall being edited does not snap to itself
    expect(snapWallPoint({ x: 1010, y: 1170 }, d, i, L, o, 'w').snapped).not.toBe('wall-end');
  });
});

describe('blocked openings', () => {
  it('a door in a wall another container shares is an interior passage (info); a free side is not reported', () => {
    // directive 2026-12-18 §2: the takeoff cuts both walls, so it is no longer "blocked"
    const { s, L } = store();
    const a = makeContainer('40hc', { levelId: L, cx: 0, cy: 0 });
    const b = makeContainer('40hc', { levelId: L, cx: 0, cy: 2438 });
    const shared = makeHostedOpening('door', L, a.id, 'S', 3000);
    const free = makeHostedOpening('door', L, a.id, 'N', 3000);
    s.execute(addEntities([a, b, shared, free]));
    const i = new SpatialIndex();
    i.rebuild(s.doc);
    const w = designWarnings(s.doc, i);
    expect(w.filter((x) => x.code === 'opening-blocked')).toEqual([]);
    const p = w.filter((x) => x.code === 'opening-shared-wall');
    expect(p.map((x) => [x.ids, x.severity])).toEqual([[[shared.id, a.id, b.id], 'info']]);
  });

  it('a door that another container covers over less than half its width is still blocked', () => {
    const { s, L } = store();
    const a = makeContainer('40hc', { levelId: L, cx: 0, cy: 0 });
    const blocked = makeHostedOpening('door', L, a.id, 'S', 3000);
    s.execute(addEntities([a, blocked]));
    const p = openingPlacement(blocked as never, s.doc.entities[a.id] as never)!;
    // a 20 ft box whose end sits 100 mm past the door's far jamb (towards its middle less than half)
    const hi = Math.max(p.a.x, p.b.x);
    const lo = Math.min(p.a.x, p.b.x);
    const c = makeContainer('20std', { levelId: L, cx: hi - 100 + 3029, cy: 2438 });
    s.execute(addEntities([c]));
    const i = new SpatialIndex();
    i.rebuild(s.doc);
    expect(hi - lo).toBeGreaterThan(200);
    const w = designWarnings(s.doc, i).filter((x) => x.code === 'opening-blocked');
    expect(w.map((x) => x.ids)).toEqual([[blocked.id, a.id, c.id]]);
  });
});
