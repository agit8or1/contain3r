/** What the checks need to know about each room, measured once from the design. */
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, deviceDef, doorOperation, resolveDoor, DOOR_STYLES, type ContainerEntity, type Design, type DeviceEntity, type FurnitureEntity, type OpeningEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, detectRooms, detectSpaces, entityRect, facing, interiorRect, openingHost, openingPlacement, wallObstacle, type Pt, type Rect, type Room } from '@contain3r/geometry';
import { roomKind, roomOf, type RoomKind } from '@contain3r/engine';
import { shellDims } from '@contain3r/render3d';

const KIND_NAMES: Readonly<Record<RoomKind, string>> = { bathroom: 'Bathroom', bedroom: 'Bedroom', kitchen: 'Kitchen', laundry: 'Laundry', theater: 'Theater', living: 'Living room', other: 'Room' };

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
  name: string;
  kind: RoomKind;
  furniture: FurnitureEntity[];
  devices: DeviceEntity[];
  openings: OpeningFacts[];
  /** between the finishes as drawn; null when the room is not a rectangle */
  narrowMm: number | null;
  /** floor to ceiling as drawn, mm; the lowest where containers differ */
  ceilingMm: number;
}
export interface Facts {
  d: Design;
  rooms: RoomFacts[];
  openings: OpeningFacts[];
  levelName(id: string): string;
  /** floor areas outside the containers a person can stand on, by level */
  decks: { levelId: string; rect: Rect; roof: boolean }[];
}

export function designFacts(d: Design): Facts {
  const { rooms } = detectRooms(d, detectSpaces(d));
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

  const list = rooms.map((room): RoomFacts => {
    const here = (x: number, y: number) => roomOf(rooms, room.levelId, { x, y }) === room;
    const furniture = es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId === room.levelId && here(e.cx, e.cy));
    const devices = es.filter((e): e is DeviceEntity => {
      if (e.kind !== 'device' || e.levelId !== room.levelId) return false;
      const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
      const p = { x: e.cx + f.x * 150, y: e.cy + f.y * 150 };
      return inBox(e.levelId, p) && here(p.x, p.y);
    });
    const kind = roomKind(room, furniture);
    const mine = boxes.filter((c) => room.containerIds.includes(c.id));
    const shells = mine.map(shellDims);
    // the drawn lining stands inside the steel on the sides that are container walls
    const b = { ...room.bounds };
    mine.forEach((c, i) => {
      const r = interiorRect(c);
      const k = shells[i]!.clear;
      if (Math.abs(b.minX - r.minX) < 2) b.minX = k.minX;
      if (Math.abs(b.maxX - r.maxX) < 2) b.maxX = k.maxX;
      if (Math.abs(b.minY - r.minY) < 2) b.minY = k.minY;
      if (Math.abs(b.maxY - r.maxY) < 2) b.maxY = k.maxY;
    });
    return {
      room,
      name: room.tag.name || KIND_NAMES[kind],
      kind,
      furniture,
      devices,
      openings: openings.filter((o) => o.a === room || o.b === room),
      narrowMm: room.rectangular ? Math.min(b.maxX - b.minX, b.maxY - b.minY) : null,
      ceilingMm: Math.min(...shells.map((s) => s.ceilingMm - s.floorTopMm)),
    };
  });
  // two rooms of one name on a floor are told apart
  const seen = new Map<string, RoomFacts[]>();
  for (const r of list) {
    const k = `${r.room.levelId}|${r.name}`;
    seen.set(k, [...(seen.get(k) ?? []), r]);
  }
  for (const rs of seen.values()) if (rs.length > 1) rs.forEach((r, i) => (r.name = `${r.name} ${i + 1}`));
  if (d.levels.length > 1) for (const r of list) r.name = `${r.name} (${levelNames.get(r.room.levelId)})`;

  return {
    d,
    rooms: list,
    openings,
    levelName: (id) => levelNames.get(id) ?? '',
    decks: es.flatMap((e) => (e.kind === 'outdoor' && ['deck', 'stairs'].includes(OUTDOOR_DEFS[e.type].kind) ? [{ levelId: e.levelId, rect: entityRect(d, e)!, roof: false }] : [])),
  };
}

/** a hinged door to walk out of */
export const isSideHinged = (o: OpeningEntity) => ['swing', 'double-swing'].includes(doorOperation(o.type) ?? '');
/** glass in it, as far as the design knows: the whole unit, an upper limit */
export function glassMm2(o: OpeningEntity): number {
  if (OPENING_DEFS[o.type].kind === 'window') return o.widthMm * o.heightMm;
  const door = resolveDoor(o);
  const g = door ? DOOR_STYLES[door.style].glass : 'none';
  return g === 'none' ? 0 : o.widthMm * o.heightMm * (g === 'half' ? 0.5 : 1);
}

/** Free distance from a fixture's middle to each side, and from its front, to walls, linings and other items. */
export function clearAround(f: Facts, r: RoomFacts, e: FurnitureEntity): { sideMm: number; frontMm: number } {
  const def = FURNITURE_DEFS[e.type];
  const front = facing(e.rot);
  const across = { x: Math.abs(front.y), y: Math.abs(front.x) };
  const [w, dp] = [def.widthMm, def.depthMm];
  const solids: Rect[] = [
    ...Object.values(f.d.entities).flatMap((x) => (x.kind === 'wall' && x.levelId === e.levelId ? [wallObstacle(x, 0)] : x.kind === 'furniture' && x.id !== e.id && x.levelId === e.levelId ? [entityRect(f.d, x)!] : [])),
  ];
  const shell = Object.values(f.d.entities).filter((c): c is ContainerEntity => c.kind === 'container' && r.room.containerIds.includes(c.id)).find((c) => containsPt(containerRect(c), { x: e.cx, y: e.cy }));
  const k = shell ? shellDims(shell).clear : r.room.bounds;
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
    return best - start;
  };
  const sides = [1, -1].map((s) => cast({ x: across.x * s, y: across.y * s }, 0, -dp / 2, dp / 2));
  return { sideMm: Math.min(...sides), frontMm: cast(front, dp / 2, -w / 2, w / 2) };
}
