/**
 * A wall with a door that closes off a bed standing in an open room (directive R2 2026-12-27, section 4). The
 * wall runs straight across the container the bed stands in, clear of furniture, doors and windows; nothing is
 * moved and no steel is cut. Whether the room behind it works (a window, a way out, room beside the bed) is for the
 * checks in correct.ts to say. Sizes are planning values.
 */
import { OPENING_DEFS, isBedroomUse, type ContainerEntity, type Design, type FurnitureEntity, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, openingHost, openingPlacement, wallObstacle, type Rect } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

const THICK_MM = 102;
const DOOR_MM = 864;
const HIGH_MM = 2032;
/** free floor on both sides of the new door */
const BEFORE_DOOR_MM = 900;
/** beside the wall, to things and to openings */
const CLEAR_MM = 40;
const STEP_MM = 150;
/** a bedroom along the container: no shorter, rather not longer, best about so long */
const DEPTH = { least: 2700, most: 6500, best: 3900 } as const;
/** of the door to the inside of the container's side walls */
const SIDE_MM = 180;

export interface NewWall {
  bed: FurnitureEntity;
  wall: WallEntity;
  door: OpeningEntity;
  /** the side of the wall the bedroom is on, along the container */
  into: 1 | -1;
  depthMm: number;
  score: number;
}
const hit = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

/** Places for a wall that parts one bed from the rest of the room, the best first. */
export function wallsFor(d: Design, bed: FurnitureEntity): NewWall[] {
  const es = Object.values(d.entities).filter((e) => e.levelId === bed.levelId);
  const box = es.find((e): e is ContainerEntity => e.kind === 'container' && containsPt(containerRect(e), { x: bed.cx, y: bed.cy }));
  if (!box) return [];
  const c = containerRect(box);
  const alongX = c.maxX - c.minX >= c.maxY - c.minY;
  const [lo, hi, a0, a1] = alongX ? [c.minX, c.maxX, c.minY, c.maxY] : [c.minY, c.maxY, c.minX, c.maxX];
  /** a rectangle from its place along the container and across it */
  const rect = (s0: number, s1: number, t0: number, t1: number): Rect => (alongX ? { minX: s0, maxX: s1, minY: t0, maxY: t1 } : { minX: t0, maxX: t1, minY: s0, maxY: s1 });
  const things = es.flatMap((e) => (e.kind === 'furniture' || (e.kind === 'outdoor' && /stairs/i.test(e.type)) ? [entityRect(d, e)!] : []));
  const walls = es.flatMap((e) => (e.kind === 'wall' ? [wallObstacle(e, 0)] : []));
  const openings = es.flatMap((e): Rect[] => {
    if (e.kind !== 'opening' || e.hostId === null) return [];
    const p = openingPlacement(e, openingHost(d, e));
    return p ? [{ minX: Math.min(p.a.x, p.b.x) - 60, maxX: Math.max(p.a.x, p.b.x) + 60, minY: Math.min(p.a.y, p.b.y) - 60, maxY: Math.max(p.a.y, p.b.y) + 60 }] : [];
  });
  const b = entityRect(d, bed)!;
  const [b0, b1] = alongX ? [b.minX, b.maxX] : [b.minY, b.maxY];
  const out: NewWall[] = [];
  for (const dir of [1, -1] as const) {
    // from the bed on, away from the end of the container that becomes the bedroom
    const [from, end, past] = dir > 0 ? [b1, lo, hi] : [b0, hi, lo];
    for (let s = from + dir * (THICK_MM / 2 + CLEAR_MM); (past - s) * dir > DEPTH.least / 2; s += dir * STEP_MM) {
      const depthMm = Math.abs(s - end);
      if (depthMm < DEPTH.least) continue;
      if (depthMm > DEPTH.most) break;
      const band = rect(s - THICK_MM / 2 - CLEAR_MM, s + THICK_MM / 2 + CLEAR_MM, a0, a1);
      if ([...things, ...walls, ...openings].some((q) => hit(q, band))) continue;
      const places: number[] = [];
      for (let t = a0 + SIDE_MM + DOOR_MM / 2; t <= a1 - SIDE_MM - DOOR_MM / 2; t += STEP_MM) {
        const floor = rect(s - THICK_MM / 2 - BEFORE_DOOR_MM, s + THICK_MM / 2 + BEFORE_DOOR_MM, t - DOOR_MM / 2, t + DOOR_MM / 2);
        if (![...things, ...walls].some((q) => hit(q, floor))) places.push(t);
      }
      if (!places.length) continue;
      // beside a side wall rather than in the middle: furniture has more use of what is left
      const t = places.reduce((best, x) => (Math.min(x - a0, a1 - x) < Math.min(best - a0, a1 - best) ? x : best));
      const id = `wall-${bed.id}-${Math.round(s)}`;
      const wall: WallEntity = { id, levelId: bed.levelId, kind: 'wall', type: 'interior', ...(alongX ? { x1: s, y1: a0, x2: s, y2: a1 } : { x1: a0, y1: s, x2: a1, y2: s }), thicknessMm: THICK_MM };
      // N is the face to the left of the wall's direction (footprint.ts): along +y that is +x, along +x it is −y
      const left = alongX ? 1 : -1;
      const door: OpeningEntity = { id: `${id}-door`, levelId: bed.levelId, kind: 'opening', type: 'door', hostId: id, side: -dir === left ? 'N' : 'S', offsetMm: Math.round(t - a0), widthMm: DOOR_MM, heightMm: HIGH_MM, sillMm: OPENING_DEFS.door.sillMm };
      out.push({ bed, wall, door, into: dir, depthMm, score: Math.abs(depthMm - DEPTH.best) });
    }
  }
  return out.sort((p, q) => p.score - q.score);
}

export interface Closed {
  next: Design;
  walls: NewWall[];
  score: number;
}
/** Every open bed of a room behind a wall of its own, in the best few ways. */
export function closedOff(f: Facts, r: RoomFacts): Closed[] {
  const { d } = f;
  if (isBedroomUse(r.room.tag.use)) return [];
  const beds = r.furniture.filter((e) => /^bed/.test(e.type));
  // two places on each side of a bed: next to each other they are hardly different
  const each = beds.map((b) => wallsFor(d, b).filter((w, i, all) => !all.slice(0, i).some((v) => Math.abs(v.depthMm - w.depthMm) < 600 && v.into === w.into)).slice(0, beds.length > 1 ? 3 : 8));
  if (!beds.length || beds.length > 3 || each.some((w) => !w.length)) return [];
  let sets: NewWall[][] = [[]];
  for (const ws of each) sets = sets.flatMap((s) => ws.map((w) => [...s, w]));
  return sets
    .map((walls) => ({ walls, score: walls.reduce((n, w) => n + w.score, 0), next: { ...d, entities: { ...d.entities, ...Object.fromEntries(walls.flatMap((w) => [[w.wall.id, w.wall], [w.door.id, w.door]])) } } }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 12);
}
