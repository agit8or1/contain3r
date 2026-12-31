/** What the checks need to know about each room, measured once from the design. */
import { unitGlassMm2, OPENING_DEFS, OUTDOOR_DEFS, deviceDef, doorOperation, frontSize, furnitureFront, type ContainerEntity, type Design, type DeviceEntity, type FurnitureEntity, type OpeningEntity, type SpaceUse } from '@contain3r/model/v4';
import { closetDoor, containerRect, containsPt, entityRect, facing, finishedRect, intersectionArea, openingHost, openingPlacement, wallObstacle, wallRuns, type Pt, type Rect, type Room } from '@contain3r/geometry';
import { LIGHT, STAND_AT, STAND_MM, standingPlaces, designSnapshot, faceBuilds, roomKind, roomMix, roomOf, type RoomKind, type SnapHall } from '@contain3r/engine';

export interface OpeningFacts {
  o: OpeningEntity;
  at: Pt;
  /** the rooms on its two sides; null outdoors */
  a: Room | null;
  b: Room | null;
  /** it opens to the outdoors on one side */
  outside: boolean;
  /** just beyond it, outdoors */
  beyond: Pt | null;
  passage: boolean;
}
export interface RoomFacts {
  room: Room;
  /** the room between its finished faces; null when they leave no floor */
  finished: Room | null;
  name: string;
  kind: RoomKind;
  /** the use in the room schedule of the plans */
  use: SpaceUse;
  /** people sleep in it: a bedroom, or a common room with a bed in the open */
  sleeps: boolean;
  furniture: FurnitureEntity[];
  devices: DeviceEntity[];
  openings: OpeningFacts[];
  /** finished floor, mm² */
  areaMm2: number;
  /** narrowest way through between the finishes; null when the finishes leave no floor */
  /** halls in it, also those of an open room */
  halls: readonly SnapHall[];
  /** free floor too narrow to use */
  cornersMm2: number;
  narrowMm: number | null;
  /** shorter side of the part it is used as */
  mainMm: number | null;
  /** finished floor to finished ceiling, mm; the lowest where containers differ */
  ceilingMm: number;
}
export interface Facts {
  d: Design;
  rooms: RoomFacts[];
  openings: OpeningFacts[];
  levelName(id: string): string;
  /** floor areas outside the containers a person can stand on, by level */
  decks: { levelId: string; rect: Rect; roof: boolean }[];
  /** clearAround of this design */
  around(r: RoomFacts, e: FurnitureEntity): { sideMm: number; frontMm: number };
}

export function designFacts(d: Design): Facts {
  const snap = designSnapshot(d);
  const rooms = snap.rooms.map((r) => r.room);
  const es = Object.values(d.entities);
  const levelNames = new Map(d.levels.map((l) => [l.id, l.name]));
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container');
  const inBox = (levelId: string, p: Pt) => boxes.some((c) => c.levelId === levelId && containsPt(containerRect(c), p));
  const at = (levelId: string, p: Pt) => (inBox(levelId, p) ? roomOf(rooms, levelId, p) : null);

  const openings = es.flatMap((o): OpeningFacts[] => {
    if (o.kind !== 'opening' || o.hostId === null) return [];
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) return [];
    const side = (s: number) => ({ x: p.center.x + p.normal.x * s, y: p.center.y + p.normal.y * s });
    const [out, inn] = [side(300), side(-300)];
    const outIn = inBox(o.levelId, out);
    const innIn = inBox(o.levelId, inn);
    return [{ o, at: p.center, a: at(o.levelId, out), b: at(o.levelId, inn), outside: outIn !== innIn, beyond: outIn === innIn ? null : side(outIn ? -500 : 500), passage: OPENING_DEFS[o.type].kind === 'door' }];
  });

  const list = snap.rooms.map((sr): RoomFacts => {
    const room = sr.room;
    const here = (x: number, y: number) => roomOf(rooms, room.levelId, { x, y }) === room;
    const furniture = es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === room.levelId && here(e.cx, e.cy));
    const devices = es.filter((e): e is DeviceEntity => {
      if (e.kind !== 'device' || e.levelId !== room.levelId) return false;
      const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
      const p = { x: e.cx + f.x * 150, y: e.cy + f.y * 150 };
      return inBox(e.levelId, p) && here(p.x, p.y);
    });
    const kind = roomKind(room, furniture);
    return {
      room,
      finished: sr.finished,
      name: sr.name,
      kind,
      use: sr.use,
      sleeps: kind === 'bedroom' || roomMix(furniture, room.areaMm2).beds,
      furniture,
      devices,
      openings: openings.filter((o) => o.a === room || o.b === room),
      areaMm2: sr.usableMm2,
      narrowMm: sr.narrowMm || null,
      mainMm: sr.mainMm || null,
      ceilingMm: sr.ceilingMm,
      halls: sr.floor?.halls ?? [],
      cornersMm2: sr.floor?.cornersMm2 ?? 0,
    };
  });
  if (d.levels.length > 1) for (const r of list) if (!r.name.endsWith(`(${levelNames.get(r.room.levelId)})`)) r.name = `${r.name} (${levelNames.get(r.room.levelId)})`;

  const facts: Facts = {
    around: (r, e) => clearAround(facts, r, e),
    d,
    rooms: list,
    openings,
    levelName: (id) => levelNames.get(id) ?? '',
    decks: es.flatMap((e) => (e.kind === 'outdoor' && ['deck', 'stairs'].includes(OUTDOOR_DEFS[e.type].kind) ? [{ levelId: e.levelId, rect: entityRect(d, e)!, roof: false }] : [])),
  };
  return facts;
}

