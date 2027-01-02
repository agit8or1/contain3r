/**
 * A container for storage, or as a secure room with a gun safe (owner request 2026-12-29), joined to the home with a
 * door through both walls or set apart from it. Only places are drawn: the opening, the foundation and the floor under
 * a heavy safe are for an engineer. The secure room is no storm shelter and has no rating against burglary or fire.
 */
import { hvacLayout } from '@contain3r/engine';
import { volumeClashes } from './volumes.js';
import { inText, CONTAINER_SPECS, FURNITURE_DEFS, OPENING_DEFS, deviceDef, furnitureFront, type ContainerEntity, type Design, type DeviceEntity, type FurnitureEntity, type FurnitureType, type OpeningEntity, type Rotation, type SpecId } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, facing, furnitureRect, intersectionArea, type Rect } from '@contain3r/geometry';
import { designFacts, type Facts, type RoomFacts } from './facts.js';
import { isStorageRoom } from './storage-room.js';
import { newlyFound, ruleCounts, type RuleCounts } from './no-worse.js';

export type UnitUse = 'storage' | 'safe';
export interface StorageWish {
  use: UnitUse;
  lengthFt: 20 | 40;
  place: 'joined' | 'separate';
}
export const UNIT_USES: Readonly<Record<UnitUse, { label: string; room: string; about: string }>> = {
  storage: { label: 'Storage', room: 'Storage', about: 'shelves along the walls' },
  safe: { label: 'Secure room', room: 'Secure room', about: 'a gun safe and shelves, no windows' },
};
export const STORAGE_NOTICE =
  'The secure room is a plan for a room without windows: no rating against burglary or fire, and no storm shelter. A full safe is heavy: its weight, the floor under it, the supports and an opening cut through container walls are for an engineer to check. Local rules on keeping firearms and on extra buildings are not checked.';
/** units the wizard adds at most */
export const STORAGE_MOST = 4;

export interface StoragePlace {
  id: string;
  label: string;
  next: Design;
}
export interface StoragePlaces {
  places: StoragePlace[];
  /** why there is none */
  why?: string;
}

/** planning values of this program, mm */
const DOOR: OpeningEntity['type'] = 'door';
const APART_MM = 3048;
const BESIDE_MM = 300;
const BEFORE_MM = 900;
const OUTDOORS_MM = 1200;
const ALONG_MM = 300;
const HIT_MM2 = 1000;
const GAP_MM = 10;
/** kept free round an outlet or a switch, and round what is outdoors at the wall */
const PLATE_MM = 90;
const SERVICE_MM = 900;
/** places that are looked at with all the checks, in all and for one room */
const TRIES = 10;
const EACH = 2;

const hits = (q: Rect, all: readonly Rect[]) => all.some((x) => intersectionArea(x, q) > HIT_MM2);
const grown = (r: Rect, n: number): Rect => ({ minX: r.minX - n, maxX: r.maxX + n, minY: r.minY - n, maxY: r.maxY + n });
type Side = 'N' | 'E' | 'S' | 'W';
const OUT = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } } as const;
const BACK = { N: 'S', S: 'N', E: 'W', W: 'E' } as const;
const NAMES = { N: 'north', E: 'east', S: 'south', W: 'west' } as const;

/** from which room one would go to it, the best first; null: not through that room */
function rank(r: RoomFacts): number | null {
  if (r.sleeps || r.kind === 'bathroom' || r.kind === 'theater' || isStorageRoom(r)) return null;
  const use = r.room.tag.use;
  if (r.kind === 'laundry' || ['utility', 'mudroom', 'circulation'].includes(use)) return 0;
  if (use === 'closet' || use === 'pantry') return null;
  return r.kind === 'other' ? 1 : r.kind === 'kitchen' ? 2 : 3;
}

