/**
 * Interior walls where none can be: over a flight of stairs or right before its foot or head, against a window, and
 * ending in the middle of an outer door or window; and things on an upper floor with no floor under them.
 * Rooms and walks do not show either: one still gets to a stair from the side, and a room behind a covered
 * window still has that window in its outer wall.
 */
import { OPENING_DEFS, OUTDOOR_DEFS, stairUp, type Design, type FurnitureEntity, type OpeningEntity, type OutdoorEntity, type WallEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, intersectionArea, openingHost, openingPlacement, wallObstacle, type Rect } from '@contain3r/geometry';

/** floor to step onto before the first step and after the last, straight ahead */
const STEP_ON_MM = 600;
/** a wall may stand along the edge of the floor opening */
const EDGE_MM = 90;
/** an interior wall this near to the outer wall covers what is in that wall */
const BEHIND_MM = 300;
/** this much of a window may be behind a wall that meets the outer wall beside it */
const COVERED_MM = 150;

const area = (r: Rect) => Math.max(0, r.maxX - r.minX) * Math.max(0, r.maxY - r.minY);
const walls = (d: Design, levelId: string) => Object.values(d.entities).filter((e): e is WallEntity => e.kind === 'wall' && e.levelId === levelId);

/** a wall inside a flight for more than this much of its length */
const ALONG_MM = 300;
export interface StairWall {
  stair: OutdoorEntity;
  wall: WallEntity;
  /** the floor the wall is on */
  levelId: string;
  at: 'along the inside of the steps' | 'over the steps' | 'before the first step' | 'at the head of the stairs';
}
/** `clearMm`: floor kept free before the first step and at the head */
export function wallsAtStairs(d: Design, clearMm = STEP_ON_MM): StairWall[] {
  const out: StairWall[] = [];
  for (const s of Object.values(d.entities)) {
    if (s.kind !== 'outdoor' || s.type !== 'stairsInterior') continue;
    const above = d.levels[d.levels.findIndex((l) => l.id === s.levelId) + 1]?.id;
    const r = entityRect(d, s)!;
    const up = stairUp(s.rot);
    // without the edges, where a wall may stand
    const lane: Rect = up.x ? { ...r, minY: r.minY + EDGE_MM, maxY: r.maxY - EDGE_MM } : { ...r, minX: r.minX + EDGE_MM, maxX: r.maxX - EDGE_MM };
    const beyond = (way: 1 | -1): Rect =>
      up.x ? { ...lane, minX: up.x * way > 0 ? r.maxX : r.minX - clearMm, maxX: up.x * way > 0 ? r.maxX + clearMm : r.minX } : { ...lane, minY: up.y * way > 0 ? r.maxY : r.minY - clearMm, maxY: up.y * way > 0 ? r.maxY + clearMm : r.minY };
    const look = (levelId: string | undefined, zone: Rect, at: StairWall['at']) => {
      if (area(zone) <= 0 || levelId === undefined) return;
      for (const wall of walls(d, levelId)) if (intersectionArea(wallObstacle(wall, 0), zone) > 1 && !out.some((x) => x.wall === wall && x.stair === s)) out.push({ stair: s, wall, levelId, at });
    };
    look(s.levelId, beyond(-1), 'before the first step');
    // under the flight a closet may have its walls, along its edges and across; one that runs along inside it cuts through the steps
    for (const wall of walls(d, s.levelId)) {
      const flat = Math.abs(wall.y1 - wall.y2) < 1;
      if (flat !== (up.x !== 0) || (!flat && Math.abs(wall.x1 - wall.x2) >= 1)) continue;
      const q = wallObstacle(wall, 0);
      const long = up.x ? Math.min(q.maxX, lane.maxX) - Math.max(q.minX, lane.minX) : Math.min(q.maxY, lane.maxY) - Math.max(q.minY, lane.minY);
      if (long > ALONG_MM && intersectionArea(q, lane) > 1 && !out.some((x) => x.wall === wall && x.stair === s)) out.push({ stair: s, wall, levelId: s.levelId, at: 'along the inside of the steps' });
    }
    // over it the floor is open
    look(above, up.x ? { ...lane, minX: r.minX + EDGE_MM, maxX: r.maxX - EDGE_MM } : { ...lane, minY: r.minY + EDGE_MM, maxY: r.maxY - EDGE_MM }, 'over the steps');
    look(above, beyond(1), 'at the head of the stairs');
  }
  return out;
}

