/**
 * Checks shared by the sample and wizard tests: furniture clear of walls, stairs, door leaves and
 * other furniture; everything reachable on foot from the walk start (the doors open); no item
 * facing into a wall it stands against.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CONTAINER_SPECS,
  FURNITURE_DEFS,
  OPENING_DEFS,
  furnitureDims,
  levelElevationsMm,
  openingFrame,
  placementProblems,
  type ContainerEntity,
  type Design,
  type FurnitureEntity,
  type FurnitureType,
} from '@contain3r/model/v4';
import { containerRect, detectRooms, detectSpaces, entityRect, interiorRect, openingHost, openingPlacement, type Room } from '@contain3r/geometry';
import { roomOf } from '@contain3r/engine';
import {
  DEFAULT_WALK,
  blockedAt,
  buildCollisionWorld,
  findStart,
  furnitureTurned,
  groundAt,
  normaliseModel,
  proceduralFurniture,
  type Collider,
  type CollisionWorld,
} from '../src/index.js';

const SOLID = new Set(['container', 'frame', 'lining', 'trim', 'door', 'window', 'wall', 'stair', 'furniture']);

function overlaps(a: Collider, b: Collider) {
  const e = 1; // touching is fine
  return (
    a.minX < b.maxX - e &&
    b.minX < a.maxX - e &&
    a.minZ < b.maxZ - e &&
    b.minZ < a.maxZ - e &&
    a.y0 < b.y1 - e &&
    b.y0 < a.y1 - e
  );
}

export function allDoors(d: Design) {
  return new Set(
    Object.values(d.entities)
      .filter((e) => e.kind === 'opening' && e.type.toLowerCase().includes('door'))
      .map((e) => e.id),
  );
}

/** Breadth-first search over a plan grid: where can the walker stand, starting from findStart? */
export function reachable(w: CollisionWorld, d: Design, gridMm = 125) {
  const p = DEFAULT_WALK;
  const s = findStart(w, d);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const e of Object.values(d.entities))
    if ('cx' in e) {
      xs.push(e.cx);
      ys.push(e.cy);
    }
  const minX = Math.min(...xs) - 12000;
  const maxX = Math.max(...xs) + 12000;
  const minZ = Math.min(...ys) - 8000;
  const maxZ = Math.max(...ys) + 8000;
  const seen = new Set<string>();
  const out: { x: number; z: number; feet: number }[] = [];
  const key = (x: number, z: number, f: number) =>
    `${Math.round(x / gridMm)},${Math.round(z / gridMm)},${Math.round(f / 40)}`;
  const queue: { x: number; z: number; feet: number }[] = [{ x: s.x, z: s.z, feet: s.feet }];
  seen.add(key(s.x, s.z, s.feet));
  while (queue.length) {
    const c = queue.pop()!;
    out.push(c);
    for (const [dx, dz] of [
      [gridMm, 0],
      [-gridMm, 0],
      [0, gridMm],
      [0, -gridMm],
    ] as const) {
      const x = c.x + dx;
      const z = c.z + dz;
      if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
      const feet = groundAt(w, x, z, c.feet + p.stepMm, p.radiusMm);
      if (blockedAt(w, x, z, feet, p)) continue;
      // head room over the whole move (a ceiling between the two points)
      if (blockedAt(w, (x + c.x) / 2, (z + c.z) / 2, Math.max(feet, c.feet), p)) continue;
      const k = key(x, z, feet);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x, z, feet });
    }
  }
  return out;
}

/** Furniture that overlaps a wall, stair, open door leaf or other furniture ("a × b (bucket)"). */
export function furnitureClashes(d: Design): string[] {
  const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
  const bad: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'furniture') continue;
    for (const c of w.colliders(e.id))
      for (const o of w.query((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, Math.max(c.maxX - c.minX, c.maxZ - c.minZ)))
        if (o.entityId !== e.id && SOLID.has(o.bucket) && overlaps(c, o)) bad.push(`${e.id} × ${o.entityId} (${o.bucket})`);
  }
  return bad;
}

