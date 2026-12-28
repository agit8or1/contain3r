/**
 * First-person walkthrough physics (pure, no three.js, millimetres and seconds).
 *
 * Collision world: the SAME parts the renderer draws (entityParts of every entity, with the open
 * doors of the view), turned into oriented boxes at their level's elevation. Each wall segment,
 * lining, frame member, door leaf, window pane, stair tread and furniture item is its own box, so
 * the hollow interiors, the cut openings and the open or closed doors collide exactly as drawn.
 * Pitched roofs (drawn as their own meshes) are not walkable. A uniform grid finds the boxes
 * near the walker.
 *
 * Walker: a vertical capsule approximated by a circle in plan (radius) between the feet and the
 * head (height). Each step is split into substeps short enough that no substep moves more than
 * 40 % of the radius, so a slow frame cannot tunnel through a wall. Per substep: horizontal move,
 * push out of every box that overlaps the body above step height (sliding along walls),
 * then gravity, landing on the highest surface under the body that is at most one step above the
 * feet (stairs), snapping down small steps while walking, and stopping the head at ceilings.
 */
import { levelElevationsMm, levelHeightsMm, OPENING_DEFS, stairUp, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { entityRect, openingHost, openingPlacement } from '@contain3r/geometry';
import { entityParts, isInteriorStair, partsContext, type Bucket, type Part } from './parts.js';

export interface Collider {
  entityId: string;
  bucket: Bucket;
  cx: number;
  cz: number;
  /** half sizes along the local axes */
  hx: number;
  hz: number;
  /** cos and sin of rotY (see parts.ts for the convention) */
  c: number;
  s: number;
  /** world heights (mm) */
  y0: number;
  y1: number;
  /** query de-duplication stamp (internal) */
  mark?: number;
  /** plan bounds (for the grid) */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const GRID_MM = 2000;

export function partCollider(entityId: string, p: Part, elevationMm: number): Collider {
  const c = Math.cos(p.rotY);
  const s = Math.sin(p.rotY);
  const hx = p.sx / 2;
  const hz = p.sz / 2;
  const ex = Math.abs(hx * c) + Math.abs(hz * s);
  const ez = Math.abs(hx * s) + Math.abs(hz * c);
  return { entityId, bucket: p.bucket, cx: p.cx, cz: p.cz, hx, hz, c, s, y0: elevationMm + p.y0, y1: elevationMm + p.y0 + p.sy, minX: p.cx - ex, maxX: p.cx + ex, minZ: p.cz - ez, maxZ: p.cz + ez };
}

export class CollisionWorld {
  private byEntity = new Map<string, Collider[]>();
  private cells = new Map<string, Set<Collider>>();
  count = 0;

  private keys(c: Collider): string[] {
    const out: string[] = [];
    for (let i = Math.floor(c.minX / GRID_MM); i <= Math.floor(c.maxX / GRID_MM); i++) for (let j = Math.floor(c.minZ / GRID_MM); j <= Math.floor(c.maxZ / GRID_MM); j++) out.push(`${i},${j}`);
    return out;
  }
  /** Replace an entity's colliders. */
  set(entityId: string, cs: readonly Collider[]) {
    for (const c of this.byEntity.get(entityId) ?? []) {
      for (const k of this.keys(c)) this.cells.get(k)?.delete(c);
      this.count--;
    }
    if (!cs.length) {
      this.byEntity.delete(entityId);
      return;
    }
    this.byEntity.set(entityId, [...cs]);
    for (const c of cs) {
      for (const k of this.keys(c)) {
        let s = this.cells.get(k);
        if (!s) this.cells.set(k, (s = new Set()));
        s.add(c);
      }
      this.count++;
    }
  }
  private stamp = 0;
  /** Colliders whose plan bounds meet the square [x ± r] × [z ± r]. */
  query(x: number, z: number, r: number): Collider[] {
    const out: Collider[] = [];
    const st = ++this.stamp;
    const i0 = Math.floor((x - r) / GRID_MM);
    const i1 = Math.floor((x + r) / GRID_MM);
    const j0 = Math.floor((z - r) / GRID_MM);
    const j1 = Math.floor((z + r) / GRID_MM);
    const single = i0 === i1 && j0 === j1; // one cell: nothing to de-duplicate
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const cell = this.cells.get(`${i},${j}`);
        if (!cell) continue;
        for (const c of cell) {
          if (c.maxX < x - r || c.minX > x + r || c.maxZ < z - r || c.minZ > z + r) continue;
          if (!single) {
            if (c.mark === st) continue;
            c.mark = st;
          }
          out.push(c);
        }
      }
    return out;
  }
  colliders(entityId: string): readonly Collider[] {
    return this.byEntity.get(entityId) ?? [];
  }
  entityIds(): IterableIterator<string> {
    return this.byEntity.keys();
  }
}

export interface WorldOptions {
  openDoors?: ReadonlySet<string>;
  detail?: 'full' | 'simple';
  /** a guard round the open side of stairs on the floor above, as every built home has one: nobody gets along its edge */
  guards?: boolean;
}

/** Colliders of one entity, from its parts at its level's elevation. */
export function entityColliders(doc: Design, id: string, opts: WorldOptions = {}, cache?: { elev: Map<string, number>; heights: Map<string, number>; ctx: ReturnType<typeof partsContext> }): Collider[] {
  const e = doc.entities[id];
  if (!e || e.kind === 'device') return []; // plates and lights never stop a walk
  const c = cache ?? worldCache(doc, opts);
  const out: Collider[] = [];
  for (const p of entityParts(doc, e, c.heights.get(e.levelId) ?? 2896, c.ctx)) if (p.bucket !== 'gable') out.push(partCollider(id, p, c.elev.get(e.levelId) ?? 0));
  if (opts.guards && isInteriorStair(e)) out.push(...stairGuards(doc, e, c.elev));
  return out;
}

const GUARD_MM = 40;
const GUARD_HIGH_MM = 1000;
/** Along both sides of the opening over the stairs and across its low end, outside the steps; the head is open. */
function stairGuards(doc: Design, e: OutdoorEntity, elev: ReadonlyMap<string, number>): Collider[] {
  const above = doc.levels[doc.levels.findIndex((l) => l.id === e.levelId) + 1];
  const floor = above && elev.get(above.id);
  if (floor === undefined) return [];
  const q = entityRect(doc, e)!;
  const up = stairUp(e.rot);
  const box = (minX: number, maxX: number, minZ: number, maxZ: number): Collider => ({
    entityId: e.id, bucket: 'stair', cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, hx: (maxX - minX) / 2, hz: (maxZ - minZ) / 2, c: 1, s: 0, y0: floor, y1: floor + GUARD_HIGH_MM, minX, maxX, minZ, maxZ,
  });
  const [west, east] = [box(q.minX - GUARD_MM, q.minX, q.minY, q.maxY), box(q.maxX, q.maxX + GUARD_MM, q.minY, q.maxY)];
  const [north, south] = [box(q.minX, q.maxX, q.minY - GUARD_MM, q.minY), box(q.minX, q.maxX, q.maxY, q.maxY + GUARD_MM)];
  return up.x ? [north, south, up.x > 0 ? west : east] : [west, east, up.y > 0 ? north : south];
}

function worldCache(doc: Design, opts: WorldOptions) {
  const ev = levelElevationsMm(doc);
  const hs = levelHeightsMm(doc);
  return {
    elev: new Map(doc.levels.map((l, i) => [l.id, ev[i]!])),
    heights: new Map(doc.levels.map((l, i) => [l.id, hs[i]!])),
    ctx: partsContext(doc, { openDoors: opts.openDoors ?? new Set(), detail: opts.detail ?? 'full' }),
  };
}

export function buildCollisionWorld(doc: Design, opts: WorldOptions = {}): CollisionWorld {
  const w = new CollisionWorld();
  const cache = worldCache(doc, opts);
  for (const id in doc.entities) w.set(id, entityColliders(doc, id, opts, cache));
  return w;
}

/** Update the colliders of some entities (an open or closed door, an edit while walking). */
export function updateCollisionWorld(w: CollisionWorld, doc: Design, ids: Iterable<string>, opts: WorldOptions = {}) {
  const cache = worldCache(doc, opts);
  for (const id of ids) w.set(id, entityColliders(doc, id, opts, cache));
}

/* ------------------------------------------------------------------ walker */

export interface WalkParams {
  radiusMm: number;
  /** feet to top of head */
  heightMm: number;
  eyeMm: number;
  /** highest step climbed without jumping */
  stepMm: number;
  gravity: number;
  /** walking speed, mm/s */
  speed: number;
  /** multiplier while running (Shift) */
  runFactor: number;
  /** how quickly the velocity follows the input (1/s) */
  accel: number;
  /** how far from its middle the body stands on a surface; 0.6 of the radius when missing (a planner's wider body keeps its real foot) */
  footMm?: number;
}

/** Defaults: eye 1.6 m above the finished floor (owner directive), 1.4 m/s walking speed. */
export const DEFAULT_WALK: WalkParams = { radiusMm: 250, heightMm: 1750, eyeMm: 1600, stepMm: 260, gravity: 9810, speed: 1400, runFactor: 2.2, accel: 10 };

export interface WalkState {
  x: number;
  z: number;
  /** feet height (world mm) */
  feet: number;
  vx: number;
  vz: number;
  vy: number;
  grounded: boolean;
}

export interface WalkInput {
  /** −1 … 1 forward / back, −1 … 1 left / right (strafe) */
  forward: number;
  strafe: number;
  run: boolean;
  /** heading: forward = (−sin yaw, −cos yaw) in plan (x, z), as the camera */
  yaw: number;
}

/** Closest-point push of a circle out of an oriented box in plan, or null when apart. */
function pushOut(c: Collider, x: number, z: number, r: number): { px: number; pz: number } | null {
  const dx = x - c.cx;
  const dz = z - c.cz;
  const lx = dx * c.c - dz * c.s;
  const lz = dx * c.s + dz * c.c;
  const qx = Math.max(-c.hx, Math.min(c.hx, lx));
  const qz = Math.max(-c.hz, Math.min(c.hz, lz));
  let nx = lx - qx;
  let nz = lz - qz;
  const d = Math.hypot(nx, nz);
  if (d >= r) return null;
  let depth: number;
  if (d > 1e-9) {
    nx /= d;
    nz /= d;
    depth = r - d;
  } else {
    // centre inside the box: leave by the nearest face
    const ex = c.hx - Math.abs(lx);
    const ez = c.hz - Math.abs(lz);
    if (ex < ez) {
      nx = Math.sign(lx) || 1;
      nz = 0;
      depth = ex + r;
    } else {
      nx = 0;
      nz = Math.sign(lz) || 1;
      depth = ez + r;
    }
  }
  // back to plan: local x = (c, −s), local z = (s, c)
  return { px: (nx * c.c + nz * c.s) * depth, pz: (-nx * c.s + nz * c.c) * depth };
}

/** Is the body circle over a box (for standing on it or hitting it with the head)? */
export function onBox(c: Collider, x: number, z: number, r: number): boolean {
  const dx = x - c.cx;
  const dz = z - c.cz;
  const lx = dx * c.c - dz * c.s;
  const lz = dx * c.s + dz * c.c;
  const qx = Math.max(-c.hx, Math.min(c.hx, lx));
  const qz = Math.max(-c.hz, Math.min(c.hz, lz));
  return Math.hypot(lx - qx, lz - qz) < r;
}

export const footOf = (p: Pick<WalkParams, 'radiusMm' | 'footMm'>) => p.footMm ?? p.radiusMm * 0.6;

/** Highest surface under the body at most `maxTop` (the ground is 0). */
export function groundAt(w: CollisionWorld, x: number, z: number, maxTop: number, r: number): number {
  let g = 0;
  for (const c of w.query(x, z, r)) if (c.y1 <= maxTop && c.y1 > g && onBox(c, x, z, r)) g = c.y1;
  return g;
}

/** Does the body overlap anything above step height at (x, z) standing at `feet`? */
export function blockedAt(w: CollisionWorld, x: number, z: number, feet: number, p: WalkParams = DEFAULT_WALK): Collider | null {
  for (const c of w.query(x, z, p.radiusMm)) {
    if (c.y1 <= feet + p.stepMm || c.y0 >= feet + p.heightMm) continue;
    if (pushOut(c, x, z, p.radiusMm)) return c;
  }
  return null;
}

/** Advance the walker by dt seconds. */
export function walkStep(w: CollisionWorld, st: WalkState, input: WalkInput, dt: number, p: WalkParams = DEFAULT_WALK): WalkState {
  dt = Math.min(0.25, Math.max(0, dt));
  if (!dt) return st;
  const s = { ...st };
  const fx = -Math.sin(input.yaw);
  const fz = -Math.cos(input.yaw);
  const rx = Math.cos(input.yaw);
  const rz = -Math.sin(input.yaw);
  let ix = fx * input.forward + rx * input.strafe;
  let iz = fz * input.forward + rz * input.strafe;
  const m = Math.hypot(ix, iz);
  if (m > 1) {
    ix /= m;
    iz /= m;
  }
  const v = p.speed * (input.run ? p.runFactor : 1);
  const tx = ix * v;
  const tz = iz * v;
  const maxV = Math.max(v, Math.hypot(s.vx, s.vz), Math.abs(s.vy));
  const n = Math.max(1, Math.ceil(dt * 120), Math.ceil((maxV * dt) / (p.radiusMm * 0.4)));
  const h = dt / n;
  const k = Math.min(1, p.accel * h);
  const r = p.radiusMm;
  const foot = footOf(p); // standing needs the middle of the body over the surface
  for (let i = 0; i < n; i++) {
    s.vx += (tx - s.vx) * k;
    s.vz += (tz - s.vz) * k;
    if (Math.abs(s.vx) < 1e-3) s.vx = 0;
    if (Math.abs(s.vz) < 1e-3) s.vz = 0;
    // horizontal move and slide
    s.x += s.vx * h;
    s.z += s.vz * h;
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (const c of w.query(s.x, s.z, r)) {
        if (c.y1 <= s.feet + p.stepMm || c.y0 >= s.feet + p.heightMm) continue;
        const q = pushOut(c, s.x, s.z, r);
        if (!q) continue;
        s.x += q.px;
        s.z += q.pz;
        const l = Math.hypot(q.px, q.pz) || 1;
        const nx = q.px / l;
        const nz = q.pz / l;
        const into = s.vx * nx + s.vz * nz;
        if (into < 0) {
          s.vx -= into * nx;
          s.vz -= into * nz;
        }
        moved = true;
      }
      if (!moved) break;
    }
    // vertical: gravity, ground (one step up at most), snap down small steps, ceilings
    const ground = groundAt(w, s.x, s.z, s.feet + p.stepMm, foot);
    s.vy -= p.gravity * h;
    let feet = s.feet + s.vy * h;
    if (s.grounded && feet > ground - 1e-6 && s.feet - ground <= p.stepMm && s.vy <= 0) feet = ground; // follow the stairs down
    if (feet <= ground) {
      feet = ground;
      s.vy = 0;
      s.grounded = true;
    } else s.grounded = false;
    for (const c of w.query(s.x, s.z, foot)) {
      if (c.y0 <= feet + p.stepMm || c.y0 >= feet + p.heightMm || !onBox(c, s.x, s.z, foot)) continue;
      feet = Math.max(ground, c.y0 - p.heightMm);
      if (s.vy > 0) s.vy = 0;
    }
    s.feet = feet;
  }
  return s;
}

