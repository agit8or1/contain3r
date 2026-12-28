/**
 * Things that stand in a shallow closet and are used through its doors: a washer and dryer behind folding
 * doors, a pantry behind a sliding one. Nobody stands in such a closet; whoever uses it stands in front of it.
 */
import { doorOperation, frontSize, furnitureFront, placementProblems, type Design, type DoorOperation, type FurnitureEntity, type OpeningEntity } from '@contain3r/model/v4';
import { openingHost, openingPlacement, type Rect } from './footprint.js';

const USED_SO: ReadonlySet<string> = new Set(['washer', 'dryer', 'pantry', 'closet', 'fridge']);
/** doors that swing neither into the closet nor at whoever stands there; of sliding ones half is open at a time, each half in turn */
const OPENS_AWAY: ReadonlySet<DoorOperation> = new Set(['bifold', 'pocket', 'barn', 'bypass']);
/** farther behind the door than this, someone would have to go in, mm */
const REACH_MM = 300;
/** the middle of the thing that has to lie in the opening, mm */
const MIDDLE_MM = 460;

export interface ClosetDoor {
  opening: OpeningEntity;
  /** floor on the other side of the wall where someone stands */
  place: Rect;
}
/** The door in an interior wall that an item is used through; null when it does not stand right behind one. */
export function closetDoor(d: Pick<Design, 'entities'>, e: FurnitureEntity, standMm: number): ClosetDoor | null {
  if (!USED_SO.has(e.type)) return null;
  const f = furnitureFront(e.type, e.rot);
  const { deepMm } = frontSize(e.type);
  for (const o of Object.values(d.entities)) {
    if (o.kind !== 'opening' || o.levelId !== e.levelId || o.hostId === null) continue;
    const op = doorOperation(o.type);
    if (op ? !OPENS_AWAY.has(op) : o.type !== 'cutout') continue;
    const host = openingHost(d, o);
    if (host?.kind !== 'wall') continue;
    const p = openingPlacement(o, host);
    if (!p) continue;
    const [dx, dy] = [p.center.x - e.cx, p.center.y - e.cy];
    const ahead = dx * f.x + dy * f.y;
    const aside = Math.abs(dx * f.y) + Math.abs(dy * f.x);
    // the wall runs across the front, not beside it
    if (Math.abs(p.dir.x * f.x + p.dir.y * f.y) > 0.01) continue;
    const gap = ahead - host.thicknessMm / 2 - deepMm / 2;
    if (gap < -1 || gap > REACH_MM || aside + MIDDLE_MM / 2 > o.widthMm / 2) continue;
    const from = ahead + host.thicknessMm / 2;
    const [cx, cy] = [e.cx + f.x * (from + standMm / 2), e.cy + f.y * (from + standMm / 2)];
    return { opening: o, place: { minX: cx - standMm / 2, maxX: cx + standMm / 2, minY: cy - standMm / 2, maxY: cy + standMm / 2 } };
  }
  return null;
}
/** Furniture in front of a window or doorway, without what stands in a closet and is used through its door. */
export function inTheWay(d: Pick<Design, 'entities'>): ReturnType<typeof placementProblems> {
  return placementProblems(d).filter((p) => {
    const e = d.entities[p.furnitureId];
    return !(e?.kind === 'furniture' && closetDoor(d, e, 0)?.opening.id === p.openingId);
  });
}
