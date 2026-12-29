/**
 * Where the floor goes (directive 2026-12-28, sections 4, 10 and 19): every part of every finished floor once,
 * with what it is used for and how much of it is of no use. Free floor is not waste: comfortable floor, floor
 * to pass and floor the owner wants open are told apart from corners nobody can stand in, ends of halls that
 * lead nowhere, and floor beyond the generous size of the room. The parts of a room add up to the room.
 */
import { formatArea, type Design } from '@contain3r/model/v4';
import { intersectionArea, type Rect } from '@contain3r/geometry';
import { designSnapshot, type SnapRoom } from '@contain3r/engine';
import { deadEnds } from '../checks/dead-ends.js';
import { designFacts, type Facts, type RoomFacts } from '../checks/facts.js';
import { peopleOf, primaryBedroom, targetOf, usesOf, type People, type Target } from './targets.js';

/** a hall wider than this gives nothing to those who pass */
const HALL_GOOD_MM = 1219;
const HALL_WIDE_MM = 1676;
/** smaller parts are not worth a word of their own */
const WORTH_MM2 = 0.35e6;

export type AreaKind = 'activity' | 'under' | 'passage' | 'open' | 'meant-open' | 'wide-passage' | 'spare' | 'dead-end' | 'corner' | 'unused';
export const AREA_KINDS: Readonly<Record<AreaKind, { label: string; about: string }>> = {
  activity: { label: 'In use', about: 'Floor of an activity: things people use and the room to use them.' },
  under: { label: 'Under other things', about: 'Floor under stairs, plants and things that belong to no activity.' },
  passage: { label: 'Needed to pass', about: 'Halls people walk through.' },
  open: { label: 'Comfortable open floor', about: 'Free floor within the generous size of the room.' },
  'meant-open': { label: 'Meant to be open', about: 'Free floor the owner wants open.' },
  'wide-passage': { label: 'Wider than a passage needs', about: 'A hall wider than people need to pass each other; the part beyond that could serve a room beside it.' },
  spare: { label: 'More than the room needs', about: 'Free floor beyond the generous size of the room for the people who live here.' },
  'dead-end': { label: 'Hall that leads nowhere', about: 'The end of a hall past its last door.' },
  corner: { label: 'Too narrow to use', about: 'Free floor less than 18 in (450 mm) wide.' },
  unused: { label: 'Room without a use', about: 'A room nothing says the use of.' },
};
export interface FloorArea {
  /** the same area of the same design has the same id */
  id: string;
  kind: AreaKind;
  levelId: string;
  room: RoomFacts;
  rects: Rect[];
  areaMm2: number;
  /** of it, floor that is of no use now: 0 to areaMm2 */
  spareMm2: number;
  /** what could be made of it, the first first; empty where nothing has to be done */
  ideas: string[];
}
export interface RoomSpace {
  room: RoomFacts;
  snap: SnapRoom;
  target: Target | null;
  /** finished floor without its halls */
  netMm2: number;
  narrowMm: number;
  areas: FloorArea[];
}
export interface SpaceFloor {
  facts: Facts;
  people: People;
  /** somebody sleeps here: only then are rooms measured as those of a home */
  home: boolean;
  rooms: RoomSpace[];
  totalMm2: number;
  spareMm2: number;
  hallMm2: number;
}

const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const total = (rs: readonly Rect[]) => rs.reduce((n, r) => n + size(r), 0);
/** the parts of some rectangles inside and outside another one */
export function split(rs: readonly Rect[], q: Rect): { inside: Rect[]; outside: Rect[] } {
  const inside: Rect[] = [];
  const outside: Rect[] = [];
  for (const r of rs) {
    if (intersectionArea(r, q) < 1) {
      outside.push(r);
      continue;
    }
    const m = { minX: Math.max(r.minX, q.minX), maxX: Math.min(r.maxX, q.maxX), minY: Math.max(r.minY, q.minY), maxY: Math.min(r.maxY, q.maxY) };
    inside.push(m);
    for (const p of [{ ...r, maxX: m.minX }, { ...r, minX: m.maxX }, { ...m, minY: r.minY, maxY: m.minY }, { ...m, minY: m.maxY, maxY: r.maxY }]) if (p.maxX - p.minX > 0.01 && p.maxY - p.minY > 0.01) outside.push(p);
  }
  return { inside, outside };
}

