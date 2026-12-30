import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLE_DESIGNS, sampleDesign, validateDesign, type Design, type SpaceUse } from '@contain3r/model/v4';
import { designSnapshot, inferUse, roomKind, roomMix } from '@contain3r/engine';
import { correctAll, corrections, findings } from '../src/index.js';
import { homeCounts } from '../src/checks/counts.js';
import { designFacts } from '../src/checks/facts.js';
import { drawnBefore } from './drawn-before.js';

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
    // a counter in an office or shop is no kitchen; alone it is
    expect(inferUse(items('counter', 'desk', 'bookshelf'), 20e6, 2200, 9000)).toBe('office');
    expect(inferUse(items('counter'), 20e6, 2200, 9000)).toBe('kitchen');
  });
  it('a use a person chose comes first, whatever stands in the room', () => {
    const d = load();
    const r = designSnapshot(d).rooms.find((x) => x.name === 'Great room')!;
    const as = (use: SpaceUse) => roomKind({ ...r.room, tag: { ...r.room.tag, use } }, r.furniture);
    expect([as('bedroom'), as('kitchen'), as('unassigned')]).toEqual(['bedroom', 'kitchen', 'kitchen']);
  });
});

describe('uses only a person can say', () => {
  const d0 = sampleDesign('two-bedroom')!;
  const bed = designSnapshot(d0).rooms.find((r) => r.use === 'bedroom' || r.furniture.some((f) => /^bed/.test(f.type)))!;
  const as = (use: SpaceUse): Design => ({ ...d0, spaces: { ...d0.spaces, [bed.key]: { use } } });
  it('a guest bedroom is a bedroom in every check and count, with its own name', () => {
    const [a, b] = [as('bedroom'), as('guest')];
    expect(designSnapshot(b).rooms.find((r) => r.key === bed.key)!.name).toMatch(/^Guest bedroom/);
    expect(homeCounts(designFacts(b))).toEqual(homeCounts(designFacts(a)));
    expect(findings(b).map((x) => x.rule).sort()).toEqual(findings(a).map((x) => x.rule).sort());
  });
  it('a shared room and a bunk room are bedrooms, and a bunk bed is two beds', () => {
    const twin = Object.values(d0.entities).find((e) => e.kind === 'furniture' && /^bed/.test(e.type) && bed.furniture.some((f) => f.id === e.id))!;
    const base = homeCounts(designFacts(d0));
    const bunk = { ...d0, entities: { ...d0.entities, [twin.id]: { ...twin, type: 'bedBunk' } as never } };
    expect(homeCounts(designFacts(bunk))).toEqual({ ...base, beds: base.beds + 1 });
    expect(findings(bunk).filter((x) => /bed/.test(x.rule) && x.severity === 'critical')).toEqual([]);
    const v = validateDesign(JSON.parse(JSON.stringify(bunk)));
    expect(v.ok && v.design.entities[twin.id]).toMatchObject({ type: 'bedBunk' });
  });
  it('a multi-purpose room with a bed is no bedroom, and nobody is told of a bed in the open', () => {
    const d = as('multi');
    expect(homeCounts(designFacts(d)).bedrooms).toBe(homeCounts(designFacts(as('bedroom'))).bedrooms - 1);
    expect(findings(d).filter((x) => x.rule.startsWith('rooms.bed') && x.rooms.some((r) => r.key === bed.key)).map((x) => x.text)).toEqual([]);
  });
  it('is kept when the file is opened again and when the furniture moves', () => {
    for (const use of ['guest', 'mudroom', 'multi'] as const) {
      const r = validateDesign(JSON.parse(JSON.stringify(as(use))));
      expect(r.ok && r.design.spaces[bed.key]).toEqual({ use });
      const moved = { ...as(use), entities: Object.fromEntries(Object.entries(d0.entities).filter(([, e]) => e.kind !== 'furniture')) };
      expect(designSnapshot(moved).rooms.find((q) => q.key === bed.key)!.use).toBe(use);
    }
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

describe('rooms reached only by going outdoors', () => {
  const outdoors = (d: Design) => findings(d).filter((x) => x.rule.startsWith('access.outdoors'));
  it('the courtyard does not count as a hallway', () => {
    const [x, ...more] = outdoors(load());
    expect(more).toEqual([]);
    expect(x).toMatchObject({ rule: 'access.outdoors', severity: 'warning', text: 'Primary bedroom, Bedroom 2, Living room and Bathroom are reached from Great room only by going outdoors.' });
  });
  it('is information once the owner says it is meant so; the bed without an indoor toilet stays a warning, and the choice is saved', () => {
    const d: Design = { ...load(), outdoorRoutes: true };
    expect(outdoors(d).map((x) => [x.rule, x.severity])).toEqual([['access.outdoors-meant', 'info']]);
    expect(findings(d).some((x) => x.severity === 'warning' && /no toilet without going outdoors/.test(x.text))).toBe(true);
    const r = validateDesign(JSON.parse(JSON.stringify(d)));
    expect(r.ok && r.design.outdoorRoutes).toBe(true);
  });
  it('no sample is warned about: those with separate buildings or outdoor stairs say so', () => {
    for (const s of SAMPLE_DESIGNS) expect([s.id, outdoors(sampleDesign(s.id)!).filter((x) => x.severity === 'warning').map((x) => x.text)]).toEqual([s.id, []]);
  }, 60_000);
  it('the other half of a duplex is a home of its own', () => {
    const d = sampleDesign('side-by-side-duplex')!;
    delete d.outdoorRoutes;
    expect(outdoors(d)).toEqual([]);
  });
});

describe('ways closed by furniture', () => {
  const closed = (d: Design) => findings(d).filter((x) => /^access\.(room|split)$/.test(x.rule));
  const moved = (d: Design, id: string, at: { cx: number; cy: number }): Design => ({ ...d, entities: { ...d.entities, [id]: { ...d.entities[id]!, ...at } as never } });
  it('the chairs before the hall of the west wing cut the great room in two, although the courtyard leads there; moving the table with its chairs opens it', () => {
    let d = drawnBefore('courtyard-six');
    for (const e of Object.values(d.entities)) if (e.kind === 'furniture' && e.type.startsWith('dining')) d = moved(d, e.id, { cx: e.cx - 1200, cy: e.cy });
    const [x, ...more] = closed(d);
    expect(more).toEqual([]);
    expect(x).toMatchObject({ rule: 'access.split', severity: 'warning' });
    const [p] = corrections(d, x!).proposals;
    expect(p!.label).toMatch(/^Move the dining \(4\) and its chairs/);
    expect(p!.changes.filter((c) => c.kind === 'move')).toHaveLength(5);
    expect(closed(p!.next)).toEqual([]);
  }, 60_000);
  it('a bedroom behind a sofa is not reached, although the bed is near on the other side of the wall', () => {
    const d = drawnBefore('stacked-duplex');
    const sofa = Object.values(d.entities).find((e) => e.kind === 'furniture' && e.type === 'sofa')!;
    const [x] = closed(moved(d, sofa.id, { cx: -1300, cy: 300 }));
    expect(x).toMatchObject({ rule: 'access.room', severity: 'critical' });
    expect(x!.ids).toContain(sofa.id);
  });
  it('no sample has a room one cannot get into or that is cut in two', () => {
    for (const s of SAMPLE_DESIGNS) expect([s.id, closed(sampleDesign(s.id)!).map((x) => x.text)]).toEqual([s.id, []]);
  }, 120_000);
});

describe('a way indoors is suggested, never made by itself', () => {
  const outdoors = (d: Design) => findings(d).find((x) => x.rule === 'access.outdoors')!;
  const without = (d: Design, drop: (e: Design['entities'][string]) => boolean): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([, e]) => !drop(e))) });
  it('in R2 the beds stand where a doorway could go: that is said', () => {
    const d = load();
    const r = corrections(d, outdoors(d));
    expect(r.proposals).toEqual([]);
    expect(r.reason).toMatch(/share a wall where a doorway could go, but the .*bed.* there/);
  });
  it('without the bed in the study wing a doorway in steel is offered: preliminary, for the owner to accept, and it solves both findings', () => {
    const d = without(load(), (e) => e.kind === 'furniture' && e.cx > 3658 && e.cy > 3000 && e.cy < 6096);
    const [p] = corrections(d, outdoors(d)).proposals;
    expect(p).toMatchObject({ asks: true });
    expect(p!.label).toMatch(/^Open a 3'-0" doorway between /);
    expect(p!.affects.join(' ')).toMatch(/structural engineer/);
    const made = Object.values(p!.next.entities).filter((e) => !d.entities[e.id]);
    expect(made).toMatchObject([{ kind: 'join', status: 'preliminary-engineering', removal: { widthMm: 914, sillMm: 0 } }]);
    expect(findings(p!.next).filter((x) => /without going outdoors|by going outdoors/.test(x.text))).toEqual([]);
    // “correct all” leaves it to the owner
    expect(Object.values(correctAll(d).next.entities).filter((e) => e.kind === 'join')).toHaveLength(Object.values(d.entities).filter((e) => e.kind === 'join').length);
  }, 60_000);
  it('a room without a door is offered one in its inner wall', () => {
    const d = without(sampleDesign('one-bedroom')!, (e) => e.kind === 'opening' && e.type === 'door' && e.hostId !== null && e.hostId.startsWith('wall') && e.offsetMm > 1250);
    const x = findings(d).find((q) => q.rule === 'access.no-door' || q.rule === 'access.container' || q.rule === 'access.room');
    expect(x?.rule).toBe('access.no-door');
    const [p] = corrections(d, x!).proposals;
    expect(p!.label).toMatch(/^Put a door between /);
    expect(findings(p!.next).some((q) => q.rule === 'access.no-door')).toBe(false);
  });
});

describe('bedrooms', () => {
  it('one that a cut-out leads into cannot be closed; with its door it can', () => {
    const d = drawnBefore('courtyard-six');
    const open = (x: Design) => findings(x).filter((q) => q.rule === 'rooms.bedroom-open').map((q) => q.text);
    expect(open(d)).toEqual([]);
    const bed = designFacts(d).rooms.find((r) => r.name === 'Bedroom 2')!;
    const door = bed.openings.find((o) => !o.outside && o.passage)!.o;
    expect(open({ ...d, entities: { ...d.entities, [door.id]: { ...door, type: 'cutout' } as never } })).toEqual(['Bedroom 2 cannot be closed: a cut-out without a door leads into it.']);
  });
  it('one without a closet or dresser is named, for information', () => {
    const x = findings(drawnBefore('courtyard-six')).filter((q) => q.rule === 'rooms.no-storage');
    expect(x.map((q) => [q.severity, q.text])).toEqual([['info', 'Nowhere to keep clothes: Bedroom 2.']]);
  });
});