const freeId = (d: Design, use: UnitUse) => {
  for (let n = 1; ; n++) if (!d.entities[`${use}-unit-${n}`]) return `${use}-unit-${n}`;
};
const rotOf = (type: FurnitureType, to: { x: number; y: number }) => ([0, 90, 180, 270] as Rotation[]).find((r) => furnitureFront(type, r).x === to.x && furnitureFront(type, r).y === to.y)!;

interface Site {
  r: Rect;
  /** the side of the new container the door is in, and where along that side, in plan */
  side: Side;
  at: number;
}

/** The design with the container, its door and what stands in it. */
function built(d: Design, wish: StorageWish, spec: SpecId, like: ContainerEntity, s: Site, id: string): Design {
  const lying = s.r.maxX - s.r.minX > s.r.maxY - s.r.minY;
  const name = UNIT_USES[wish.use].room;
  const box: ContainerEntity = { id, kind: 'container', levelId: like.levelId, spec, cx: (s.r.minX + s.r.maxX) / 2, cy: (s.r.minY + s.r.maxY) / 2, rot: lying ? 0 : 90, label: name, ...(like.finishes ? { finishes: like.finishes } : {}) };
  // the sides of a turned container are named as if it lay along x; offsets run clockwise round it
  const side = lying ? s.side : ({ E: 'N', S: 'E', W: 'S', N: 'W' } as const)[s.side];
  const offsetMm = Math.round({ N: s.at - s.r.minX, E: s.at - s.r.minY, S: s.r.maxX - s.at, W: s.r.maxY - s.at }[s.side]);
  const def = OPENING_DEFS[DOOR];
  const door: OpeningEntity = { id: `${id}-door`, kind: 'opening', levelId: like.levelId, type: DOOR, hostId: id, side, offsetMm, widthMm: def.widthMm, heightMm: def.heightMm, sillMm: def.sillMm };
  const next: Design = {
    ...d,
    entities: { ...d.entities, [id]: box, [door.id]: door },
    spaces: { ...d.spaces, [id]: { use: 'storage', name } },
    ...(d.intent?.needs.containers ? { intent: { ...d.intent, needs: { ...d.intent.needs, containers: { ...d.intent.needs.containers, want: d.intent.needs.containers.want + 1 } } } } : {}),
  };
  const f = designFacts(next);
  const room = f.rooms.find((r) => r.room.containerIds.includes(id));
  const floor = room?.finished?.rects[0];
  return floor ? { ...next, entities: { ...next.entities, ...contents(floor, wish, s, id, like.levelId) } } : next;
}

/** Whether a device is on that wall of the home, where a door in the middle of `at` would be. */
function atDoor(e: DeviceEntity, side: Side, edge: number, at: number): boolean {
  const def = deviceDef(e.type);
  if (def.mount !== 'wall') return false;
  const [along, across] = side === 'N' || side === 'S' ? [e.cx, e.cy] : [e.cy, e.cx];
  return Math.abs(across - edge) <= 200 && Math.abs(along - at) < clearMm(e);
}
/** from the middle of the door to the middle of a device beside it */
function clearMm(e: DeviceEntity): number {
  return Math.round(OPENING_DEFS[DOOR].widthMm / 2 + Math.max(150, deviceDef(e.type).size[0] / 2 + 50));
}
/**
 * Outlets and switches can go beside a door; with `units`, for when there is no other place, an indoor unit too, whose
 * lines then move with it. A panel, a water heater and what is locked stay where they are.
 */
const stays = (e: DeviceEntity, units: boolean) => !!e.locked || !(['outlet', 'switch'].includes(deviceDef(e.type).group) || (units && e.type === 'miniSplit'));

