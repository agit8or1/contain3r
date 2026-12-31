/** Rooms: one meaning of habitable, types a person chooses, and areas that add up (owner's brief of 2026-12-31, section 3). */
import { describe, expect, it } from 'vitest';
import { keepRoomTypes, setSpaceTag, type Mutation } from '@contain3r/editor-core';
import { computeTakeoffV2, designSnapshot, floorClasses, planLabels } from '@contain3r/engine';
import { ROOM_SORTS, SAMPLE_DESIGNS, sampleDesign, validateDesign, type Design, type RoomSort } from '@contain3r/model/v4';
import { codeCheck, editionFor } from '../src/checks/code.js';
import { buildPlans } from '../src/index.js';

const now = new Date(0);
const pinwheel = sampleDesign('pinwheel-eight', now)!;
const applyMutation = (d: Design, m: Mutation): Design => {
  const next = structuredClone(d);
  m.recipe(next);
  return next;
};
const parseDesign = (x: unknown) => {
  const r = validateDesign(x);
  if (!r.ok) throw new Error('not a design');
  return r;
};
const text = (d: Design, id: string) => codeCheck(d, editionFor('2027-01-05')).find((r) => r.rule.id === id)!.measured.map((m) => m.text).join('\n');

describe('room types', () => {
  it('the floor of every sample is the sum of what it counts as, and every room says its part', () => {
    for (const s of SAMPLE_DESIGNS) {
      const snap = designSnapshot(sampleDesign(s.id, now)!);
      for (const l of [...snap.levels, snap.total]) {
        expect(l.habitableMm2 + l.circulationMm2 + l.wetMm2 + l.storageMm2 + l.mechanicalMm2 + l.unknownMm2, s.id).toBeCloseTo(l.finishedMm2, -1);
        expect(l.furnishedMm2 + l.freeMm2, s.id).toBeCloseTo(l.finishedMm2, -1);
      }
      expect(snap.rooms.reduce((n, r) => n + floorClasses(r).habitable, 0), s.id).toBeCloseTo(snap.total.habitableMm2, -1);
    }
  });
  it('storage and closets are not screened as rooms to live in; a room nobody named still is', () => {
    for (const id of ['room-area', 'room-width', 'light', 'air']) {
      expect(text(pinwheel, id), id).not.toMatch(/^(Storage|Closet|Laundry|Bathroom)/m);
      expect(text(pinwheel, id), id).toMatch(/^Theater/m);
    }
    const store = designSnapshot(pinwheel).rooms.find((r) => r.name === 'Storage')!;
    const bare = { ...pinwheel, entities: Object.fromEntries(Object.entries(pinwheel.entities).filter(([k]) => !store.furniture.some((f) => f.id === k))) };
    const r = designSnapshot(bare).rooms.find((x) => x.key === store.key)!;
    if (r.use === 'unassigned') {
      expect(text(bare, 'light')).toMatch(/^Room/m);
      expect(planLabels(bare).some((l) => l.lines[0]!.endsWith('use not said'))).toBe(true);
    }
  });
  it('a way between furniture is an aisle: shown with the room beside it, and no hallway that is too narrow', () => {
    const row = codeCheck(pinwheel, editionFor('2027-01-05')).find((r) => r.rule.id === 'hall')!;
    const aisle = row.measured.find((m) => m.text.includes('Theater'))!;
    expect(aisle.text).toMatch(/past the furniture: 2'-1".*between the walls 15'/);
    expect(aisle.short).toBeUndefined();
    // the landing upstairs is a hallway: what stands in it makes it too narrow
    const landing = codeCheck(sampleDesign('demonstration-home', now)!, editionFor('2027-01-05')).find((r) => r.rule.id === 'hall')!;
    expect(landing.measured.find((m) => m.text.includes('Landing') && m.text.includes('furniture'))!.short).toBe(true);
  });
  it('a bedroom window into a closed courtyard is no proven way out', () => {
    expect(text(pinwheel, 'escape-count')).not.toMatch(/courtyard/);
    // the window of the main bedroom and the one across the end of the wing, moved to the wall at the courtyard
    const own = Object.values(pinwheel.entities).filter((e) => e.kind === 'opening' && e.hostId === 'ea' && e.type === 'window').map((e) => e.id);
    const yard = Object.values(pinwheel.entities).find((e) => e.kind === 'opening' && e.hostId === 'eb' && e.type === 'window')!;
    const entities = Object.fromEntries(Object.entries(pinwheel.entities).filter(([k]) => !own.includes(k)));
    entities['yard-window'] = { ...structuredClone(yard), id: 'yard-window', offsetMm: 12192 - 3658 - 1500 } as typeof yard;
    const t = ['offset', 'other'].map((_, i) => { const e = structuredClone(entities); if (i) (e['yard-window'] as { offsetMm: number }).offsetMm = 3658 + 1500; return text({ ...pinwheel, entities: e }, 'escape-count'); }).join('\n');
    expect(t).toMatch(/Primary bedroom: 1 window or doors to the outside, which opens into a courtyard closed by containers/);
  });
  it('halls past the furniture stay measured in a landing', () => {
    expect(text(sampleDesign('demonstration-home', now)!, 'hall')).toMatch(/past the furniture/);
  });
  it.each(Object.entries(ROOM_SORTS))('%s: what a person chose names the room, whatever stands in it, and stays in the file', (sort, t) => {
    const bed = designSnapshot(pinwheel).rooms.find((r) => r.name === 'Bedroom 3')!;
    const d = applyMutation(pinwheel, setSpaceTag(bed.key, { use: t.use, sort: sort as RoomSort }));
    const back = parseDesign(JSON.parse(JSON.stringify(d))).design;
    const r = designSnapshot(back).rooms.find((x) => x.key === bed.key)!;
    expect([r.use, r.sort, r.basis]).toEqual([t.use, sort, 'user']);
    expect(r.name.startsWith(t.label)).toBe(true);
  });
  it('a sort that does not belong to its use is dropped', () => {
    const key = designSnapshot(pinwheel).rooms[0]!.key;
    expect(parseDesign({ ...structuredClone(pinwheel), spaces: { [key]: { use: 'kitchen', sort: 'garage' } } }).design.spaces[key]).toEqual({ use: 'kitchen' });
  });
  it('kept types stay when the furniture goes', () => {
    const rooms = designSnapshot(pinwheel).rooms;
    const kept = applyMutation(pinwheel, keepRoomTypes(new Map(rooms.map((r) => [r.key, { use: r.use, ...(r.sort ? { sort: r.sort } : {}) }]))));
    const empty = { ...kept, entities: Object.fromEntries(Object.entries(kept.entities).filter(([, e]) => e.kind !== 'furniture')) };
    const after = new Map(designSnapshot(empty).rooms.map((r) => [r.key, r]));
    for (const r of rooms) expect(after.get(r.key)?.use, r.name).toBe(r.use);
  });
  it('the plans: no part of a room is “not known”, the theater is no living room, and each list names its area', () => {
    const s = buildPlans({ project: { name: 'x', revision: 1, appVersion: 't' }, at: now, doc: pinwheel, takeoff: computeTakeoffV2(pinwheel), rooms: [], parts: ['schedules', 'hvac'] }).doc.sections;
    const parts = s.find((x) => x.heading === 'Rooms over several containers')!.table!.rows.map((r) => r.map(String));
    expect(parts.flat().join(' ')).not.toMatch(/not known/i);
    expect(parts.filter((r) => /Theater/.test(r[0]!)).map((r) => r[2])).toEqual(['Theater', 'Theater']);
    const heads = s.flatMap((x) => x.table?.columns.map((c) => c.label) ?? []);
    expect(heads.filter((h) => /^(Room area|Floor area|Area)$/.test(h)).filter((h) => h !== 'Area')).toEqual([]);
  });
});
