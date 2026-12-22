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
  type FurnitureType,
} from '@contain3r/model/v4';
import { interiorRect } from '@contain3r/geometry';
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