/** What may move on the wall of the home where the door comes slides along it, just clear of the door. Says what moved. */
function plateAside(d: Design, f: Facts, s: Site, levelId: string, units: boolean, withDoor: (d: Design) => Design): { next: Design; moved: string } {
  const flat = s.side === 'N' || s.side === 'S';
  const edge = { N: s.r.minY, S: s.r.maxY, W: s.r.minX, E: s.r.maxX }[s.side];
  const entities = { ...d.entities };
  const stands = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' && e.levelId === levelId ? [furnitureRect(e)] : []));
  let [plates, unitsMoved] = [0, 0];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'device' || e.levelId !== levelId || stays(e, units) || !atDoor(e, s.side, edge, s.at)) continue;
    const half = clearMm(e);
    const along = flat ? e.cx : e.cy;
    // the nearer side of the door, unless something stands before the wall there
    const near = along < s.at ? -1 : 1;
    const room = f.rooms.find((r) => r.devices.includes(e));
    const stillIn = (q: DeviceEntity) => !room || room.room.rects.some((r) => containsPt(r, { x: q.cx + facing(q.rot).x * 150, y: q.cy + facing(q.rot).y * 150 }));
    // a unit is wide and hangs high: along the wall to where it meets no cabinet, post or window
    const at = (t: number): Design => ({ ...d, entities: { ...d.entities, [e.id]: flat ? { ...e, cx: t } : { ...e, cy: t } } });
    const wide = e.type === 'miniSplit' ? [0, 150, 300, 450, 600, 900, 1200, 1500].flatMap((m) => [near, -near].map((k) => Math.round(s.at + k * (half + m)))).find((t) => stillIn(at(t).entities[e.id] as DeviceEntity) && !volumeClashes(at(t)).some((c) => c.a.id === e.id || c.b.id === e.id)) : undefined;
    // no such place on this wall: where the layout of heating and cooling puts a unit for this room, with the new door there
    if (e.type === 'miniSplit' && wide === undefined) {
      const bare = Object.fromEntries(Object.entries(entities).filter(([k]) => k !== e.id));
      const other = hvacLayout(withDoor({ ...d, entities: bare })).find((q) => q.type === 'miniSplit' && q.levelId === levelId && stillIn(q) && !volumeClashes({ ...d, entities: { ...d.entities, [e.id]: { ...e, cx: q.cx, cy: q.cy, rot: q.rot } } }).some((c) => c.a.id === e.id || c.b.id === e.id));
      if (other) {
        entities[e.id] = { ...e, cx: other.cx, cy: other.cy, rot: other.rot };
        unitsMoved++;
        continue;
      }
    }
    const [to = Math.round(s.at + near * half)] = wide !== undefined ? [wide] : [near, -near]
      .map((k) => Math.round(s.at + k * half))
      .filter((t) => !stands.some((q) => intersectionArea(q, flat ? { minX: t - 150, maxX: t + 150, minY: edge - 400, maxY: edge + 400 } : { minX: edge - 400, maxX: edge + 400, minY: t - 150, maxY: t + 150 }) > HIT_MM2));
    entities[e.id] = flat ? { ...e, cx: to } : { ...e, cy: to };
    if (e.type === 'miniSplit') unitsMoved++;
    else plates++;
  }
  const said = [
    ...(plates ? [plates === 1 ? 'one outlet or switch' : `${plates} outlets or switches`] : []),
    ...(unitsMoved ? [unitsMoved === 1 ? 'one indoor unit for heating and cooling with its lines' : `${unitsMoved} indoor units for heating and cooling with their lines`] : []),
  ];
  return said.length ? { next: { ...d, entities }, moved: `; moved aside for the door: ${said.join(' and ')}` } : { next: d, moved: '' };
}

