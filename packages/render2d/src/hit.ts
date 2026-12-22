/** Hit testing in world coordinates, topmost first (same order the renderer draws). */
import type { Design, Entity } from '@contain3r/model/v4';
import { boxRect, containsPt, entityRect, furnitureRect, openingHost, openingPlacement, pointSegDist, type Pt, type Rect, type SpatialIndex } from '@contain3r/geometry';

const PRIORITY: Record<string, number> = { device: -1, opening: 0, furniture: 1, wall: 2, container: 3, outdoor: 4 };

/**
 * The entity under a world point on a level, or null. `tolMm` widens thin targets
 * (walls, openings) so they can be picked at any zoom.
 */
export function hitTest(d: Design, index: SpatialIndex, levelId: string, p: Pt, tolMm: number): string | null {
  const q = { minX: p.x - tolMm, minY: p.y - tolMm, maxX: p.x + tolMm, maxY: p.y + tolMm };
  let best: { id: string; pr: number; area: number } | null = null;
  for (const it of index.search(levelId, q)) {
    const e = d.entities[it.id];
    if (!e || !hits(d, e, p, tolMm)) continue;
    const pr = PRIORITY[e.kind] ?? 9;
    const area = (it.maxX - it.minX) * (it.maxY - it.minY);
    // prefer higher priority, then the smaller item (e.g. a deck inside a larger patio)
    if (!best || pr < best.pr || (pr === best.pr && area < best.area)) best = { id: e.id, pr, area };
  }
  return best?.id ?? null;
}

function hits(d: Design, e: Entity, p: Pt, tol: number): boolean {
  switch (e.kind) {
    case 'container':
    case 'outdoor':
      return containsPt(entityRect(d, e)!, p);
    case 'furniture':
      return containsPt(furnitureRect(e), p);
    case 'wall':
      return pointSegDist(p, { x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }) <= Math.max(tol, e.thicknessMm / 2);
    case 'opening': {
      const pl = openingPlacement(e, openingHost(d, e));
      return !!pl && pointSegDist(p, pl.a, pl.b) <= Math.max(tol, 150);
    }
    case 'device':
      return Math.hypot(p.x - e.cx, p.y - e.cy) <= Math.max(tol, 150);
    case 'join':
      return false;
  }
}

/** Ids of items on a level fully inside a world rectangle (marquee selection). */
export function itemsInRect(d: Design, index: SpatialIndex, levelId: string, r: Rect): string[] {
  const out: string[] = [];
  for (const it of index.search(levelId, r)) {
    if (it.minX >= r.minX && it.maxX <= r.maxX && it.minY >= r.minY && it.maxY <= r.maxY) {
      const e = d.entities[it.id];
      // openings hosted on walls come with their container; select them only on their own
      if (e && !(e.kind === 'opening' && e.hostId !== null)) out.push(it.id);
    }
  }
  return out;
}

/** Which end of a wall (if any) is within `tolMm` of the point. */
export function wallEndAt(e: Entity, p: Pt, tolMm: number): 1 | 2 | null {
  if (e.kind !== 'wall') return null;
  if (Math.hypot(p.x - e.x1, p.y - e.y1) <= tolMm) return 1;
  if (Math.hypot(p.x - e.x2, p.y - e.y2) <= tolMm) return 2;
  return null;
}

export { boxRect };