/** Furniture in front of a window or in a doorway (owner request 2026-12-22). */
export function inTheWay(d: Design): string[] {
  return placementProblems(d).map((p) => `${p.furnitureId} covers ${p.coversMm} mm of ${p.openingId}`);
}

/** Beds in a room without a window: no window of the container is in a straight line, clear of walls. */
export function bedsWithoutWindow(d: Design): string[] {
  const es = Object.values(d.entities);
  const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
  return es.flatMap((b) => {
    if (b.kind !== 'furniture' || !b.type.startsWith('bed')) return [];
    const seen = es.some((o) => {
      if (o.kind !== 'opening' || o.hostId === null || o.levelId !== b.levelId || OPENING_DEFS[o.type].kind !== 'window') return false;
      const p = openingFrame(d, o)!;
      const x = p.cx - p.nx * 200;
      const y = p.cy - p.ny * 200;
      if (Math.hypot(x - b.cx, y - b.cy) > 5000) return false;
      return !es.some(
        (w) =>
          w.kind === 'wall' &&
          w.levelId === b.levelId &&
          side(w.x1, w.y1, w.x2, w.y2, x, y) !== side(w.x1, w.y1, w.x2, w.y2, b.cx, b.cy) &&
          side(x, y, b.cx, b.cy, w.x1, w.y1) !== side(x, y, b.cx, b.cy, w.x2, w.y2),
      );
    });
    return seen ? [] : [b.id];
  });
}

/** Containers and furniture the walker cannot reach on foot from the walk start, doors open. */
export function unreachable(d: Design): string[] {
  const w = buildCollisionWorld(d, { openDoors: allDoors(d) });
  const pts = reachable(w, d);
  const elev = levelElevationsMm(d);
  const lvl = new Map(d.levels.map((l, i) => [l.id, elev[i]!]));
  const missing: string[] = [];
  for (const e of Object.values(d.entities)) {
    const base = lvl.get(e.levelId)!;
    const onFloor = (f: number) => f >= base && f < base + 600;
    if (e.kind === 'container') {
      const s = CONTAINER_SPECS[e.spec as keyof typeof CONTAINER_SPECS].external;
      const [sx, sy] = e.rot === 90 || e.rot === 270 ? [s.widthMm, s.lengthMm] : [s.lengthMm, s.widthMm];
      const hit = pts.some((q) => onFloor(q.feet) && Math.abs(q.x - e.cx) < sx / 2 - 300 && Math.abs(q.z - e.cy) < sy / 2 - 300);
      if (!hit) missing.push(e.id);
    }
    if (e.kind === 'furniture') {
      const c = w.colliders(e.id)[0]!;
      const reach = 600;
      const hit = pts.some((q) => onFloor(q.feet) && q.x > c.minX - reach && q.x < c.maxX + reach && q.z > c.minZ - reach && q.z < c.maxZ + reach);
      if (!hit) missing.push(e.id);
    }
  }
  return missing;
}

/** Model size [x, height, depth] of each furniture type as drawn: vendored GLB, else procedural. */
export function modelSizes(): Map<FurnitureType, readonly number[]> {
  const man = JSON.parse(readFileSync(resolve(__dirname, '../../../apps/web/assets/models/manifest.json'), 'utf8')) as {
    models: Record<string, { sizeMm: [number, number, number] }>;
  };
  const out = new Map<FurnitureType, readonly number[]>();
  for (const t of Object.keys(FURNITURE_DEFS) as FurnitureType[]) {
    const g = man.models[t];
    if (g) out.set(t, [g.sizeMm[0], g.sizeMm[2], g.sizeMm[1]]); // manifest: [x, depth, height]
    else {
      const p = proceduralFurniture(t);
      if (p) out.set(t, normaliseModel(p).sizeMm);
    }
  }
  return out;
}