/** Shelves along the long wall the door is not in; in a secure room the safe at the far end of it. */
function contents(floor: Rect, wish: StorageWish, s: Site, id: string, levelId: string): Record<string, FurnitureEntity> {
  const lying = floor.maxX - floor.minX > floor.maxY - floor.minY;
  const long = lying ? s.side === 'N' || s.side === 'S' : s.side === 'E' || s.side === 'W';
  const wall: Side = long ? BACK[s.side] : lying ? 'S' : 'E';
  const front = OUT[BACK[wall]];
  const [lo, hi] = lying ? [floor.minX, floor.maxX] : [floor.minY, floor.maxY];
  const out: Record<string, FurnitureEntity> = {};
  // a door in an end wall swings over the floor beside it
  const doorEnd = long ? null : s.side === 'W' || s.side === 'N' ? 'lo' : 'hi';
  const from = lo + (doorEnd === 'lo' ? 1100 : GAP_MM);
  const to = hi - (doorEnd === 'hi' ? 1100 : GAP_MM);
  const put = (type: FurnitureType, along: number, n: number) => {
    const { widthMm: w, depthMm: deep } = FURNITURE_DEFS[type];
    const [a, b] = [along + w / 2, wall === 'N' ? floor.minY + GAP_MM + deep / 2 : wall === 'S' ? floor.maxY - GAP_MM - deep / 2 : wall === 'W' ? floor.minX + GAP_MM + deep / 2 : floor.maxX - GAP_MM - deep / 2];
    const e: FurnitureEntity = { id: `${id}-${type}-${n}`, kind: 'furniture', levelId, type, cx: Math.round(lying ? a : b), cy: Math.round(lying ? b : a), rot: rotOf(type, front) };
    out[e.id] = e;
    return along + w + GAP_MM;
  };
  let at = from;
  let end = to;
  if (wish.use === 'safe') {
    const w = FURNITURE_DEFS.gunSafe.widthMm;
    // away from the door
    const low = doorEnd === 'hi' || (doorEnd === null && s.at > (lo + hi) / 2);
    if (low) at = put('gunSafe', from, 1);
    else {
      put('gunSafe', to - w, 1);
      end = to - w - GAP_MM;
    }
  }
  const shelf = FURNITURE_DEFS.storageShelves.widthMm;
  // a secure room keeps free wall for cabinets of the owner's own
  const most = wish.use === 'safe' ? 2 : 20;
  for (let n = 1; n <= most && at + shelf <= end; n++) at = put('storageShelves', at, n);
  return out;
}

const sizeOf = (like: ContainerEntity, ft: 20 | 40): SpecId => `${ft}${like.spec !== 'custom' && !CONTAINER_SPECS[like.spec].highCube ? 'std' : 'hc'}` as SpecId;