/** a hinged door to walk out of */
export const isSideHinged = (o: OpeningEntity) => ['swing', 'double-swing'].includes(doorOperation(o.type) ?? '');
/** glass in it, as far as the design knows: the whole unit, an upper limit */
export const glassMm2 = unitGlassMm2;

export { STAND_AT, STAND_MM, standingPlaces };
/** Items of a room with nowhere to stand at them. `foot`: beds that can be got into from the foot only. */
export const noStanding = (f: Facts, r: RoomFacts): FurnitureEntity[] => standing(f, r).none;
export function standing(f: Facts, r: RoomFacts): { none: FurnitureEntity[]; foot: FurnitureEntity[] } {
  const floor = r.finished?.rects ?? r.room.rects;
  const solids = [...r.furniture.filter((e) => !LIGHT.has(e.type)).map((e) => ({ id: e.id, r: entityRect(f.d, e)! })), ...Object.values(f.d.entities).flatMap((x) => (x.kind === 'wall' && x.levelId === r.room.levelId ? [{ id: x.id, r: wallObstacle(x, 0) }] : []))];
  const clear = (q: Rect, id: string) => floor.reduce((s, p) => s + intersectionArea(p, q), 0) >= STAND_MM * STAND_MM - 1000 && !solids.some((s) => s.id !== id && intersectionArea(s.r, q) > 1000);
  const none: FurnitureEntity[] = [];
  const foot: FurnitureEntity[] = [];
  for (const e of r.furniture) {
    if (!STAND_AT[e.type]) continue;
    const places = standingPlaces(e);
    const k = places.findIndex((q) => clear(q, e.id));
    if (k < 0) {
      if (!throughItsDoor(f, r, e)) none.push(e);
    }
    else if (STAND_AT[e.type] === 'round' && k === places.length - 1) foot.push(e);
  }
  return { none, foot };
}

/** An item in a shallow closet, with free floor for someone in front of the closet's door. */
function throughItsDoor(f: Facts, r: RoomFacts, e: FurnitureEntity): boolean {
  const c = closetDoor(f.d, e, STAND_MM);
  if (!c) return false;
  return f.rooms.some((q) => {
    if (q === r || q.room.levelId !== e.levelId) return false;
    const floor = q.finished?.rects ?? q.room.rects;
    if (floor.reduce((n, p) => n + intersectionArea(p, c.place), 0) < STAND_MM * STAND_MM - 1000) return false;
    return !q.furniture.some((x) => !LIGHT.has(x.type) && intersectionArea(entityRect(f.d, x)!, c.place) > 1000);
  });
}

