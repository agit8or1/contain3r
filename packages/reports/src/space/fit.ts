/**
 * Room to use what stands in a room (directive 2026-12-28, section 7): the free floor beside and before each
 * item, measured to walls, linings and other items. An item that fits between two walls is not yet usable.
 * Nothing is made smaller or exchanged here. The distances are planning values, not rules.
 */
import { FURNITURE_DEFS, frontSize, furnitureFront, type Design, type FurnitureEntity, type FurnitureType, type UseDistance } from '@contain3r/model/v4';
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
const OWN: readonly (readonly [RegExp, UseDistance])[] = [
  [/^bed/, 'bedFootMm'],
  [/^diningTable/, 'tableMm'],
  [/^desk$/, 'deskMm'],
  [/^(sofa|loveseat)$/, 'seatMm'],
  [/^(island|stove|fridge|sink|dishwasher)$/, 'kitchenMm'],
  [/^(washer|dryer)$/, 'laundryMm'],
  [/^(closet|dresser|pantry)$/, 'storageMm'],
  [/^vanity/, 'vanityMm'],
];
/** What an item needs in this design: the owner's own distance where one is entered, else the planning value. */
export function needsOf(d: Design, type: FurnitureType): Need | undefined {
  const need = FIT_NEEDS[type];
  const own = d.useDistances;
  if (!need || !own) return need;
  const k = OWN.find(([re]) => re.test(type))?.[1];
  const front = k && own[k];
  // who is content with less is not told that it does not work
  const by = (n: readonly [number, number], mm: number | undefined) => (mm === undefined ? n : ([Math.min(n[0], mm), mm] as const));
  return { ...need, front: by(need.front, front), ...(need.side ? { side: by(need.side, own.bedSideMm) } : {}), ...(need.round ? { round: by(need.round, front) } : {}) };
}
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

/** the walls of a floor, by design: a room is measured again for every place its things could stand */
const wallsOf = new WeakMap<Design, Map<string, Rect[]>>();
function wallsOn(d: Design, levelId: string): readonly Rect[] {
  let floors = wallsOf.get(d);
  if (!floors) wallsOf.set(d, (floors = new Map()));
  let walls = floors.get(levelId);
  if (!walls) floors.set(levelId, (walls = Object.values(d.entities).flatMap((e) => (e.kind === 'wall' && e.levelId === levelId ? [wallObstacle(e, 0)] : []))));
  return walls;
}

export function furnitureFit(f: Facts, r: RoomFacts): FitResult[] {
  const ground = r.finished?.rects ?? r.room.rects;
  const walls = wallsOn(f.d, r.room.levelId);
  const box = (e: FurnitureEntity) => entityRect(f.d, e)!;
  return r.furniture.flatMap((e): FitResult[] => {
    const need = needsOf(f.d, e.type);
    if (!need) return [];
    const bed = /^bed/.test(e.type);
    const all = [...walls, ...r.furniture.filter((x) => x.id !== e.id && !LIGHT.has(x.type) && !LOW.test(x.type) && !(bed && AT_BED.test(x.type))).map(box)];
    const q = box(e);
    // what is farther from its edges than is measured, to any side, is never in the way
    const reach: Rect = { minX: q.minX - FAR, minY: q.minY - FAR, maxX: q.maxX + FAR, maxY: q.maxY + FAR };
    const solids = all.filter((s) => intersectionArea(s, reach) > 0);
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
    const front = at(g.x, g.y);
    const sides = () => [at(-g.y, g.x), at(g.y, -g.x)] as const;
    if (need.round) {
      // one side may stand at a wall
      const around = [front, at(-g.x, -g.y), ...sides()].sort((a, b) => a - b).slice(1);
      say('around it, with one side at a wall', around[0]!, need.round);
    } else {
      say(bed ? 'at the foot' : 'before it', front, need.front);
      if (need.side) {
        const [s1, s2] = sides();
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
export function bedFitsRoom(d: Design, r: RoomFacts, type: FurnitureType): boolean {
  const { acrossMm: w, deepMm: l } = frontSize(type);
  const n = needsOf(d, type)!;
  const [across, along] = [w + 2 * (n.side?.[1] ?? 0), l + n.front[1]];
  return (r.finished?.rects ?? r.room.rects).some((q) => {
    const [x, y] = [q.maxX - q.minX, q.maxY - q.minY];
    return (x >= across && y >= along) || (y >= across && x >= along);
  });
}
export const itemName = (t: FurnitureType) => FURNITURE_DEFS[t].label;