/** Items within 200 mm of a wall on their front axis that face into that nearer wall. */
export function facingWalls(d: Design, sizes: Map<FurnitureType, readonly number[]>): string[] {
  const turned = (t: FurnitureType) => {
    const m = sizes.get(t);
    return m ? furnitureTurned(furnitureDims({ type: t }), m) : false;
  };
  const boxes = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
  const bad: string[] = [];
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'furniture' || !sizes.has(e.type)) continue;
    const box = boxes.find((c) => {
      if (c.levelId !== e.levelId) return false;
      const r = interiorRect(c);
      return e.cx > r.minX && e.cx < r.maxX && e.cy > r.minY && e.cy < r.maxY;
    });
    if (!box) continue;
    const ir = interiorRect(box);
    const r = { minX: ir.minX + 64, maxX: ir.maxX - 64, minY: ir.minY + 64, maxY: ir.maxY - 64 };
    const def = FURNITURE_DEFS[e.type];
    const q = e.rot === 90 || e.rot === 270;
    const hx = (q ? def.depthMm : def.widthMm) / 2;
    const hy = (q ? def.widthMm : def.depthMm) / 2;
    // front at rotation 0 is -y (+x when turned), turning with the item (render3d furnitureModelParts)
    const k = ((e.rot + (turned(e.type) ? 90 : 0)) % 360) as 0 | 90 | 180 | 270;
    const toN = e.cy - hy - r.minY;
    const toS = r.maxY - (e.cy + hy);
    const toW = e.cx - hx - r.minX;
    const toE = r.maxX - (e.cx + hx);
    const [ahead, behind] = k === 0 ? [toN, toS] : k === 90 ? [toE, toW] : k === 180 ? [toS, toN] : [toW, toE];
    if (ahead <= 200 && ahead < behind) bad.push(`${e.id} (rot ${e.rot}) faces a wall ${Math.round(ahead)} mm away`);
  }
  return bad;
}

const BED = /^bed/;
const SEAT = /^(sofa|loveseat|armchair|theaterSeats)$/;
/** a bed in a room larger than this stands in the open: it wants walls */
const BEDROOM_MAX_MM2 = 26e6;

/**
 * Does the home make sense to live in? (owner request 2026-12-23) Rooms by their furniture and how
 * they connect: a basin in every toilet room, a whole kitchen, bedrooms with walls, a toilet indoors
 * for every bed, no way to a bedroom only through another one, a TV with seats at a distance, a
 * table to eat at, enough toilets, and no large room left empty.
 */
