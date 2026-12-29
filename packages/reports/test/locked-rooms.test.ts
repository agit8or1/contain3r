/** A locked room stays as it is, whatever corrections and improvements would gain by it (directive 2026-12-27 part 2, sections 3.11 and 24.7). */
import { describe, expect, it } from 'vitest';
import { EditorStore, lockRoom, setSpaceTag } from '@contain3r/editor-core';
import { designSnapshot } from '@contain3r/engine';
import { sampleDesign, validateDesign, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { designFacts } from '../src/checks/facts.js';
import { countChanges, homeCounts, lockedChanges } from '../src/checks/counts.js';
import { corrections } from '../src/checks/correct.js';
import { findings } from '../src/index.js';

const start = () => structuredClone(sampleDesign('two-bedroom', new Date(0))!);
const bath = (d: Design) => designSnapshot(d).rooms.find((r) => r.use === 'bathroom')!;
const lock = (d: Design, on = true) => {
  const s = new EditorStore(d);
  const r = bath(d);
  expect(s.execute(lockRoom(r.key, r.room.tag, [...r.room.wallIds, ...r.furniture.map((e) => e.id)], on)).ok).toBe(true);
  return s;
};
const counts = (d: Design) => homeCounts(designFacts(d));

describe('a locked room', () => {
  it('is saved, keeps its things in place, and can be unlocked', () => {
    const s = lock(start());
    const r = bath(s.doc);
    expect(r.room.tag.locked).toBe(true);
    expect(r.furniture.every((e) => e.locked)).toBe(true);
    const v = validateDesign(JSON.parse(JSON.stringify(s.doc)));
    expect(v.ok && v.design.spaces[r.key]!.locked).toBe(true);
    // naming it does not unlock it
    s.execute(setSpaceTag(r.key, { ...r.room.tag, name: 'Bath' }));
    expect(s.doc.spaces[r.key]!.locked).toBe(true);
    const back = lock(s.doc, false);
    expect(bath(back.doc).room.tag.locked).toBeUndefined();
    expect(bath(back.doc).furniture.some((e) => e.locked)).toBe(false);
  });
  it('any change in or around it is a change, what happens elsewhere is not', () => {
    const d = lock(start()).doc;
    const was = counts(d);
    expect(lockedChanges(was, counts(structuredClone(d)))).toEqual([]);
    const r = bath(d);
    const moved = (id: string): Design => ({ ...d, entities: { ...d.entities, [id]: { ...(d.entities[id] as FurnitureEntity), cx: (d.entities[id] as FurnitureEntity).cx + 50 } } });
    expect(countChanges(was, counts(moved(r.furniture[0]!.id))).join()).toMatch(/is locked and would change/);
    const other = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'sofa')!;
    expect(lockedChanges(was, counts(moved(other.id)))).toEqual([]);
    const door = designFacts(d).rooms.find((q) => q.room.key === r.key)!.openings[0]!.o;
    const wider: Design = { ...d, entities: { ...d.entities, [door.id]: { ...door, widthMm: door.widthMm + 50 } } };
    expect(lockedChanges(was, counts(wider))).toHaveLength(1);
  });
  it('no correction changes it, and unlocked there is one', () => {
    const d = start();
    const r = bath(d);
    const t = r.furniture.find((e) => /^vanity/.test(e.type)) ?? r.furniture[0]!;
    const w = r.furniture.find((e) => e.id !== t.id)!;
    // one fixture pushed onto another
    d.entities[t.id] = { ...t, cx: w.cx, cy: w.cy };
    const about = (q: Design) => findings(q).find((x) => x.rule === 'items.through' && x.ids.includes(t.id))!;
    expect(corrections(d, about(d)).proposals.length).toBeGreaterThan(0);
    const s = new EditorStore(structuredClone(d));
    // the room only, its things left free: the lock of the room alone holds
    s.execute(lockRoom(r.key, r.room.tag, [], true));
    const x = corrections(s.doc, about(s.doc));
    expect(x.proposals).toEqual([]);
    expect(x.reason).toMatch(/is locked and would change/);
  });
});
