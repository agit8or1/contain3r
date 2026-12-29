/** The name and use of a room stay with its floor when the walls around it change (directive 2026-12-27 part 2, section 5.3). */
import { describe, expect, it } from 'vitest';
import { emptyDesign, type Design, type WallEntity } from '@contain3r/model/v4';
import { detectRooms, detectSpaces } from '@contain3r/geometry';
import { EditorStore, mirrorEntities, moveEntities, rotateEntities, setSpaceTag } from '../src/index.js';

const wall = (id: string, levelId: string, x: number): WallEntity => ({ id, kind: 'wall', type: 'interior', levelId, x1: x, y1: -1219, x2: x, y2: 1219, thicknessMm: 100 }) as WallEntity;
const start = (...xs: number[]): EditorStore => {
  const d: Design = emptyDesign();
  const levelId = d.levels[0]!.id;
  d.entities.c = { id: 'c', levelId, kind: 'container', spec: '40std', cx: 0, cy: 0, rot: 0 };
  xs.forEach((x, i) => (d.entities[`w${i}`] = wall(`w${i}`, levelId, x)));
  return new EditorStore(d);
};
const rooms = (s: EditorStore) => detectRooms(s.doc, detectSpaces(s.doc)).rooms.sort((a, b) => a.bounds.minX - b.bounds.minX);
const names = (s: EditorStore) => rooms(s).map((r) => r.tag.name ?? '-');
const call = (s: EditorStore, i: number, name: string) => expect(s.execute(setSpaceTag(rooms(s)[i]!.key, { use: 'bedroom', name })).ok).toBe(true);
const run = (s: EditorStore, recipe: (d: Design) => void) => expect(s.execute({ label: 'x', recipe: recipe as never }).ok).toBe(true);

describe('names of rooms', () => {
  it('a wall beside a named room: it keeps its name, the new room has none; one undo takes both back', () => {
    const s = start(0);
    call(s, 0, 'Bedroom of Ana');
    call(s, 1, 'Study');
    run(s, (d) => void (d.entities.n = wall('n', d.levels[0]!.id, 4000)));
    expect(names(s)).toEqual(['Bedroom of Ana', 'Study', '-']);
    s.undo();
    expect(names(s)).toEqual(['Bedroom of Ana', 'Study']);
    s.redo();
    expect(names(s)).toEqual(['Bedroom of Ana', 'Study', '-']);
  });
  it('a wall replaced by another at the same place, and one taken away: the larger part gives the name', () => {
    const s = start(0, 3000);
    ['One', 'Two', 'Three'].forEach((n, i) => call(s, i, n));
    run(s, (d) => { delete d.entities.w0; d.entities.again = wall('again', d.levels[0]!.id, 0); });
    expect(names(s)).toEqual(['One', 'Two', 'Three']);
    run(s, (d) => void delete d.entities.again);
    expect(names(s)).toEqual(['One', 'Three']);
  });
  it('a home of one room divided: the larger part is still that room', () => {
    const s = start();
    call(s, 0, 'Great room');
    run(s, (d) => void (d.entities.n = wall('n', d.levels[0]!.id, 3000)));
    expect(names(s)).toEqual(['Great room', '-']);
  });
  it('names go along with a home that is moved, turned, mirrored or put on another floor', () => {
    const s = start(-2000, 3000);
    ['One', 'Two', 'Three'].forEach((n, i) => call(s, i, n));
    const all = ['c', 'w0', 'w1'];
    // each room is told by its size: 4 m, 5 m and 3 m of a box of 12
    const sizes = () => Object.fromEntries(rooms(s).map((r) => [r.tag.name ?? '-', Math.round(r.areaMm2 / 1e4)]));
    const was = sizes();
    expect(new Set(Object.values(was)).size).toBe(3);
    for (const m of [mirrorEntities(all), mirrorEntities(all, true), rotateEntities(all), rotateEntities(all, true), moveEntities(all, 5000, 0)]) {
      expect(s.execute(m).ok).toBe(true);
      expect(sizes(), m.label).toEqual(was);
    }
    run(s, (d) => { d.levels.push({ ...d.levels[0]!, id: 'up', name: 'Upper' }); for (const id of all) d.entities[id]!.levelId = 'up'; });
    expect(sizes()).toEqual(was);
  });
  it('a name given by hand in the same step is not replaced, and a drag keeps names too', () => {
    const s = start(0);
    call(s, 0, 'One');
    s.begin('Move');
    s.preview((d) => { const w = d.entities.w0 as WallEntity; w.x1 += 500; w.x2 += 500; });
    s.commit();
    expect(names(s)[0]).toBe('One');
    run(s, (d) => void (d.entities.f = { id: 'f', kind: 'furniture', type: 'sofa', levelId: d.levels[0]!.id, cx: 0, cy: 0, rot: 0 }));
    expect(names(s)[0]).toBe('One');
  });
});