/** finished wall in front of the steel, where it is not measured for the container itself */
const LINED_MM = 64;
/** Free distance from a fixture's middle to each side, and from its front, to walls, linings and other items. */
export function clearAround(f: Facts, r: RoomFacts, e: FurnitureEntity): { sideMm: number; frontMm: number } {
  const front = furnitureFront(e.type, e.rot);
  const across = { x: Math.abs(front.y), y: Math.abs(front.x) };
  const { acrossMm: w, deepMm: dp } = frontSize(e.type);
  const solids: Rect[] = [
    ...Object.values(f.d.entities).flatMap((x) => (x.kind === 'wall' && x.levelId === e.levelId ? [wallObstacle(x, 0)] : x.kind === 'furniture' && x.id !== e.id && x.levelId === e.levelId ? [entityRect(f.d, x)!] : [])),
  ];
  const shell = Object.values(f.d.entities).filter((c): c is ContainerEntity => c.kind === 'container' && r.room.containerIds.includes(c.id)).find((c) => containsPt(containerRect(c), { x: e.cx, y: e.cy }));
  const k = shell ? finishedRect(shell, faceBuilds(f.d).get(shell.id)) : r.room.bounds;
  /** where a room goes on into the next container, the edge of this one is no wall: what is free up to the next real one */
  const beyondJoint = (dir: Pt, start: number, a0: number, a1: number, best: number): number => {
    if (!shell) return best;
    const sign = dir.x + dir.y;
    const [at, side] = dir.x ? [e.cx, e.cy] : [e.cy, e.cx];
    const edge = (dir.x ? (sign > 0 ? k.maxX : k.minX) : sign > 0 ? k.maxY : k.minY) - at;
    // something stands nearer than the edge
    if (best < edge * sign - 1) return best;
    const b = r.room.bounds;
    let far = (dir.x ? (sign > 0 ? b.maxX : b.minX) : sign > 0 ? b.maxY : b.minY) - at;
    far *= sign;
    // walls that stand, of steel or studs, with what lines them
    for (const w of wallRuns(f.d, e.levelId)) {
      const d = (w.at - at) * sign;
      if (w.horiz !== (dir.x === 0) || d <= start || w.to - side <= a0 + 1 || w.from - side >= a1 - 1) continue;
      // the wall of this container was measured already, lining and all
      far = Math.min(far, d < edge * sign + 200 ? edge * sign : d - (f.d.entities[w.hostId]?.kind === 'container' ? LINED_MM : 0));
    }
    for (const s of solids) {
      const [u0, u1, v0, v1] = dir.x ? [s.minX, s.maxX, s.minY, s.maxY] : [s.minY, s.maxY, s.minX, s.maxX];
      const n0 = sign > 0 ? u0 - at : at - u1;
      if (n0 > start && v1 - side > a0 + 1 && v0 - side < a1 - 1) far = Math.min(far, n0);
    }
    return far;
  };
  /** free length from the item's middle in a direction, over the band a0 … a1 across it, beyond `start` */
  const cast = (dir: Pt, start: number, a0: number, a1: number): number => {
    let best = dir.x > 0 ? k.maxX - e.cx : dir.x < 0 ? e.cx - k.minX : dir.y > 0 ? k.maxY - e.cy : e.cy - k.minY;
    for (const s of solids) {
      const x = [s.minX - e.cx, s.maxX - e.cx] as const;
      const y = [s.minY - e.cy, s.maxY - e.cy] as const;
      const [along, side] = dir.x ? [x, y] : [y, x];
      const [n0, n1] = dir.x + dir.y > 0 ? along : [-along[1], -along[0]];
      if (n1 <= start || side[1] <= a0 + 1 || side[0] >= a1 - 1) continue;
      best = Math.min(best, Math.max(start, n0));
    }
    return Math.max(best, beyondJoint(dir, start, a0, a1, best)) - start;
  };
  const sides = [1, -1].map((s) => cast({ x: across.x * s, y: across.y * s }, 0, -dp / 2, dp / 2));
  return { sideMm: Math.min(...sides), frontMm: cast(front, dp / 2, -w / 2, w / 2) };
}

/** More than half of it is hall: a landing, a way through. A seat does not change that. */
export const mostlyHall = (r: RoomFacts): boolean => r.halls.reduce((n, h) => n + h.areaMm2, 0) > r.room.areaMm2 / 2;
