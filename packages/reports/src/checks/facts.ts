/** What the checks need to know about each room, measured once from the design. */
import { FURNITURE_DEFS, OPENING_DEFS, OUTDOOR_DEFS, deviceDef, doorOperation, resolveDoor, DOOR_STYLES, type ContainerEntity, type Design, type DeviceEntity, type FurnitureEntity, type OpeningEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, facing, finishedRect, openingHost, openingPlacement, wallObstacle, type Pt, type Rect, type Room } from '@contain3r/geometry';
import { designSnapshot, faceBuilds, roomKind, roomOf, type RoomKind } from '@contain3r/engine';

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
  /** finished floor, mm² */
  areaMm2: number;
  /** narrowest way through between the finishes; null when the finishes leave no floor */
  narrowMm: number | null;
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
      name: sr.name,
      kind,
      furniture,
      devices,
      openings: openings.filter((o) => o.a === room || o.b === room),
      areaMm2: sr.usableMm2,
      narrowMm: sr.narrowMm || null,
      ceilingMm: sr.ceilingMm,
    };
  });
  if (d.levels.length > 1) for (const r of list) if (!r.name.endsWith(`(${levelNames.get(r.room.levelId)})`)) r.name = `${r.name} (${levelNames.get(r.room.levelId)})`;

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
  const k = shell ? finishedRect(shell, faceBuilds(f.d).get(shell.id)) : r.room.bounds;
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
