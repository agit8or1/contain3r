import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Design, SpaceUse } from '@contain3r/model/v4';
import { designSnapshot, inferUse, roomKind, roomMix } from '@contain3r/engine';
import { correctAll, findings } from '../src/index.js';
import { designFacts } from '../src/checks/facts.js';

/**
 * The six-box courtyard home as the owner exported it (R2, 2026-12-27): the sample as it was before
 * 2026-12-22, with a king and a queen bed standing in the open house. It was called a 1,179.1 sq ft
 * “Primary bedroom”.
 */
const load = () => JSON.parse(readFileSync(new URL('./fixtures/courtyard-r2.json', import.meta.url), 'utf8')) as Design;
const items = (...types: string[]) => types.map((type) => ({ type })) as never;

describe('what a room is', () => {
  it('one bed does not make a bedroom of a room people cook in, or of a large one they live in', () => {
    expect(roomMix(items('bedKing', 'closet'), 12e6)).toMatchObject({ beds: true, openBeds: false });
    expect(roomMix(items('bedKing', 'loveseat'), 17e6).openBeds).toBe(false); // a bedroom with a seat in it
    expect(roomMix(items('bedKing', 'stove'), 12e6).openBeds).toBe(true);
    expect(roomMix(items('bedKing', 'sofa'), 60e6).openBeds).toBe(true);
    expect(roomMix(items('bedKing'), 60e6).openBeds).toBe(false); // large, and nothing but a bed
    expect(roomMix(items('bedQueen', 'toilet'), 12e6)).toMatchObject({ bath: false, openToilet: true });
    expect(inferUse(items('bedKing', 'stove', 'sofa'), 60e6, 2200, 9000)).toBe('great');
    expect(inferUse(items('stove', 'diningTable4'), 20e6, 2200, 9000)).toBe('great');
    expect(inferUse(items('toilet', 'vanity'), 5e6, 2200, 2400)).toBe('bathroom');
  });
  it('a use a person chose comes first, whatever stands in the room', () => {
    const d = load();
    const r = designSnapshot(d).rooms.find((x) => x.name === 'Great room')!;
    const as = (use: SpaceUse) => roomKind({ ...r.room, tag: { ...r.room.tag, use } }, r.furniture);
    expect([as('bedroom'), as('kitchen'), as('unassigned')]).toEqual(['bedroom', 'kitchen', 'kitchen']);
  });
});

describe('the courtyard home of export R2', () => {
  const d = load();
  const f = designFacts(d);
  const fs = findings(d);
  it('the open house is a great room of 1,179.1 sq ft; two rooms are bedrooms', () => {
    expect(f.rooms.map((r) => [r.name, r.kind, r.sleeps])).toEqual([
      ['Great room', 'kitchen', true],
      ['Primary bedroom', 'bedroom', true],
      ['Bedroom 2', 'bedroom', true],
      ['Living room', 'living', false],
      ['Bathroom', 'bathroom', false],
    ]);
    expect(f.rooms[0]!.areaMm2 / 92903.04).toBeCloseTo(1179.1, 0);
  });
  it('says that a bed stands in the open, that the bathroom has no basin and lies across the courtyard; nothing about tables in bedrooms', () => {
    const rooms = fs.filter((x) => x.rule.startsWith('rooms.')).map((x) => x.text);
    expect(rooms).toEqual(expect.arrayContaining(['Great room: bed standing in the open.', 'Bathroom: toilet without a basin.', 'Great room: no toilet without going outdoors.']));
    expect(fs.filter((x) => /table/.test(x.text))).toEqual([]);
  });
  it('a home nobody can eat in is told once, not for each bedroom', () => {
    const none: Design = { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !(e.kind === 'furniture' && e.type.startsWith('dining')))) };
    expect(findings(none).filter((x) => /table/.test(x.text)).map((x) => x.text)).toEqual(['no table or bar to eat at in this home.']);
  });
  it('corrects what it can without touching beds or rooms, and a second run changes nothing', () => {
    const r = correctAll(d);
    const beds = (x: Design) => Object.values(x.entities).filter((e) => e.kind === 'furniture' && e.type.startsWith('bed'));
    expect(beds(r.next)).toEqual(beds(d));
    expect(r.after.filter((x) => x.severity === 'critical')).toEqual([]);
    expect(r.after.some((x) => /without going outdoors/.test(x.text))).toBe(true);
    expect(correctAll(r.next).steps).toEqual([]);
  }, 60_000);
});