export function senseProblems(d: Design): string[] {
  const out: string[] = [];
  const rooms = detectRooms(d, detectSpaces(d)).rooms;
  const es = Object.values(d.entities);
  const inside = new Map<Room, FurnitureEntity[]>(rooms.map((r) => [r, []]));
  for (const e of es) if (e.kind === 'furniture') { const r = roomOf(rooms, e.levelId, { x: e.cx, y: e.cy }); if (r) inside.get(r)!.push(e); }
  const has = (r: Room, t: RegExp | string) => inside.get(r)!.some((f) => (typeof t === 'string' ? f.type === t : t.test(f.type)));
  const name = (r: Room) => `${r.levelId} ${r.containerIds.join('+')} (${Math.round(r.areaMm2 / 1e6)} m2)`;
  const beds = rooms.filter((r) => has(r, BED));
  const toilets = rooms.filter((r) => has(r, 'toilet'));

  for (const r of toilets) if (!has(r, /^vanity/)) out.push(`no basin: ${name(r)}`);
  for (const r of rooms) if (has(r, 'stove') || has(r, 'fridge')) for (const t of ['stove', 'fridge', 'sink']) if (!has(r, t)) out.push(`kitchen without ${t}: ${name(r)}`);
  for (const r of beds) if (r.areaMm2 > BEDROOM_MAX_MM2 || (has(r, 'stove') && r.areaMm2 > 15e6)) out.push(`bed in the open: ${name(r)}`);
  if (toilets.length < Math.ceil(beds.length / 3)) out.push(`${toilets.length} toilets for ${beds.length} bedrooms`);

  // a TV has a seat in front of it, neither pressed against it nor across the house
  for (const [r, fs] of inside)
    for (const tv of fs.filter((f) => f.type === 'tvStand')) {
      const a = entityRect(d, tv)!;
      const wide = a.maxX - a.minX >= a.maxY - a.minY;
      const gaps = fs.filter((f) => SEAT.test(f.type)).flatMap((f) => {
        const b = entityRect(d, f)!;
        const beside = wide ? Math.max(a.minX, b.minX) < Math.min(a.maxX, b.maxX) : Math.max(a.minY, b.minY) < Math.min(a.maxY, b.maxY);
        return beside ? [wide ? Math.max(b.minY - a.maxY, a.minY - b.maxY) : Math.max(b.minX - a.maxX, a.minX - b.maxX)] : [];
      });
      if (!gaps.some((g) => g >= 700 && g <= 5000)) out.push(`TV without a seat in front of it: ${name(r)} gaps ${gaps.map(Math.round).join()}`);
    }
  // furniture for the floor there is: one item for every 14 m2 of a large room, its halls included
  for (const r of rooms) if (r.areaMm2 > 25e6 && inside.get(r)!.filter((f) => !/Chair$/.test(f.type)).length < Math.floor(r.areaMm2 / 14e6)) out.push(`empty: ${name(r)} has ${inside.get(r)!.length} items`);

  // how the rooms connect: doors in walls and shared container walls, and interior stairs
  const links: [Room, Room][] = [];
  const entries = new Set<Room>();
  const boxes = es.flatMap((e) => (e.kind === 'container' ? [{ level: e.levelId, r: containerRect(e) }] : []));
  for (const o of es) {
    if (o.kind !== 'opening' || OPENING_DEFS[o.type].kind !== 'door') continue;
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) continue;
    const [a, b] = [450, -450].map((s) => {
      const q = { x: p.center.x + p.normal.x * s, y: p.center.y + p.normal.y * s };
      return boxes.some((x) => x.level === o.levelId && q.x > x.r.minX && q.x < x.r.maxX && q.y > x.r.minY && q.y < x.r.maxY) ? roomOf(rooms, o.levelId, q) : null;
    });
    if (a && b && a !== b) links.push([a, b]);
    else if (a !== b) entries.add((a ?? b)!);
  }
  for (const e of es) {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior') continue;
    const up = d.levels[d.levels.findIndex((l) => l.id === e.levelId) + 1]?.id;
    const at = [roomOf(rooms, e.levelId, { x: e.cx, y: e.cy }), up ? roomOf(rooms, up, { x: e.cx, y: e.cy }) : null];
    if (at[0] && at[1]) links.push([at[0], at[1]]);
  }
  const from = (start: readonly Room[], through: (r: Room) => boolean) => {
    const seen = new Set(start);
    const todo = [...start];
    while (todo.length) {
      const r = todo.pop()!;
      if (!start.includes(r) && !through(r)) continue;
      for (const [a, b] of links) for (const [p, q] of [[a, b], [b, a]] as const) if (p === r && !seen.has(q)) { seen.add(q); todo.push(q); }
    }
    return seen;
  };
  for (const r of beds) {
    const home = from([r], () => true);
    if (![...home].some((x) => has(x, 'toilet'))) out.push(`no toilet without going outside: ${name(r)}`);
    if ([...home].filter((x) => has(x, BED)).length > 1 && ![...home].some((x) => has(x, /^diningTable|^barStool/))) out.push(`nowhere to eat: ${name(r)}`);
    if (entries.has(r) && home.size > 1) continue;
    const doors = [...entries].filter((x) => home.has(x) && !has(x, BED));
    if (home.size > 1 && doors.length && !from(doors, (x) => !has(x, BED) && !has(x, 'toilet')).has(r)) out.push(`only through another bedroom or a bathroom: ${name(r)}`);
  }
  // a bathroom shared by several bedrooms is not inside one of them
  if (beds.length > 1) for (const r of beds) {
    const home = from([r], () => true);
    const free = from([r], (x) => x === r || !has(x, BED));
    if ([...home].some((x) => has(x, 'toilet')) && ![...free].some((x) => has(x, 'toilet'))) out.push(`its toilet is through another bedroom: ${name(r)}`);
  }
  return out;
}