export function coveredWindows(d: Design): { window: OpeningEntity; wall: WallEntity }[] {
  return Object.values(d.entities).flatMap((o) => {
    if (o.kind !== 'opening' || o.hostId === null || OPENING_DEFS[o.type].kind !== 'window' || d.entities[o.hostId]?.kind !== 'container') return [];
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) return [];
    const flat = Math.abs(p.normal.x) > 0.5;
    const box: Rect = { minX: Math.min(p.a.x, p.b.x) - (flat ? BEHIND_MM : 0), maxX: Math.max(p.a.x, p.b.x) + (flat ? BEHIND_MM : 0), minY: Math.min(p.a.y, p.b.y) - (flat ? 0 : BEHIND_MM), maxY: Math.max(p.a.y, p.b.y) + (flat ? 0 : BEHIND_MM) };
    // a wall along the window, not one that meets the outer wall there
    const wall = walls(d, o.levelId).find((w) => {
      const q = wallObstacle(w, 0);
      const [lo, hi] = flat ? [Math.max(q.minY, box.minY), Math.min(q.maxY, box.maxY)] : [Math.max(q.minX, box.minX), Math.min(q.maxX, box.maxX)];
      return intersectionArea(q, box) > 1 && hi - lo > Math.max(COVERED_MM, w.thicknessMm * 1.5);
    });
    return wall ? [{ window: o, wall }] : [];
  });
}

/** things above the ground floor whose middle is over neither a container nor a deck or balcony of their floor */
export function overNothing(d: Design): FurnitureEntity[] {
  const es = Object.values(d.entities);
  const floors = es.flatMap((e) => (e.kind === 'container' ? [{ levelId: e.levelId, rect: containerRect(e), box: true }] : e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'deck' ? [{ levelId: e.levelId, rect: entityRect(d, e)!, box: false }] : []));
  // a roof terrace stands on the container roofs of the floor below, not on a deck down there
  const roofs = (levelId: string) => floors.filter((q) => q.box && q.levelId === d.levels[d.levels.findIndex((l) => l.id === levelId) - 1]?.id);
  return es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && e.levelId !== d.levels[0]?.id && ![...floors.filter((q) => q.levelId === e.levelId), ...roofs(e.levelId)].some((q) => containsPt(q.rect, { x: e.cx, y: e.cy })));
}

/** how far a wall may stand before the frame of an opening, for the lining */
const FRAME_MM = 20;
/** interior walls that end in the middle of an outer door or window: half of it would be in each room */
export function dividedOpenings(d: Design): { opening: OpeningEntity; wall: WallEntity }[] {
  return Object.values(d.entities).flatMap((o) => {
    if (o.kind !== 'opening' || o.hostId === null || o.type === 'cutout' || d.entities[o.hostId]?.kind !== 'container') return [];
    const p = openingPlacement(o, openingHost(d, o));
    if (!p) return [];
    const flat = Math.abs(p.normal.x) > 0.5;
    const [lo, hi] = flat ? [Math.min(p.a.y, p.b.y), Math.max(p.a.y, p.b.y)] : [Math.min(p.a.x, p.b.x), Math.max(p.a.x, p.b.x)];
    const wall = walls(d, o.levelId).find((w) => {
      // only one that runs up to it, square to the outer wall
      if (Math.abs(flat ? w.y1 - w.y2 : w.x1 - w.x2) > 1) return false;
      const q = wallObstacle(w, 0);
      const [from, to, near, far] = flat ? [q.minY, q.maxY, q.minX, q.maxX] : [q.minX, q.maxX, q.minY, q.maxY];
      const line = flat ? p.center.x : p.center.y;
      return from < hi - FRAME_MM && to > lo + FRAME_MM && near < line + BEHIND_MM && far > line - BEHIND_MM;
    });
    return wall ? [{ opening: o, wall }] : [];
  });
}
