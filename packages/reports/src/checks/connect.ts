/**
 * Where a door or an opening could join rooms that are reached only by going outdoors, or that have no door
 * (directive R2 2026-12-27, section 3). Suggestions only: where people walk through their home is the
 * owner's to decide, and an opening in steel waits for an engineer. Nothing here is applied by itself.
 */
import { OPENING_DEFS, type ContainerEntity, type Design, type Entity, type FurnitureEntity, type JoinEntity, type OpeningEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, freeSpanForRemoval, furnitureRect, openingHost, openingNeighbour, openingPlacement, sharedFace, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

export interface Connection {
  next: Design;
  steel: boolean;
  /** it can be closed */
  door: boolean;
  /** the floor kept free on both sides */
  free: Rect;
  between: [RoomFacts, RoomFacts];
  /** leads through a bedroom or a bathroom */
  private: boolean;
}
/** a way through both walls: 3 ft wide and 6 ft 8 in high, as the doors of the library */
const WIDE_MM = 914;
const HIGH_MM = 2032;
const DOOR_MM = 864;
/** free floor on both sides, planning values: of an opening in steel, and of a door in an inner wall (the walk and the swing are checked after) */
const CLEAR_MM = 900;
const CLEAR_DOOR_MM = 600;
const STEP_MM = 300;
const PER_WALL = 3;

const hit = (a: Rect, b: Rect) => a.minX < b.maxX - 1 && b.minX < a.maxX - 1 && a.minY < b.maxY - 1 && b.minY < a.maxY - 1;
const isPrivate = (r: RoomFacts) => r.kind === 'bedroom' || r.kind === 'bathroom';

export interface Connections {
  ways: Connection[];
  /** walls that would do if these did not stand there: one entry for each pair of rooms */
  blocked: { between: [RoomFacts, RoomFacts]; items: FurnitureEntity[] }[];
}
/** Openings that would join a room of `from` with one of `to`, those not through a bedroom or bathroom first. */
/** A door through the walls of two containers side by side, hung in the one with the room it closes. */
function steelDoor(d: Design, a: ContainerEntity, b: ContainerEntity, at: Pt, rooms: readonly RoomFacts[], s: number): OpeningEntity | null {
  const closes = rooms.find(isPrivate)!;
  const host = [a, b].find((c) => closes.room.containerIds.includes(c.id)) ?? a;
  const other = host === a ? b : a;
  for (const side of ['N', 'E', 'S', 'W'] as const) {
    const o: OpeningEntity = { id: `way-${a.id}-${b.id}-${s}`, levelId: a.levelId, kind: 'opening', type: 'door', hostId: host.id, side, offsetMm: 0, widthMm: DOOR_MM, heightMm: HIGH_MM, sillMm: OPENING_DEFS.door.sillMm } as OpeningEntity;
    const [p, q] = [0, 1000].map((offsetMm) => openingPlacement({ ...o, offsetMm } as OpeningEntity, host));
    if (!p || !q) continue;
    const u = { x: (q.center.x - p.center.x) / 1000, y: (q.center.y - p.center.y) / 1000 };
    const offsetMm = Math.round((at.x - p.center.x) * u.x + (at.y - p.center.y) * u.y);
    const made = { ...o, offsetMm } as OpeningEntity;
    if (openingNeighbour(made, host, [other]) && Math.hypot(openingPlacement(made, host)!.center.x - at.x, openingPlacement(made, host)!.center.y - at.y) < 150) return made;
  }
  return null;
}

export function connectionsBetween(f: Facts, from: readonly RoomFacts[], to: readonly RoomFacts[]): Connections {
  const { d } = f;
  const es = Object.values(d.entities);
  const roomAt = (levelId: string, p: Pt) => f.rooms.find((r) => r.room.levelId === levelId && r.room.rects.some((q) => containsPt(q, p)));
  const out: Connection[] = [];
  const blocked: Connections['blocked'] = [];
  /** try places along a line; `at` gives the point and the direction across */
  const along = (levelId: string, lo: number, hi: number, halfMm: number, off: string | null, at: (s: number) => { p: Pt; n: Pt }, make: (s: number, intoPlus: boolean, at: Pt, rooms: readonly [RoomFacts, RoomFacts]) => Entity, steel: boolean) => {
    if (hi - lo < 2 * halfMm) return;
    const blocks = [
      ...es.flatMap((e) => (e.kind === 'wall' && e.levelId === levelId && e.id !== off ? [wallObstacle(e, 0)] : [])),
      ...es.flatMap((e) => (e.kind === 'opening' && e.levelId === levelId ? [openingPlacement(e, openingHost(d, e))].flatMap((p) => (p ? [{ minX: Math.min(p.a.x, p.b.x) - 60, maxX: Math.max(p.a.x, p.b.x) + 60, minY: Math.min(p.a.y, p.b.y) - 60, maxY: Math.max(p.a.y, p.b.y) + 60 }] : [])) : [])),
    ];
    const furniture = es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === levelId);
    let least: Connections['blocked'][number] | null = null;
    const clear = steel ? CLEAR_MM : CLEAR_DOOR_MM;
    const mid = (lo + hi) / 2;
    const places: number[] = [mid];
    for (let s = STEP_MM; mid + s <= hi - halfMm || mid - s >= lo + halfMm; s += STEP_MM) places.push(...[mid + s, mid - s].filter((x) => x >= lo + halfMm && x <= hi - halfMm));
    let n = 0;
    for (const s of places) {
      if (n >= PER_WALL) break;
      const { p, n: across } = at(s);
      const [a, b] = [CLEAR_MM / 2, -CLEAR_MM / 2].map((k) => roomAt(levelId, { x: p.x + across.x * k, y: p.y + across.y * k }));
      if (!a || !b || a === b || !((from.includes(a) && to.includes(b)) || (from.includes(b) && to.includes(a)))) continue;
      const free: Rect = Math.abs(across.x) > 0.5 ? { minX: p.x - clear, maxX: p.x + clear, minY: p.y - halfMm, maxY: p.y + halfMm } : { minX: p.x - halfMm, maxX: p.x + halfMm, minY: p.y - clear, maxY: p.y + clear };
      if (blocks.some((q) => hit(q, free))) continue;
      const items = furniture.filter((q) => hit(furnitureRect(q), free));
      if (items.length) {
        if (!least || items.length < least.items.length) least = { between: [a, b], items };
        continue;
      }
      n++;
      const e = make(Math.round(s), from.includes(a), p, [a, b]);
      out.push({ next: { ...d, entities: { ...d.entities, [e.id]: e } }, steel, door: e.kind === 'opening', free, between: [a, b], private: isPrivate(a) || isPrivate(b) });
    }
    if (!n && least) blocked.push(least);
  };

  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container');
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, b] = [boxes[i]!, boxes[j]!];
    if (a.levelId !== b.levelId) continue;
    const face = sharedFace(containerRect(a), containerRect(b));
    const span = freeSpanForRemoval(d, a, b);
    if (!face || !span) continue;
    const start = face.from + span.offsetMm;
    along(a.levelId, start, start + span.widthMm, WIDE_MM / 2, null,
      (s) => (face.axis === 'x' ? { p: { x: face.at, y: s }, n: { x: 1, y: 0 } } : { p: { x: s, y: face.at }, n: { x: 0, y: 1 } }),
      (s, _into, at, rooms): Entity => {
        // a room to sleep or wash in needs a door, not just a way through
        const door = rooms.some(isPrivate) ? steelDoor(d, a, b, at, rooms, s) : null;
        const open: JoinEntity = { id: `way-${a.id}-${b.id}-${s}`, levelId: a.levelId, kind: 'join', a: a.id, b: b.id, status: 'preliminary-engineering', removal: { offsetMm: Math.round(s - WIDE_MM / 2 - face.from), widthMm: WIDE_MM, sillMm: 0, headMm: HIGH_MM } };
        return door ?? open;
      }, true);
  }
  for (const w of es) {
    if (w.kind !== 'wall') continue;
    const long = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (long < DOOR_MM + 200) continue;
    const u = { x: (w.x2 - w.x1) / long, y: (w.y2 - w.y1) / long };
    if (Math.abs(u.x) > 0.01 && Math.abs(u.y) > 0.01) continue; // slanted: by hand
    along(w.levelId, 100, long - 100, DOOR_MM / 2, w.id,
      (s) => ({ p: { x: w.x1 + u.x * s, y: w.y1 + u.y * s }, n: { x: u.y, y: -u.x } }),
      // N is the face to the left of the wall's direction; the door swings into the room it is for
      (s, intoPlus): OpeningEntity => ({ id: `way-${w.id}-${s}`, levelId: w.levelId, kind: 'opening', type: 'door', hostId: w.id, side: intoPlus ? 'N' : 'S', offsetMm: s, widthMm: DOOR_MM, heightMm: HIGH_MM, sillMm: OPENING_DEFS.door.sillMm }), false);
  }
  const ways = out.sort((a, b) => Number(a.private) - Number(b.private) || Number(a.steel) - Number(b.steel));
  const lead = (b: Connections['blocked'][number]) => Number(b.between.some(isPrivate)) * 10 + b.items.length;
  return { ways, blocked: blocked.sort((a, b) => lead(a) - lead(b)) };
}
