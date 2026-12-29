/**
 * Where one more bathroom would fit as the home is drawn (directive 2026-12-27, section 5): a free corner big
 * enough for a shower, a toilet and a basin, on the way of nobody, near pipes that are there. The room itself is
 * laid out in new-bathroom.ts; what has to move for the pipes is not known.
 */
import { OPENING_DEFS, type Design } from '@contain3r/model/v4';
import { entityRect, intersectionArea, type Pt, type Rect } from '@contain3r/geometry';
import { PLUMBING_NEEDS } from '@contain3r/engine';
import type { Facts, RoomFacts } from './facts.js';
import { indoorWay } from './indoor-way.js';

/** a small shower room between its walls, with the walls that close it off, mm */
export const SMALL_BATH = { shortMm: 1524, longMm: 2134 } as const;
const WALL_MM = 102;
/** free floor before a door */
const DOOR_MM = 914;
const EDGE_MM = 40;

export interface BathroomPlace {
  room: RoomFacts;
  rect: Rect;
  /** “north-west corner” */
  corner: string;
  /** to the nearest fixture with a drain on this floor or the one below, mm; null when there is none */
  toPipesMm: number | null;
}

const middle = (r: Rect): Pt => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const grown = (r: Rect, by: number): Rect => ({ minX: r.minX - by, maxX: r.maxX + by, minY: r.minY - by, maxY: r.maxY + by });

/** a person walking, half the width of a hall, and the steps the walk is tried in, mm */
const HALF_MM = 380;
const STEP_MM = 100;
/** from a door or an item to where somebody stands at it */
const REACH_MM = 700;

/** Which of `ends` are reached on foot inside a room, from the first of them that can be stood at; the way keeps clear of `taken`. */
function reached(floor: readonly Rect[], taken: readonly Rect[], ends: readonly Rect[]): boolean[] {
  const b = { minX: Math.min(...floor.map((q) => q.minX)), maxX: Math.max(...floor.map((q) => q.maxX)), minY: Math.min(...floor.map((q) => q.minY)), maxY: Math.max(...floor.map((q) => q.maxY)) };
  const [nx, ny] = [Math.floor((b.maxX - b.minX) / STEP_MM) + 1, Math.floor((b.maxY - b.minY) / STEP_MM) + 1];
  const at = (k: number): Pt => ({ x: b.minX + (k % nx) * STEP_MM, y: b.minY + Math.floor(k / nx) * STEP_MM });
  const free = Array.from({ length: nx * ny }, (_, k) => {
    const body = grown({ minX: at(k).x, maxX: at(k).x, minY: at(k).y, maxY: at(k).y }, HALF_MM);
    // the seams between containers in one room leave a few inches uncounted
    return floor.reduce((s, z) => s + intersectionArea(z, body), 0) > size(body) * 0.8 && !taken.some((z) => intersectionArea(z, body) > 0);
  });
  const stands = ends.map((e) => {
    const near = grown(e, REACH_MM);
    return free.flatMap((ok, k) => (ok && at(k).x >= near.minX && at(k).x <= near.maxX && at(k).y >= near.minY && at(k).y <= near.maxY ? [k] : []));
  });
  const start = stands.find((s) => s.length)?.[0];
  if (start === undefined) return ends.map(() => false);
  const seen = new Set([start]);
  for (const k of seen) for (const n of [k % nx ? k - 1 : -1, (k + 1) % nx ? k + 1 : -1, k - nx, k + nx]) if (free[n]) seen.add(n);
  return stands.map((s) => s.some((k) => seen.has(k)));
}

