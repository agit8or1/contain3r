/** Finish choices (realistic-renderer directive §4, §9, §14): validated, undoable, saved, and never a quantity change. */
import { describe, expect, it } from 'vitest';
import { EXTERIOR_LOOKS, FINISHES, FINISH_IDS, WALL_DEFS, emptyDesign, finishesFor, parseDesignFile, serializeDesignV4, validateDesign, wizardDesign, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { computeTakeoff, computeTakeoffV2 } from '@contain3r/engine';
import { EditorStore, finishSurfacesOf, setFinish, setFinishOnAll, setSiteGround } from '../src/index.js';

function store() {
  const d = emptyDesign('finishes');
  const g = d.levels[0]!.id;
  const c: ContainerEntity = { id: 'c1', levelId: g, kind: 'container', spec: '20std', cx: 0, cy: 0, rot: 0 };
  d.entities.c1 = c;
  d.entities.w1 = { id: 'w1', levelId: g, kind: 'wall', type: Object.keys(WALL_DEFS)[0] as never, x1: -1000, y1: 0, x2: 1000, y2: 0, thicknessMm: 100 } as never;
  d.entities.f1 = { id: 'f1', levelId: g, kind: 'furniture', type: 'sofa', cx: 500, cy: 300, rot: 0 } as never;
  const v = validateDesign(d);
  if (!v.ok) throw new Error('fixture');
  return new EditorStore(v.design);
}

describe('finish catalog', () => {
  it('every surface offers finishes; every finish is valid for the surfaces it names', () => {
    for (const s of ['exterior', 'interiorWalls', 'floor', 'ceiling', 'roof', 'trim'] as const) expect(finishesFor(s).length).toBeGreaterThan(2);
    for (const id of FINISH_IDS) {
      const f = FINISHES[id];
      if (f.paintable) expect(f.color ?? '#ffffff').toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('setFinish', () => {
  it('sets, recolours and clears a container finish; one undo step each; the empty map is removed', () => {
    const s = store();
    expect(finishSurfacesOf(s.doc.entities.c1!)).toEqual(['exterior', 'interiorWalls', 'floor', 'ceiling', 'roof']);
    expect(s.execute(setFinish('c1', 'exterior', { id: 'brick' })).ok).toBe(true);
    expect((s.doc.entities.c1 as ContainerEntity).finishes).toEqual({ exterior: { id: 'brick' } });
    expect(s.execute(setFinish('c1', 'exterior', { id: 'painted-steel', color: '#AA3311' })).ok).toBe(true);
    expect((s.doc.entities.c1 as ContainerEntity).finishes!.exterior).toEqual({ id: 'painted-steel', color: '#aa3311' });
    expect(s.execute(setFinish('c1', 'exterior', null)).ok).toBe(true);
    expect((s.doc.entities.c1 as ContainerEntity).finishes).toBeUndefined();
    s.undo();
    expect((s.doc.entities.c1 as ContainerEntity).finishes!.exterior!.color).toBe('#aa3311');
    s.undo();
    s.undo();
    expect((s.doc.entities.c1 as ContainerEntity).finishes).toBeUndefined();
  });

  it('refuses unknown finishes, finishes not offered for the surface, surfaces the item lacks and bad colours', () => {
    const s = store();
    const before = JSON.stringify(s.doc);
    expect(s.execute(setFinish('c1', 'exterior', { id: 'unobtainium' as never })).ok).toBe(false);
    expect(s.execute(setFinish('c1', 'floor', { id: 'brick' })).ok).toBe(false);
    expect(s.execute(setFinish('c1', 'trim', { id: 'stainless' })).ok).toBe(false);
    expect(s.execute(setFinish('f1', 'floor', { id: 'carpet' })).ok).toBe(false);
    expect(s.execute(setFinish('c1', 'exterior', { id: 'brick', color: '#ff0000' })).ok).toBe(false);
    expect(s.execute(setFinish('c1', 'exterior', { id: 'painted-steel', color: 'red' })).ok).toBe(false);
    expect(s.execute(setFinish('nope', 'exterior', { id: 'brick' })).ok).toBe(false);
    expect(JSON.stringify(s.doc)).toBe(before);
  });

  it('round-trips through the file format; invalid finishes in a file are reported, not kept', () => {
    const s = store();
    s.execute(setFinish('c1', 'floor', { id: 'hardwood' }));
    s.execute(setFinish('w1', 'interiorWalls', { id: 'drywall-painted', color: '#ddeeff' }));
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect((back.design.entities.c1 as ContainerEntity).finishes).toEqual({ floor: { id: 'hardwood' } });
    const bad = JSON.parse(JSON.stringify(s.doc)) as Design;
    (bad.entities.c1 as unknown as { finishes: unknown }).finishes = { floor: { id: 'gold-leaf' } };
    const v = validateDesign(bad);
    // the container is kept with default finishes; the bad choice is reported
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.design.entities.c1).toBeDefined();
    expect((v.design.entities.c1 as ContainerEntity).finishes).toBeUndefined();
    expect(v.issues.some((i) => i.path === 'entities.c1.finishes')).toBe(true);
    expect(v.issues.length).toBeGreaterThan(0);
  });

  it('finishes other than the floor never change a takeoff quantity (they are drawn, not estimated)', () => {
    const s = store();
    const t1 = JSON.stringify(computeTakeoff(s.doc));
    const v1 = JSON.stringify(computeTakeoffV2(s.doc));
    for (const [surface, id] of [
      ['exterior', 'brick'],
      ['interiorWalls', 'plywood'],
      ['ceiling', 'ceiling-acoustic'],
      ['roof', 'galvanized'],
    ] as const)
      expect(s.execute(setFinish('c1', surface, { id })).ok).toBe(true);
    expect(JSON.stringify(computeTakeoff(s.doc))).toBe(t1);
    expect(JSON.stringify(computeTakeoffV2(s.doc))).toBe(v1);
  });

  it('the floor finish chooses the floor takeoff (carpet: carpet, pad and tack strip)', () => {
    const s = store();
    expect(s.execute(setFinish('c1', 'floor', { id: 'carpet' })).ok).toBe(true);
    const keys = new Set(computeTakeoffV2(s.doc).records.filter((r) => r.subject.id === 'c1').map((r) => r.itemKey));
    expect(keys.has('flooring.carpet') && keys.has('flooring.carpet-pad') && keys.has('flooring.tack-strip')).toBe(true);
    expect(keys.has('flooring.finish')).toBe(false);
  });
});

describe('site ground (§8)', () => {
  it('set, clear and undo; saved in the file; an unknown surface in a file is reported and ignored', () => {
    const s = store();
    const t = JSON.stringify(computeTakeoff(s.doc));
    expect(s.execute(setSiteGround('gravel')).ok).toBe(true);
    expect(JSON.stringify(computeTakeoff(s.doc))).toBe(t);
    expect(s.doc.site).toEqual({ ground: 'gravel' });
    expect(s.execute(setSiteGround('lava' as never)).ok).toBe(false);
    const back = parseDesignFile(serializeDesignV4(s.doc));
    expect(back.ok && back.design.site).toEqual({ ground: 'gravel' });
    expect(s.execute(setSiteGround(null)).ok).toBe(true);
    expect(s.doc.site).toBeUndefined();
    s.undo();
    expect(s.doc.site).toEqual({ ground: 'gravel' });
    const bad = { ...JSON.parse(serializeDesignV4(s.doc)), site: { ground: 'lava' } };
    const v = validateDesign(bad);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.design.site).toBeUndefined();
    expect(v.issues.some((i) => i.path === 'site')).toBe(true);
  });
});

describe('setFinishOnAll', () => {
  it('every ready-made look is valid; it goes on all containers, in one undo step', () => {
    for (const [name, look] of EXTERIOR_LOOKS) {
      const s = new EditorStore(wizardDesign({ bedrooms: 1 }));
      const before = JSON.stringify(s.doc.entities);
      expect(s.execute(setFinishOnAll('exterior', look)).ok, name).toBe(true);
      const boxes = Object.values(s.doc.entities).filter((e) => e.kind === 'container');
      expect(boxes.length).toBeGreaterThan(1);
      for (const b of boxes) expect((b as { finishes?: { exterior?: unknown } }).finishes?.exterior, name).toEqual(look);
      s.undo();
      expect(JSON.stringify(s.doc.entities)).toBe(before);
    }
  });
  it('refuses when there are no containers', () => {
    expect(new EditorStore(emptyDesign('x')).execute(setFinishOnAll('exterior', { id: 'brick' })).ok).toBe(false);
  });
});