/** Places against the outside walls of the home, a few for each room one could go from. */
function joinedSites(f: Facts, wish: StorageWish, held: Set<string>, units: boolean): { room: RoomFacts; rank: number; like: ContainerEntity; spec: SpecId; site: Site }[] {
  const d = f.d;
  const ground = d.levels[0]?.id;
  const here = Object.values(d.entities).filter((e) => e.levelId === ground);
  const solid = here.flatMap((e) => (e.kind === 'container' || e.kind === 'outdoor' ? (entityRect(d, e) ?? []) : []));
  const stands = here.flatMap((e) => (e.kind === 'furniture' ? [furnitureRect(e)] : e.kind === 'outdoor' && e.type === 'stairsInterior' ? [entityRect(d, e)!] : []));
  // outlets and switches where the door would be; outdoor lights and heat pumps where the container would be
  const shells = here.flatMap((e) => (e.kind === 'container' ? [containerRect(e)] : []));
  const spots = here.flatMap((e) => {
    if (e.kind !== 'device') return [];
    const n = facing(e.rot);
    const p = { x: e.cx + n.x * 150, y: e.cy + n.y * 150 };
    return [{ at: { minX: e.cx, maxX: e.cx, minY: e.cy, maxY: e.cy }, indoors: shells.some((q) => containsPt(q, p)) }];
  });
  const fixed = here.filter((e): e is DeviceEntity => e.kind === 'device' && stays(e, units));
  const plates = spots.flatMap((q) => (q.indoors ? [grown(q.at, PLATE_MM)] : []));
  const outside = spots.flatMap((q) => (q.indoors ? [] : [grown(q.at, SERVICE_MM)]));
  // before windows and doors to the outdoors: not built over and not built up
  const views = f.openings.flatMap((o) => {
    if (!o.outside || o.o.levelId !== ground || !o.beyond) return [];
    const n = { x: Math.sign(Math.round(o.beyond.x - o.at.x)), y: Math.sign(Math.round(o.beyond.y - o.at.y)) };
    const w = o.o.widthMm / 2;
    const [x, y] = [o.at.x, o.at.y];
    return [n.x ? { minX: Math.min(x, x + n.x * OUTDOORS_MM), maxX: Math.max(x, x + n.x * OUTDOORS_MM), minY: y - w, maxY: y + w } : { minX: x - w, maxX: x + w, minY: Math.min(y, y + n.y * OUTDOORS_MM), maxY: Math.max(y, y + n.y * OUTDOORS_MM) }];
  });
  const doorW = OPENING_DEFS[DOOR].widthMm;
  const out: { room: RoomFacts; rank: number; like: ContainerEntity; spec: SpecId; site: Site; off: number }[] = [];
  for (const room of f.rooms) {
    const k = rank(room);
    if (k === null || room.room.levelId !== ground) continue;
    const found: typeof out = [];
    for (const cid of [...room.room.containerIds].sort()) {
      const host = d.entities[cid];
      if (host?.kind !== 'container' || host.spec === 'custom') continue;
      const h = containerRect(host);
      const spec = sizeOf(host, wish.lengthFt);
      const { lengthMm: L, widthMm: W } = CONTAINER_SPECS[spec].external;
      for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
        const flat = side === 'N' || side === 'S';
        const edge = { N: h.minY, S: h.maxY, W: h.minX, E: h.maxX }[side];
        const [lo, hi] = flat ? [h.minX, h.maxX] : [h.minY, h.maxY];
        const out1 = side === 'N' || side === 'W' ? -1 : 1;
        // beside the wall, or standing out from it
        for (const [run, deep] of [[L, W], [W, L]] as const) {
          for (let start = lo - run + doorW + 2 * BESIDE_MM; start <= hi - doorW - 2 * BESIDE_MM; start += ALONG_MM) {
            const [a, b] = out1 < 0 ? [edge - deep, edge] : [edge, edge + deep];
            const r: Rect = flat ? { minX: start, maxX: start + run, minY: a, maxY: b } : { minX: a, maxX: b, minY: start, maxY: start + run };
            if (hits(r, solid) || hits(r, views) || hits(r, outside)) continue;
            // the door: clear of the corner posts of both, with floor before it in this room
            const [d0, d1] = [Math.max(lo, start) + BESIDE_MM + doorW / 2, Math.min(hi, start + run) - BESIDE_MM - doorW / 2];
            const mid = (d0 + d1) / 2;
            const at = Array.from({ length: Math.max(1, Math.floor((d1 - d0) / ALONG_MM) + 1) }, (_, n) => d0 + n * ALONG_MM)
              .concat(d1)
              .filter((t) => t >= d0 && t <= d1)
              .sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))
              .filter((t) => {
                const [p, q] = out1 < 0 ? [edge, edge + BEFORE_MM] : [edge - BEFORE_MM, edge];
                const z: Rect = flat ? { minX: t - doorW / 2, maxX: t + doorW / 2, minY: p, maxY: q } : { minX: p, maxX: q, minY: t - doorW / 2, maxY: t + doorW / 2 };
                // less the wall itself, which is no floor
                const inside = room.room.rects.reduce((n, x) => n + intersectionArea(x, z), 0);
                return inside >= doorW * (BEFORE_MM - 160) && !hits(z, stands);
              })
              // `held`: what the owner locked and what kept a door away
              .filter((t) => {
                const by = fixed.filter((e) => atDoor(e, side, edge, t));
                for (const e of by) if (e.locked) held.add(e.id);
                return !by.length;
              })
              .map((t) => ({ t, plate: hits(flat ? { minX: t - doorW / 2, maxX: t + doorW / 2, minY: edge - 200, maxY: edge + 200 } : { minX: edge - 200, maxX: edge + 200, minY: t - doorW / 2, maxY: t + doorW / 2 }, plates) }))
              .sort((p, q) => Number(p.plate) - Number(q.plate))[0]?.t;
            if (at === undefined) continue;
            found.push({ room, rank: k, like: host, spec, site: { r, side: BACK[side], at }, off: Math.abs(start + run / 2 - (lo + hi) / 2) + (run === L ? 0 : 1500) });
          }
        }
      }
    }
    // not twice nearly the same place
    const kept: typeof out = [];
    for (const x of found.sort((p, q) => p.off - q.off)) if (kept.length < EACH && kept.every((y) => y.site.side !== x.site.side)) kept.push(x);
    out.push(...kept);
  }
  return out.sort((p, q) => p.rank - q.rank || p.off - q.off);
}

