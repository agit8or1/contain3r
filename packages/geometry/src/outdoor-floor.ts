/**
 * The one measure of a deck, porch or patio. The area table, both takeoffs and the estimate read it here, so that one
 * slab cannot have three sizes: it is drawn to a round figure, while the containers beside it have their ISO size.
 */
import type { ContainerEntity, Design, OutdoorEntity } from '@contain3r/model/v4';
import { intersectionArea, unionArea } from './analysis.js';
import { containerRect, entityRect, type Rect } from './footprint.js';

/** an edge this close to a container wall was meant to be on it, mm */
export const MEETS_WALL_MM = 5;

export interface OutdoorFloor {
  /** as built: edges meant to be on a container wall are on it */
  rect: Rect;
  /** of `rect`, what lies outside the containers of its floor */
  areaMm2: number;
}

const near = (v: number, walls: readonly number[]) => {
  let best = v;
  let gap = MEETS_WALL_MM + 0.001;
  for (const w of walls) if (Math.abs(w - v) < gap) [best, gap] = [w, Math.abs(w - v)];
  return best;
};
const along = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > MEETS_WALL_MM;

/** `boxes`: the containers of its floor, when the caller has them at hand */
export function outdoorFloor(d: Pick<Design, 'entities'>, e: OutdoorEntity, boxes?: readonly Rect[]): OutdoorFloor {
  const q = entityRect(d as Design, e)!;
  const all = boxes ?? Object.values(d.entities).filter((c): c is ContainerEntity => c.kind === 'container' && c.levelId === e.levelId).map(containerRect);
  const beside = all.filter((r) => along(q.minX, q.maxX, r.minX, r.maxX) || along(q.minY, q.maxY, r.minY, r.maxY));
  // only a wall that runs along the edge moves it
  const wallsX = beside.filter((r) => along(q.minY, q.maxY, r.minY, r.maxY)).flatMap((r) => [r.minX, r.maxX]);
  const wallsY = beside.filter((r) => along(q.minX, q.maxX, r.minX, r.maxX)).flatMap((r) => [r.minY, r.maxY]);
  const rect: Rect = { minX: near(q.minX, wallsX), maxX: near(q.maxX, wallsX), minY: near(q.minY, wallsY), maxY: near(q.maxY, wallsY) };
  const under = all.filter((r) => intersectionArea(r, rect) > 0);
  // to a thousandth of a square millimetre: where it stands must not change its size by the rounding of the machine
  const area = under.length ? unionArea([rect, ...under]) - unionArea(under) : (rect.maxX - rect.minX) * (rect.maxY - rect.minY);
  return { rect, areaMm2: Math.round(area * 1000) / 1000 };
}