/** A free spot to start: in front of the first ground-floor exterior door, else beside the design. */
/** where a walk may start: before each outside door of the ground floor, near it first */
export function* startPlaces(doc: Design): Generator<{ x: number; z: number; yaw: number }> {
  const ground = doc.levels[0]?.id;
  for (const id in doc.entities) {
    const e = doc.entities[id]!;
    if (e.kind !== 'opening' || e.levelId !== ground || OPENING_DEFS[e.type].kind !== 'door') continue;
    const host = openingHost(doc, e);
    if (host?.kind !== 'container') continue;
    const pl = openingPlacement(e, host);
    if (!pl) continue;
    for (const d of [1500, 2500, 3500]) {
      const x = pl.center.x + pl.normal.x * d;
      const z = pl.center.y + pl.normal.y * d;
      yield { x, z, yaw: Math.atan2(pl.normal.x, pl.normal.y) };
    }
  }
}
export function findStart(w: CollisionWorld, doc: Design, p: WalkParams = DEFAULT_WALK): { x: number; z: number; feet: number; yaw: number } {
  for (const q of startPlaces(doc)) {
    const feet = groundAt(w, q.x, q.z, p.stepMm, footOf(p));
    if (!blockedAt(w, q.x, q.z, feet, p)) return { x: q.x, z: q.z, feet, yaw: q.yaw };
  }
  // beside the design: walk out from the bounds until free
  let minX = Infinity;
  let maxZ = -Infinity;
  let cx = 0;
  let n = 0;
  for (const id of w.entityIds())
    for (const c of w.colliders(id)) {
      minX = Math.min(minX, c.minX);
      maxZ = Math.max(maxZ, c.maxZ);
      cx += c.cx;
      n++;
    }
  const x = n ? cx / n : 0;
  for (let d = 2000; d < 50000; d += 1000) {
    const z = (n ? maxZ : 0) + d;
    const feet = groundAt(w, x, z, p.stepMm, footOf(p));
    if (!blockedAt(w, x, z, feet, p)) return { x, z, feet, yaw: 0 };
  }
  return { x: 0, z: 0, feet: 0, yaw: 0 };
}