/** Free ground about 10 ft from the home, on each of its sides. */
function separateSites(f: Facts, wish: StorageWish): { like: ContainerEntity; spec: SpecId; site: Site }[] {
  const d = f.d;
  const ground = d.levels[0]?.id;
  const here = Object.values(d.entities).filter((e) => e.levelId === ground);
  const boxes = here.filter((e): e is ContainerEntity => e.kind === 'container');
  if (!boxes.length) return [];
  const homes = boxes.map((c) => containerRect(c));
  const solid = here.flatMap((e) => (e.kind === 'outdoor' ? (entityRect(d, e) ?? []) : e.kind === 'device' ? [grown({ minX: e.cx, maxX: e.cx, minY: e.cy, maxY: e.cy }, SERVICE_MM)] : []));
  const all: Rect = { minX: Math.min(...homes.map((q) => q.minX)), maxX: Math.max(...homes.map((q) => q.maxX)), minY: Math.min(...homes.map((q) => q.minY)), maxY: Math.max(...homes.map((q) => q.maxY)) };
  const mid = { x: (all.minX + all.maxX) / 2, y: (all.minY + all.maxY) / 2 };
  const like = boxes.find((c) => c.spec !== 'custom') ?? boxes[0]!;
  const spec = sizeOf(like, wish.lengthFt);
  const { lengthMm: L, widthMm: W } = CONTAINER_SPECS[spec].external;
  const doorW = OPENING_DEFS[DOOR].widthMm;
  const out: { like: ContainerEntity; spec: SpecId; site: Site; far: number }[] = [];
  for (const side of ['E', 'W', 'S', 'N'] as Side[]) {
    const flat = side === 'N' || side === 'S';
    let best: (typeof out)[number] | null = null;
    for (let gap = APART_MM; gap <= 5 * APART_MM && !best; gap += APART_MM / 2)
      for (const [run, deep] of [[L, W], [W, L]] as const) {
        const [lo, hi] = flat ? [all.minX, all.maxX] : [all.minY, all.maxY];
        const c = (lo + hi) / 2;
        for (const start of [lo, c - run / 2, hi - run]) {
          const edge = { N: all.minY - gap, S: all.maxY + gap, W: all.minX - gap, E: all.maxX + gap }[side];
          const [a, b] = side === 'N' || side === 'W' ? [edge - deep, edge] : [edge, edge + deep];
          const r: Rect = flat ? { minX: start, maxX: start + run, minY: a, maxY: b } : { minX: a, maxX: b, minY: start, maxY: start + run };
          // clear ground before the door, on the side towards the home
          if (hits(grown(r, 300), [...solid, ...homes])) continue;
          const at = start + run / 2;
          const o = OUT[BACK[side]];
          const [x, y] = flat ? [at, edge] : [edge, at];
          const way = { minX: Math.min(x - (flat ? doorW / 2 : 0), x + o.x * OUTDOORS_MM), maxX: Math.max(x + (flat ? doorW / 2 : 0), x + o.x * OUTDOORS_MM), minY: Math.min(y - (flat ? 0 : doorW / 2), y + o.y * OUTDOORS_MM), maxY: Math.max(y + (flat ? 0 : doorW / 2), y + o.y * OUTDOORS_MM) };
          if (hits(way, solid)) continue;
          const far = Math.hypot((r.minX + r.maxX) / 2 - mid.x, (r.minY + r.maxY) / 2 - mid.y);
          if (!best || far < best.far) best = { like, spec, site: { r, side: BACK[side], at }, far };
        }
      }
    if (best) out.push(best);
  }
  return out.sort((p, q) => p.far - q.far);
}