export function spaceFloor(d: Design, facts: Facts = designFacts(d)): SpaceFloor {
  const snaps = new Map(designSnapshot(d).rooms.map((s) => [s.room.key, s]));
  const people = peopleOf(d);
  const primary = primaryBedroom(facts);
  const home = facts.rooms.some((r) => r.sleeps);
  const ends = deadEnds(facts);
  const meant = new Set(d.space?.open ?? []);
  const rooms = facts.rooms.flatMap((room): RoomSpace[] => {
    const snap = snaps.get(room.room.key);
    const u = snap?.floor;
    if (!snap || !u) return [];
    const uses = home ? usesOf(facts, room, snap, primary) : [];
    const halls = u.halls.reduce((n, h) => n + h.areaMm2, 0);
    const target = targetOf(d, uses, people, room.room.containerIds.length > 1 && !snap.rectangular);
    const netMm2 = Math.max(0, room.areaMm2 - halls);
    const areas: FloorArea[] = [];
    const add = (kind: AreaKind, rects: Rect[], areaMm2: number, spareMm2 = 0, ideas: string[] = []) => {
      if (areaMm2 > 1) areas.push({ id: `${room.room.key}/${kind}/${areas.filter((a) => a.kind === kind).length + 1}`, kind, levelId: room.room.levelId, room, rects, areaMm2, spareMm2: Math.min(areaMm2, Math.max(0, spareMm2)), ideas });
    };
    for (const z of u.zones) add('activity', z.rects, z.areaMm2);
    add('under', [], u.otherMm2);
    for (const h of u.halls) {
      let rest = h.rects;
      for (const e of ends.filter((q) => q.r === room)) {
        const s = split(rest, e.rect);
        rest = s.outside;
        add('dead-end', s.inside, total(s.inside), total(s.inside), ['A closet or shelves at the end', 'A desk or a seat', 'More room for the room beside it']);
      }
      const area = total(rest);
      if (h.widthMm > HALL_WIDE_MM) add('wide-passage', rest, area, area * (1 - HALL_GOOD_MM / h.widthMm), ['Shelves or cabinets along one side', 'Move a wall to give the width to the room beside it']);
      else add('passage', rest, area);
    }
    for (const c of u.corners) add('corner', c.rects, c.areaMm2, c.areaMm2, ['Move what stands beside it together or against the wall']);
    // floor beyond the generous size of the room, out of its free floor only and the largest places first
    let over = target ? Math.max(0, netMm2 - target.good[1]) : 0;
    for (const o of u.open) {
      if (meant.has(room.room.key)) add('meant-open', o.rects, o.areaMm2);
      else if (home && !target && room.kind === 'other') add('unused', o.rects, o.areaMm2, o.areaMm2, ['Say what the room is for', 'Join it to a room that is too small', 'A storage or laundry room']);
      else if (over > WORTH_MM2 && o.areaMm2 > WORTH_MM2) {
        const spare = Math.min(over, o.areaMm2);
        over -= spare;
        add('spare', o.rects, o.areaMm2, spare, ['Give the floor to a room beside it that is too small', 'A closet, pantry or laundry room of its own', 'Keep it open on purpose']);
      } else add('open', o.rects, o.areaMm2);
    }
    return [{ room, snap, target, netMm2, narrowMm: Math.min(snap.rectangular ? Math.min(snap.widthMm, snap.depthMm) : Infinity, room.narrowMm ?? Infinity), areas }];
  });
  const all = rooms.flatMap((r) => r.areas);
  const sum = (g: (a: FloorArea) => number) => all.reduce((n, a) => n + g(a), 0);
  return { facts, people, home, rooms, totalMm2: sum((a) => a.areaMm2), spareMm2: sum((a) => a.spareMm2), hallMm2: rooms.reduce((n, r) => n + (r.snap.floor?.halls ?? []).reduce((m, h) => m + h.areaMm2, 0), 0) };
}
export const areaText = (a: FloorArea, units: Design['units']) => `${AREA_KINDS[a.kind].label}: ${formatArea(a.areaMm2, units)} in ${a.room.name}${a.spareMm2 > 0 && a.spareMm2 < a.areaMm2 - 1 ? `, ${formatArea(a.spareMm2, units)} of it spare` : ''}`;
