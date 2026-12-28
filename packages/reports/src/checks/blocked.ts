/**
 * Rooms one cannot get into, and rooms cut in two by what stands in them, with every door open
 * (directive R2 2026-12-27, section 3). An item is named as the cause only when the way is free without it.
 */
import { OPENING_DEFS, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { FINE_MM, indoorParts, indoorPartsFine, indoorPartsWithout, type IndoorPart } from '@contain3r/render3d';
import type { Facts, RoomFacts } from './facts.js';

export interface Blocked {
  room: RoomFacts;
  /** in: nobody can stand in it. across: its floor is in parts, and one goes outdoors between them */
  kind: 'in' | 'across';
  /** what stands in the way; empty when moving one thing, or all that is near, does not open it */
  items: FurnitureEntity[];
}
/** a part of a room smaller than this is a corner, not a place, mm² */
const PART_MM2 = 0.6e6;
/** the floor one spot of the walk stands for */
const SPOT_MM2 = 125 * 125;
/** the way in is looked for this near to a door: a person's width and an item's edge */
const NEAR_MM = 900;

const within = (r: Rect, p: Pt, mm: number) => Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minY - p.y, 0, p.y - r.maxY)) <= mm;
/** the spots of a room, by the part of the home they hang together with */
const partsOf = (d: Design, r: RoomFacts, home: readonly IndoorPart[] = indoorParts(d)) =>
  home.map((p) => p.spots.filter((s) => s.levelId === r.room.levelId && r.room.rects.some((q) => containsPt(q, s)))).filter((s) => s.length > 0);
const places = (d: Design, r: RoomFacts) => partsOf(d, r).filter((s) => s.length * SPOT_MM2 >= PART_MM2);

/** In how many places the floor of a room lies apart: 0 when nobody can stand in it. For trying a move before the whole home is checked. */
export const roomParts = (d: Design, r: RoomFacts, home: readonly IndoorPart[] = indoorParts(d)): number => {
  const parts = partsOf(d, r, home);
  return parts.length ? Math.max(1, parts.filter((s) => s.length * SPOT_MM2 >= PART_MM2).length) : 0;
};

export function blockedRooms(f: Facts): Blocked[] {
  const { d } = f;
  const items = Object.values(d.entities).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  return f.rooms.flatMap((r): Blocked[] => {
    if (r.room.areaMm2 < 1.5e6) return [];
    const all = partsOf(d, r);
    const parts = places(d, r);
    const kind = !all.length ? 'in' : parts.length > 1 ? 'across' : null;
    if (!kind) return [];
    // make sure with small steps: a tight way is a way
    const sure = partsOf(d, r, indoorPartsFine(d));
    if (kind === 'in' ? sure.length > 0 : sure.filter((s) => s.length * FINE_MM * FINE_MM >= PART_MM2).length < 2) return [];
    const doors = r.openings.filter((o) => o.passage && OPENING_DEFS[o.o.type].kind === 'door');
    if (kind === 'in' && !doors.length) return []; // said as a room without a door
    // the parts of the room an item stands between; a room may be cut in more than one place
    const between = new Map<string, FurnitureEntity[]>();
    for (const e of items) {
      if (e.levelId !== r.room.levelId) continue;
      const q = entityRect(d, e)!;
      const touches = kind === 'in' ? (doors.some((o) => within(q, o.at, NEAR_MM)) ? [0, 1] : []) : parts.flatMap((p, n) => (p.some((s) => within(q, s, NEAR_MM)) ? [n] : []));
      if (touches.length > 1) between.set(touches.join(), [...(between.get(touches.join()) ?? []), e]);
    }
    const opens = (es: readonly FurnitureEntity[]) => {
      const n = roomParts(d, r, indoorPartsWithout(d, es.map((e) => e.id)));
      return kind === 'in' ? n > 0 : n > 0 && n < parts.length;
    };
    const out: Blocked[] = [];
    for (const near of between.values()) {
      // each of two things with too narrow a gap between them is in the way
      const each = near.slice(0, 8).filter((e) => opens([e]));
      const cause = each.length ? each : near.length > 1 && opens(near) ? near : [];
      if (cause.length) out.push({ room: r, kind, items: cause });
    }
    return out.length ? out : [{ room: r, kind, items: [] }];
  });
}