/** Places for the container that cause nothing new in the checks; with `first`, the first one is enough. */
export function* placingStorage(d: Design, wish: StorageWish, first = false): Generator<string, StoragePlaces> {
  const f = designFacts(d);
  const id = freeId(d, wish.use);
  const what = `${UNIT_USES[wish.use].label}, ${wish.lengthFt} ft`;
  const before: RuleCounts = ruleCounts(d);
  const places: StoragePlace[] = [];
  let wrong: string | undefined;
  const look = (next: Design, label: string) => {
    const found = newlyFound(before, next);
    if (found.length) wrong ??= found[0]!.text;
    else places.push({ id: `${places.length + 1}`, label, next });
    return !found.length;
  };
  if (!f.rooms.length) return { places, why: 'There is no home to place it beside: place a container first.' };
  if (wish.place === 'joined') {
    const done = new Set<string>();
    const held = new Set<string>();
    // an indoor unit stays where it is while there is another place
    for (const units of [false, true]) {
      if (places.length) break;
      for (const s of joinedSites(f, wish, held, units).slice(0, TRIES)) {
        if (done.has(s.room.room.key)) continue;
        yield `a place beside ${s.room.name}`;
        const aside = plateAside(d, f, s.site, s.like.levelId, units, (x) => built(x, wish, s.spec, s.like, s.site, id));
        if (!look(built(aside.next, wish, s.spec, s.like, s.site, id), `${what}, joined on the ${NAMES[BACK[s.site.side]]} side, reached from ${s.room.name}${aside.moved}`)) continue;
        done.add(s.room.room.key);
        if (first) break;
      }
    }
    if (places.length) return { places };
    const names = [...new Set([...held].map((k) => d.entities[k]!).flatMap((e) => (e.kind === 'device' ? [inText(deviceDef(e.type).label)] : [])))];
    const locked = names.length ? ` Something locked is in the way of a door: ${names.join(', ')}. Unlock it to have more places looked at.` : '';
    return { places, why: (wrong ? `No place beside the home works. The nearest one: ${wrong}` : 'No outside wall is free for it: windows, doors, decks, devices or furniture are in the way everywhere. It can be set apart from the home.') + locked };
  }
  for (const s of separateSites(f, wish)) {
    yield `the ground on the ${NAMES[BACK[s.site.side]]} side`;
    if (look(built(d, wish, s.spec, s.like, s.site, id), `${what}, set apart on the ${NAMES[BACK[s.site.side]]} side, with its own door outdoors`) && first) break;
  }
  return places.length ? { places } : { places, why: wrong ? `No place near the home works. The nearest one: ${wrong}` : 'There is no free ground near the home for it.' };
}

/** The containers wished for, one after the other, each at its best place. One that cannot be joined is set apart, and that is said. */
export function* withStorageUnits(d: Design, wishes: readonly StorageWish[]): Generator<string, { design: Design; changes: string[] }> {
  let design = d;
  const changes: string[] = [];
  for (const w of wishes.slice(0, STORAGE_MOST)) {
    let r = yield* placingStorage(design, w, true);
    let said = '';
    if (!r.places.length && w.place === 'joined') {
      r = yield* placingStorage(design, { ...w, place: 'separate' }, true);
      said = ' (no outside wall was free to join it to)';
    }
    const p = r.places[0];
    if (p) design = p.next;
    changes.push(p ? `${p.label}${said}` : `Not placed: ${UNIT_USES[w.use].label}, ${w.lengthFt} ft. ${r.why ?? ''}`.trim());
  }
  return { design, changes };
}