/** The best place on the floor of `forRooms` that all of them reach within `farMm` indoors; null when there is none. */
export const bathroomPlace = (d: Design, f: Facts, forRooms: readonly RoomFacts[], farMm: number): BathroomPlace | null => bathroomPlaces(d, f, forRooms, farMm, 1)[0] ?? null;
/** Up to `most` such places that lie apart from each other, the nearest to pipes first. */
export function bathroomPlaces(d: Design, f: Facts, forRooms: readonly RoomFacts[], farMm: number, most: number): BathroomPlace[] {
  const levelId = forRooms[0]?.room.levelId;
  if (!levelId || forRooms.some((r) => r.room.levelId !== levelId)) return [];
  const n = d.levels.findIndex((l) => l.id === levelId);
  const es = Object.values(d.entities);
  // stairs that stand here, and the opening over those that come up from below
  const stairs = es.flatMap((e) => (e.kind === 'outdoor' && /^stairs/.test(e.type) && (e.levelId === levelId || e.levelId === d.levels[n - 1]?.id) ? [grown(entityRect(d, e)!, DOOR_MM)] : []));
  const drains = es.flatMap((e) => (e.kind === 'furniture' && (PLUMBING_NEEDS[e.type]?.drainIn ?? 0) > 0 && (e.levelId === levelId || e.levelId === d.levels[n - 1]?.id) ? [{ x: e.cx, y: e.cy }] : []));
  const could: (BathroomPlace & { holds: () => boolean })[] = [];
  for (const r of f.rooms) {
    if (r.room.levelId !== levelId || r.kind === 'bathroom') continue;
    const whole = r.finished ?? r.room;
    // somebody else's bedroom is no way to a toilet
    if (r.kind === 'bedroom' && !(forRooms.length === 1 && forRooms[0] === r)) continue;
    const things = r.furniture.map((e) => entityRect(d, e)!);
    const openings = r.openings.map((o) => ({ at: o.at, door: o.passage, window: OPENING_DEFS[o.o.type].kind === 'window', half: ('widthMm' in o.o ? o.o.widthMm : 900) / 2 }));
    const taken = [...things, ...stairs];
    const ends = [...r.openings.filter((o) => o.passage).map((o) => ({ minX: o.at.x, maxX: o.at.x, minY: o.at.y, maxY: o.at.y })), ...things];
    const before = reached(whole.rects, taken, ends);
    for (const [w, h] of [[SMALL_BATH.shortMm, SMALL_BATH.longMm], [SMALL_BATH.longMm, SMALL_BATH.shortMm]] as const) {
      const [W, H] = [w + WALL_MM, h + WALL_MM];
      const edges = [...whole.rects, ...things];
      const xs = [...new Set(edges.flatMap((q) => [q.minX, q.maxX, q.minX - W, q.maxX - W]))];
      const ys = [...new Set(edges.flatMap((q) => [q.minY, q.maxY, q.minY - H, q.maxY - H]))];
      for (const x of xs)
        for (const y of ys) {
          const q: Rect = { minX: x, maxX: x + W, minY: y, maxY: y + H };
          if (whole.rects.reduce((s, z) => s + intersectionArea(z, q), 0) < size(q) - 1e4) continue;
          if (taken.some((z) => intersectionArea(z, q) > 1e4)) continue;
          if (openings.some((o) => { const z = grown(q, o.door ? DOOR_MM : r.kind === 'bedroom' && o.window ? 150 : -1e6); return o.at.x > z.minX && o.at.x < z.maxX && o.at.y > z.minY && o.at.y < z.maxY; })) continue;
          // in a corner: two walls are there already, and nobody has to walk around it
          const b = whole.bounds;
          const [west, north] = [q.minX - b.minX < EDGE_MM, q.minY - b.minY < EDGE_MM];
          if (!(west || b.maxX - q.maxX < EDGE_MM) || !(north || b.maxY - q.maxY < EDGE_MM)) continue;
          const at = middle(q);
          const toPipesMm = drains.length ? Math.min(...drains.map((p) => Math.abs(p.x - at.x) + Math.abs(p.y - at.y))) : null;
          const holds = () => {
            const way = Math.max(...forRooms.map((z) => (z === r ? 0 : (indoorWay(f, z, z.room.labelAt, r, at) ?? Infinity))));
            if (way > farMm) return false;
            // every door and item that is reached now is reached with it there, and so is the new room
            const after = reached(whole.rects, [...taken, q], [...ends, q]);
            return !!after.at(-1) && !before.some((ok, k) => ok && !after[k]);
          };
          could.push({ holds, room: r, rect: q, corner: `${north ? 'north' : 'south'}-${west ? 'west' : 'east'} corner`, toPipesMm });
        }
    }
  }
  // the walks are the slow part: only as many places are tried as are needed
  const out: BathroomPlace[] = [];
  for (const { holds, ...p } of could.sort((a, b) => (a.toPipesMm ?? 0) - (b.toPipesMm ?? 0))) {
    if (out.length >= most) break;
    if (out.some((q) => q.room === p.room && intersectionArea(q.rect, p.rect) > size(p.rect) * 0.7) || !holds()) continue;
    out.push(p);
  }
  return out;
}
