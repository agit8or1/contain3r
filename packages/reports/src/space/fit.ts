/**
 * Room to use what stands in a room (directive 2026-12-28, section 7): the free floor beside and before each
 * item, measured to walls, linings and other items. An item that fits between two walls is not yet usable.
 * Nothing is made smaller or exchanged here. The distances are planning values, not rules.
 */
import { FURNITURE_DEFS, frontSize, furnitureFront, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { entityRect, intersectionArea, wallObstacle, type Rect } from '@contain3r/geometry';
import { LIGHT } from '@contain3r/engine';
import type { Facts, RoomFacts } from '../checks/facts.js';

interface Need {
  /** free before it: what works, what is comfortable */
  front: readonly [number, number];
  /** free beside it, and at how many sides */
  side?: readonly [number, number];
  sides?: 1 | 2;
  /** all round, as a table is used */
  round?: readonly [number, number];
}
/** 14 in is enough to get in sideways; one makes a bed standing at 2 ft */
const BED = { front: [457, 762], side: [356, 610] } as const;
export const FIT_NEEDS: Readonly<Partial<Record<FurnitureType, Need>>> = {
  bedKing: { ...BED, sides: 2 },
  bedQueen: { ...BED, sides: 2 },
  bedFull: { ...BED, sides: 2 },
  bedTwin: { ...BED, sides: 1 },
  bedBunk: { ...BED, sides: 1 },
  closet: { front: [610, 762] },
  dresser: { front: [610, 914] },
  pantry: { front: [610, 914] },
  desk: { front: [610, 914] },
  sofa: { front: [457, 762] },
  loveseat: { front: [457, 762] },
  diningTable4: { front: [610, 762], round: [610, 762] },
  diningTable6: { front: [610, 762], round: [610, 762] },
  island: { front: [762, 1067] },
  stove: { front: [762, 1067] },
  fridge: { front: [762, 1067] },
  sink: { front: [762, 1067] },
  dishwasher: { front: [686, 1067] },
  washer: { front: [762, 914] },
  dryer: { front: [762, 914] },
  vanity: { front: [533, 762] },
  vanityDouble: { front: [533, 762] },
};
/** a table stands beside the head of a bed and does not close its side */
const AT_BED = /^nightstand$/;
/** low things people reach round */
const LOW = /^(coffeeTable)$/;
const STEP = 25;
const FAR = 1500;

export type FitState = 'good' | 'tight' | 'poor';
export interface FitResult {
  id: string;
  type: FurnitureType;
  room: RoomFacts;
  state: FitState;
  /** each distance that is less than comfortable */
  short: { where: string; mm: number; leastMm: number; goodMm: number }[];
}

/** Free floor from one edge of an item, straight out, over the middle of that edge. */
function free(ground: readonly Rect[], solids: readonly Rect[], r: Rect, dx: number, dy: number, from: number, to: number): number {
  const strip = (mm: number): Rect =>
    dx ? { minX: dx > 0 ? r.maxX : r.minX - mm, maxX: dx > 0 ? r.maxX + mm : r.minX, minY: from, maxY: to } : { minX: from, maxX: to, minY: dy > 0 ? r.maxY : r.minY - mm, maxY: dy > 0 ? r.maxY + mm : r.minY };
  const clear = (mm: number) => {
    const q = strip(mm);
    const full = (q.maxX - q.minX) * (q.maxY - q.minY);
    return ground.reduce((n, g) => n + intersectionArea(g, q), 0) >= full - 2000 && !solids.some((s) => intersectionArea(s, q) > 2000);
  };
  let mm = 0;
  while (mm < FAR && clear(mm + STEP)) mm += STEP;
  return mm;
}

export function furnitureFit(f: Facts, r: RoomFacts): FitResult[] {
  const ground = r.finished?.rects ?? r.room.rects;
  const walls = Object.values(f.d.entities).flatMap((e) => (e.kind === 'wall' && e.levelId === r.room.levelId ? [wallObstacle(e, 0)] : []));
  const box = (e: FurnitureEntity) => entityRect(f.d, e)!;
  return r.furniture.flatMap((e): FitResult[] => {
    const need = FIT_NEEDS[e.type];
    if (!need) return [];
    const bed = /^bed/.test(e.type);
    const solids = [...walls, ...r.furniture.filter((x) => x.id !== e.id && !LIGHT.has(x.type) && !LOW.test(x.type) && !(bed && AT_BED.test(x.type))).map(box)];
    const q = box(e);
    const g = furnitureFront(e.type, e.rot);
    const { acrossMm, deepMm } = frontSize(e.type);
    const mid = { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 };
    const at = (dx: number, dy: number) => {
      const isFront = dx === g.x && dy === g.y;
      const half = (isFront || (dx === -g.x && dy === -g.y) ? acrossMm : deepMm) * 0.3;
      const c = dx ? mid.y : mid.x;
      return free(ground, solids, q, dx, dy, c - half, c + half);
    };
    const short: FitResult['short'] = [];
    const say = (where: string, mm: number, [leastMm, goodMm]: readonly [number, number]) => mm < goodMm - STEP && short.push({ where, mm, leastMm, goodMm });
    const [front, back, s1, s2] = [at(g.x, g.y), need.round ? at(-g.x, -g.y) : 0, at(-g.y, g.x), at(g.y, -g.x)];
    if (need.round) {
      // one side may stand at a wall
      const around = [front, back, s1, s2].sort((a, b) => a - b).slice(1);
      say('around it, with one side at a wall', around[0]!, need.round);
    } else {
      say(bed ? 'at the foot' : 'before it', front, need.front);
      if (need.side) {
        const best = Math.max(s1, s2);
        const other = Math.min(s1, s2);
        if (need.sides === 2) say('at the narrower side', other, need.side);
        say(need.sides === 2 ? 'at the wider side' : 'beside it', best, need.side);
      }
    }
    const state: FitState = short.some((s) => s.mm < s.leastMm - STEP) ? 'poor' : short.length ? 'tight' : 'good';
    return [{ id: e.id, type: e.type, room: r, state, short }];
  });
}

/** Whether a bed for two could be got into from both sides in this room, whichever way it is turned. */
export function bedFitsRoom(r: RoomFacts, type: FurnitureType): boolean {
  const { acrossMm: w, deepMm: l } = frontSize(type);
  const n = FIT_NEEDS[type]!;
  const [across, along] = [w + 2 * (n.side?.[1] ?? 0), l + n.front[1]];
  return (r.finished?.rects ?? r.room.rects).some((q) => {
    const [x, y] = [q.maxX - q.minX, q.maxY - q.minY];
    return (x >= across && y >= along) || (y >= across && x >= along);
  });
}
export const itemName = (t: FurnitureType) => FURNITURE_DEFS[t].label;
