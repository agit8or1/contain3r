/** What stands inside a container moves with it (owner request 2026-12-22). */
import { describe, expect, it } from 'vitest';
import { wizardDesign, type Design, type Entity } from '@contain3r/model/v4';
import { EditorStore, alignEntities, containerContents, duplicateEntities, moveEntities, moveToLevel, rotateEntities } from '../src/index.js';

const W = 2438;
function design(): Design {
  const d = structuredClone(wizardDesign({ bedrooms: 1 }));
  d.entities = {};
  const add = (e: object) => ((d.entities as Record<string, unknown>)[(e as Entity).id] = { levelId: d.levels[0]!.id, ...e });
  add({ id: 'a', kind: 'container', spec: '40hc', cx: 0, cy: 0, rot: 0 });
  add({ id: 'b', kind: 'container', spec: '40hc', cx: 0, cy: W, rot: 0 });
  add({ id: 'bed', kind: 'furniture', type: 'bedQueen', cx: -4000, cy: 100, rot: 90 });
  add({ id: 'stove', kind: 'furniture', type: 'stove', cx: 2000, cy: W, rot: 0 });
  add({ id: 'out', kind: 'furniture', type: 'sofa', cx: 0, cy: -4000, rot: 0 });
  // a cross wall in a, its door, and the wall on the line between a and b that it meets
  add({ id: 'cross', kind: 'wall', type: 'interior', x1: -2000, y1: -W / 2, x2: -2000, y2: W / 2, thicknessMm: 102 });
  add({ id: 'shared', kind: 'wall', type: 'interior', x1: -6096, y1: W / 2, x2: -2000, y2: W / 2, thicknessMm: 102 });
  add({ id: 'door', kind: 'opening', type: 'door', hostId: 'cross', side: 'N', offsetMm: 1200, widthMm: 864, heightMm: 2032, sillMm: 0 });
  add({ id: 'deck', kind: 'outdoor', type: 'deck', cx: 0, cy: -2400, rot: 0, widthMm: 3000, depthMm: 2000 });
  return d;
}
const at = (s: EditorStore, id: string) => {
  const e = s.doc.entities[id]!;
  return e.kind === 'wall' ? [e.x1, e.y1, e.x2, e.y2] : 'cx' in e ? [e.cx, e.cy] : [];
};

describe('container contents', () => {
  it('are the furniture and inner walls, not what stands outside or in the next container', () => {
    const d = design();
    expect(containerContents(d, ['a']).sort()).toEqual(['bed', 'cross', 'shared']);
    expect(containerContents(d, ['b'])).toEqual(['stove']);
    expect(containerContents(d, ['a', 'b']).sort()).toEqual(['bed', 'cross', 'shared', 'stove']);
    expect(containerContents(d, ['bed'])).toEqual([]);
    // selected with its container: moved once
    expect(containerContents(d, ['a', 'bed']).sort()).toEqual(['cross', 'shared']);
  });

  it('move with the container in one undo step', () => {
    const s = new EditorStore(design());
    expect(s.execute(moveEntities(['a'], 1000, -5000)).ok).toBe(true);
    expect(at(s, 'bed')).toEqual([-3000, -4900]);
    expect(at(s, 'cross')).toEqual([-1000, -W / 2 - 5000, -1000, W / 2 - 5000]);
    expect(at(s, 'stove')).toEqual([2000, W]);
    expect(at(s, 'out')).toEqual([0, -4000]);
    expect(at(s, 'deck')).toEqual([0, -2400]);
    s.undo();
    expect(at(s, 'bed')).toEqual([-4000, 100]);
    expect(s.getSnapshot().canUndo).toBe(false);
  });

  it('a locked item inside stays, and a locked container takes nothing', () => {
    const d = design();
    d.entities.bed!.locked = true;
    expect(containerContents(d, ['a'])).not.toContain('bed');
    d.entities.a!.locked = true;
    expect(containerContents(d, ['a'])).toEqual([]);
  });

  it('turn with the container about its centre, and back again', () => {
    const s = new EditorStore(design());
    s.execute(rotateEntities(['a']));
    expect(at(s, 'bed')).toEqual([-100, -4000]);
    expect((s.doc.entities.bed as { rot: number }).rot).toBe(180);
    s.execute(rotateEntities(['a'], true));
    expect(at(s, 'bed')).toEqual([-4000, 100]);
  });

  it('are copied with the container, locked ones too, with the doors in its inner walls', () => {
    const d = design();
    d.entities.bed!.locked = true;
    const s = new EditorStore(d);
    const before = Object.keys(s.doc.entities);
    expect(s.execute(duplicateEntities(s.doc, ['a'], 0, -9000)).ok).toBe(true);
    const added = Object.values(s.doc.entities).filter((e) => !before.includes(e.id));
    expect(added.map((e) => e.kind).sort()).toEqual(['container', 'furniture', 'opening', 'wall', 'wall']);
    const bed = added.find((e) => e.kind === 'furniture')!;
    expect(at(s, bed.id)).toEqual([-4000, -8900]);
    expect(bed.locked).toBeUndefined();
    const door = added.find((e) => e.kind === 'opening') as { hostId: string };
    expect(added.some((e) => e.id === door.hostId && e.kind === 'wall')).toBe(true);
    // the copy is selected as the original was: the container, not its contents
    expect([...s.selection].map((id) => s.doc.entities[id]!.kind)).toEqual(['container']);
    expect(at(s, 'bed')).toEqual([-4000, 100]);
    s.undo();
    expect(Object.keys(s.doc.entities)).toEqual(before);
  });

  it('follow when containers are aligned or put on another level', () => {
    const d = design();
    d.levels.push({ id: 'up', name: 'Upper' });
    (d.entities.b as { cx: number }).cx = 500;
    (d.entities.stove as { cx: number }).cx = 2500;
    const s = new EditorStore(d);
    s.execute(alignEntities(s.doc, ['a', 'b'], 'left'));
    expect(at(s, 'stove')).toEqual([2000, W]);
    expect(at(s, 'bed')).toEqual([-4000, 100]);
    s.execute(moveToLevel(['a'], 'up'));
    for (const id of ['a', 'bed', 'cross', 'shared', 'door']) expect(s.doc.entities[id]!.levelId).toBe('up');
    expect(s.doc.entities.stove!.levelId).toBe(d.levels[0]!.id);
  });
});