/**
 * Where to stand for a picked plan point on a level: the floor under it (container floor, deck,
 * stair or ground), or null when the body does not fit there.
 */
export function standAt(w: CollisionWorld, x: number, z: number, levelElevationMm: number, p: WalkParams = DEFAULT_WALK): { x: number; z: number; feet: number } | null {
  const feet = groundAt(w, x, z, levelElevationMm + p.stepMm + 400, footOf(p));
  if (blockedAt(w, x, z, feet, p)) return null;
  return { x, z, feet };
}

/** The door within reach in front of the walker (for opening and closing), or null. */
export function doorInReach(w: CollisionWorld, st: WalkState, yaw: number, reachMm = 1600): string | null {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best: { id: string; d: number } | null = null;
  for (const c of w.query(st.x + fx * reachMm * 0.5, st.z + fz * reachMm * 0.5, reachMm)) {
    if (c.bucket !== 'door' && !(c.bucket === 'window' && c.y0 - st.feet < 300)) continue; // leaves and glazed sliding panels
    for (let t = 100; t <= reachMm; t += 100) {
      const x = st.x + fx * t;
      const z = st.z + fz * t;
      if (pushOut(c, x, z, 60) && c.y0 < st.feet + 1500 && c.y1 > st.feet + 500) {
        if (!best || t < best.d) best = { id: c.entityId, d: t };
        break;
      }
    }
  }
  return best?.id ?? null;
}
