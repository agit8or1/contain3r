/** Storage containers and a secure room, joined to the home or set apart (owner request 2026-12-29). */
import { describe, expect, it } from 'vitest';
import { deviceDef, emptyDesign, sampleDesign, validateDesign, wizardDesign, type Design, type DeviceEntity, type OpeningEntity } from '@contain3r/model/v4';
import { EditorStore } from '@contain3r/editor-core';
import { containerRect, entityRect, intersectionArea, sharedFace } from '@contain3r/geometry';
import { applyCorrection } from '../src/checks/correct-all.js';
import { designFacts } from '../src/checks/facts.js';
import { finishHome } from '../src/checks/generate.js';
import { newlyFound, ruleCounts } from '../src/checks/no-worse.js';
import { outdoorsOnly, roomsIndoors } from '../src/checks/plan.js';
import { isStorageRoom } from '../src/checks/storage-room.js';
import { placingStorage, type StorageWish } from '../src/checks/storage-unit.js';

const NOW = new Date(0);
const run = <T,>(g: Generator<string, T>): T => {
  for (;;) {
    const s = g.next();
    if (s.done) return s.value;
  }
};
const home = finishHome(wizardDesign({}, NOW)).design;
const boxes = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container');
const added = (d: Design) => boxes(d).filter((e) => !home.entities[e.id]);

const WISHES: StorageWish[] = (['storage', 'safe'] as const).flatMap((use) => ([20, 40] as const).flatMap((lengthFt) => (['joined', 'separate'] as const).map((place) => ({ use, lengthFt, place }))));

describe.each(WISHES)('$use, $lengthFt ft, $place', (wish) => {
  const { places, why } = run(placingStorage(home, wish));
  it('has a place, and every place causes nothing new', () => {
    expect(why).toBeUndefined();
    expect(places.length).toBeGreaterThan(0);
    const before = ruleCounts(home);
    for (const p of places) {
      expect(newlyFound(before, p.next).map((x) => x.text), p.label).toEqual([]);
      expect(validateDesign(JSON.parse(JSON.stringify(p.next))).issues, p.label).toEqual([]);
    }
  });
  it('is one container of that length that overlaps nothing, with one door and no window', () => {
    for (const { next, label } of places) {
      const [c, ...more] = added(next);
      expect(more).toEqual([]);
      if (c?.kind !== 'container') throw new Error('no container');
      expect(c.spec).toBe(`${wish.lengthFt}hc`);
      for (const e of Object.values(home.entities)) if (e.kind === 'container' || e.kind === 'outdoor') expect(intersectionArea(entityRect(home, e)!, containerRect(c)), label).toBeLessThan(2000);
      const its = Object.values(next.entities).filter((e): e is OpeningEntity => e.kind === 'opening' && e.hostId === c.id);
      expect(its.map((o) => o.type)).toEqual(['door']);
      const touching = boxes(home).filter((b) => b.kind === 'container' && sharedFace(containerRect(b), containerRect(c)));
      expect(touching.length > 0, label).toBe(wish.place === 'joined');
    }
  });
  it('holds what it is for, and is reached as asked', () => {
    for (const { next, label } of places) {
      const f = designFacts(next);
      const room = f.rooms.find((r) => isStorageRoom(r))!;
      const types = room.furniture.map((e) => e.type);
      expect(types.includes('gunSafe'), label).toBe(wish.use === 'safe');
      expect(types.filter((t) => t === 'storageShelves').length).toBeGreaterThan(0);
      const group = roomsIndoors(f).find((g) => g.includes(room))!;
      expect(group.length > 1, label).toBe(wish.place === 'joined');
      if (wish.place === 'separate') expect(outdoorsOnly(f).apart.flat()).not.toContain(room);
      // never through a bedroom or a bathroom
      for (const o of room.openings) for (const q of [o.a, o.b]) if (q && q !== room.room) expect(['bedroom', 'bathroom']).not.toContain(f.rooms.find((r) => r.room === q)!.kind);
    }
  });
});

describe('storage containers', () => {
  it('nothing to place it beside is said', () => {
    expect(run(placingStorage(emptyDesign(), WISHES[0]!)).why).toContain('place a container first');
  });
  it('its name and use come along when the change is applied', () => {
    const p = run(placingStorage(home, { use: 'safe', lengthFt: 20, place: 'separate' }, true)).places[0]!;
    const d = structuredClone(home);
    applyCorrection(home, p.next, p.label).recipe(d);
    expect(d.spaces).toEqual(p.next.spaces);
    expect(Object.values(d.spaces).map((x) => x.name)).toContain('Secure room');
  });
  it('room names and wishes survive a trial, its undo and a second trial', () => {
    const key = designFacts(home).rooms[0]!.room.key;
    const named: Design = { ...structuredClone(home), spaces: { ...home.spaces, [key]: { use: 'living', name: 'Our own name' } } };
    const s = new EditorStore(structuredClone(named));
    const start = structuredClone(s.doc);
    const attempt = (use: StorageWish['use']) => {
      const base = s.doc;
      const p = run(placingStorage(base, { use, lengthFt: 20, place: 'separate' }, true)).places[0]!;
      expect(s.startTrial()).toBe(true);
      expect(s.execute(applyCorrection(base, p.next, p.label)).ok).toBe(true);
      expect(s.doc.spaces).toEqual(p.next.spaces);
      expect(s.doc.spaces[key]!.name).toBe('Our own name');
      expect(s.doc.intent).toEqual(p.next.intent);
    };
    const asBefore = () => {
      expect(s.doc.spaces).toEqual(start.spaces);
      expect(s.doc.entities).toEqual(start.entities);
      expect(s.doc.intent).toEqual(start.intent);
    };
    attempt('storage');
    s.cancelTrial();
    asBefore();
    attempt('storage');
    s.applyTrial();
    const kept = structuredClone(s.doc.spaces);
    expect(s.undo()).toBe(true);
    asBefore();
    expect(s.redo()).toBe(true);
    expect(s.doc.spaces).toEqual(kept);
    s.undo();
    attempt('safe');
    s.applyTrial();
    expect(Object.values(s.doc.spaces).map((x) => x.name)).toEqual(expect.arrayContaining(['Our own name', 'Secure room']));
  });
  it('a new home is made with them, and has nothing left to correct', () => {
    const r = finishHome(wizardDesign({}, NOW), { electrical: true, hvac: true, units: [{ use: 'storage', lengthFt: 20, place: 'separate' }, { use: 'safe', lengthFt: 20, place: 'joined' }] });
    expect(boxes(r.design).length).toBe(boxes(home).length + 2);
    // no more than the home without them has: the water heater’s energy is for the owner to choose
    const plain = finishHome(wizardDesign({}, NOW), { electrical: true, hvac: true });
    expect(r.left.map((x) => x.rule)).toEqual(plain.left.map((x) => x.rule));
    expect(r.corrected.join()).toContain('joined');
  });
  it('without a wish the home is as it was', () => {
    expect(finishHome(wizardDesign({}, NOW), { electrical: true, hvac: true, units: [] }).design.entities).toEqual(home.entities);
  });
});

describe('what is locked at the wall of the home', () => {
  const wish: StorageWish = { use: 'storage', lengthFt: 20, place: 'joined' };
  const devices = (d: Design) => Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device');
  const finished = finishHome(sampleDesign('four-bedroom-ranch', NOW)!, { electrical: true, hvac: true, space: false }).design;
  const lockedTo = (test: (e: DeviceEntity) => boolean): Design => {
    const d = structuredClone(finished);
    for (const e of devices(d)) if (test(e)) e.locked = true;
    return d;
  };
  const kept = (d: Design) => {
    const r = run(placingStorage(d, wish));
    for (const p of r.places) for (const e of devices(d)) if (e.locked) expect(p.next.entities[e.id], p.label).toEqual(e);
    return r;
  };
  it('unlocked, an outlet and an indoor unit move aside, and both are named', () => {
    const { places } = run(placingStorage(finished, wish));
    expect(places[0]!.label).toMatch(/moved aside for the door: one outlet or switch and one indoor unit for heating and cooling with its lines$/);
    const moved = devices(finished).filter((e) => JSON.stringify(places[0]!.next.entities[e.id]) !== JSON.stringify(e)).map((e) => e.type);
    expect(moved.sort()).toEqual(['miniSplit', 'outlet']);
  });
  it('a locked outlet stays, and is named where nothing else is left', () => {
    const { places, why } = kept(lockedTo((e) => deviceDef(e.type).group === 'outlet'));
    if (!places.length) expect(why).toMatch(/Something locked is in the way of a door: .*outlet/);
  });
  it('a locked indoor unit stays, and is named where nothing else is left', () => {
    const { places, why } = kept(lockedTo((e) => e.type === 'miniSplit'));
    if (!places.length) expect(why).toMatch(/Something locked is in the way of a door: .*mini-split/);
  });
  it('with all of them locked there is no place, and the reason says so', () => {
    const { places, why } = kept(lockedTo(() => true));
    expect(places).toEqual([]);
    expect(why).toMatch(/Something locked is in the way of a door: .*outlet.*Unlock it/);
  });
});
