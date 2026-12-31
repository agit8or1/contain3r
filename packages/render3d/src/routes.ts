/**
 * The ways people walk through a home (directive R2 2026-12-27, section 3): from the rooms they sleep in to
 * a toilet, the kitchen, the laundry and the way out. A way indoors is taken whenever there is one, however
 * long; one that goes outdoors is said to. Same walk as sense.ts: doors open, a person's width clear.
 */
import type { Design } from '@contain3r/model/v4';
import { roomMix, roomOf } from '@contain3r/engine';
import { closetDoor, detectRooms, detectSpaces, type Room } from '@contain3r/geometry';
import { DEFAULT_WALK } from './walk.js';
import { FINE_MM, walkSpots, walkSpotsFine, type WalkSpot } from './sense.js';

export const ROUTE_ENDS = { toilet: 'toilet', kitchen: 'kitchen', laundry: 'laundry', out: 'way out' } as const;
export type RouteEnd = keyof typeof ROUTE_ENDS;
export interface RoutePoint {
  levelId: string;
  x: number;
  y: number;
  /** above the ground, mm */
  feetMm: number;
  outdoors: boolean;
}
export interface Route {
  /** the room it starts in */
  from: Room;
  to: RouteEnd;
  /** null: there is no way at all */
  points: RoutePoint[] | null;
  /** part of it is outdoors (never said of the way out itself) */
  outdoors: boolean;
  /** rooms walked through on the way, without the first and the last */
  through: Room[];
  lengthMm: number;
}

/** steps a place counts as more, in whole numbers */
export type SlowPlace = (levelId: string, p: { x: number; y: number }) => number;
const STEP_MM = 125;
/** a step outdoors counts as this many indoors: longer than any way through a house */
const OUTDOORS = 2000;
const TYPES: Readonly<Record<Exclude<RouteEnd, 'out'>, RegExp>> = { toilet: /^toilet/, kitchen: /^stove$/, laundry: /^washer$/ };

/**
 * The ways from each room someone sleeps in, or from the rooms given by key. Ends the home does not have are
 * left out. A way starts beside what `beside` names, where the room has it. `slow` makes a place on a floor count as
 * so many steps more, so that a way around it is taken where there is one.
 */
export function walkingRoutes(d: Design, from?: readonly string[], ends: readonly RouteEnd[] = ['toilet', 'kitchen', 'laundry', 'out'], beside: RegExp = /^bed/, slow?: SlowPlace): Route[] {
  const usual = routesOver(d, walkSpots(d), STEP_MM, from, ends, beside, slow);
  // the usual steps miss a tight way, and a tight way is a way: made sure of before one is called closed or outdoors
  const doubt = usual.filter((r) => !r.points || r.outdoors);
  if (!doubt.length) return usual;
  const sure = routesOver(d, walkSpotsFine(d), FINE_MM, [...new Set(doubt.map((r) => r.from.key))], ends, beside, slow);
  return usual.map((r) => {
    if (r.points && !r.outdoors) return r;
    const s = sure.find((x) => x.from.key === r.from.key && x.to === r.to);
    return s?.points && (!r.points || !s.outdoors) ? s : r;
  });
}
/** kept by the spots, which are made anew when anything one can bump into moves: the ways of one home are looked for more than once */
const graphs = new WeakMap<readonly WalkSpot[], number[][]>();
/** The spots one step away from each spot, in the order right, left, down, up. */
function beside4(spots: readonly WalkSpot[], GRID: number): number[][] {
  const known = graphs.get(spots);
  if (known) return known;
  const [x0, z0] = [spots[0]!.x, spots[0]!.z];
  // one number for each cell; no home is a million steps wide
  const ROW = 2 ** 21;
  const cells = spots.map((s) => Math.round((s.x - x0) / GRID) * ROW + Math.round((s.z - z0) / GRID));
  const at = new Map<number, number[]>();
  cells.forEach((k, n) => {
    const l = at.get(k);
    if (l) l.push(n);
    else at.set(k, [n]);
  });
  const next = spots.map((s, k) => {
    const out: number[] = [];
    for (const by of [ROW, -ROW, 1, -1]) for (const n of at.get(cells[k]! + by) ?? []) if (Math.abs(spots[n]!.feet - s.feet) <= DEFAULT_WALK.stepMm) out.push(n);
    return out;
  });
  graphs.set(spots, next);
  return next;
}
function routesOver(d: Design, spots: readonly WalkSpot[], GRID: number, from: readonly string[] | undefined, ends: readonly RouteEnd[], beside: RegExp, slow?: SlowPlace): Route[] {
  if (!spots.length) return [];
  const rooms = detectRooms(d, detectSpaces(d)).rooms;
  const items = Object.values(d.entities).flatMap((e) => (e.kind === 'furniture' ? [e] : []));
  const inRoom = (r: Room) => items.filter((e) => roomOf(rooms, e.levelId, { x: e.cx, y: e.cy }) === r);
  const starts = rooms.filter((r) => (from ? from.includes(r.key) : roomMix(inRoom(r), r.areaMm2).beds));
  const next = beside4(spots, GRID);
  const room = spots.map((s) => (s.levelId ? (roomOf(rooms, s.levelId, { x: s.x, y: s.z }) ?? null) : null));
  const goals = new Map<RouteEnd, Set<number>>();
  for (const end of ends) {
    const hit = new Set<number>();
    if (end === 'out') spots.forEach((s, n) => void (!s.levelId && hit.add(n)));
    else for (const e of items.filter((x) => TYPES[end].test(x.type))) {
      const r = roomOf(rooms, e.levelId, { x: e.cx, y: e.cy });
      // in a shallow closet: in front of its door
      const c = closetDoor(d, e, 533)?.place;
      if (c) spots.forEach((s, n) => void (s.levelId === e.levelId && s.x > c.minX && s.x < c.maxX && s.z > c.minY && s.z < c.maxY && hit.add(n)));
      // beside it, in its own room: not through the wall behind it
      spots.forEach((s, n) => void (r && room[n] === r && Math.hypot(s.x - e.cx, s.z - e.cy) < 1100 && hit.add(n)));
    }
    if (end === 'out' || items.some((x) => TYPES[end].test(x.type))) goals.set(end, hit);
  }

  const step = spots.map((s) => (s.levelId ? 1 + (slow?.(s.levelId, { x: s.x, y: s.z }) ?? 0) : OUTDOORS));
  // which goals each spot is one of, a bit for each goal that has a spot at all
  const goal = new Uint8Array(spots.length);
  let every = 0;
  [...goals.values()].forEach((hit, g) => {
    if (hit.size) every |= 1 << g;
    for (const n of hit) goal[n]! |= 1 << g;
  });
  return starts.flatMap((r) => {
    // the cheapest way to every spot, in whole steps: a list of spots for each cost
    const cost = new Int32Array(spots.length).fill(-1);
    const back = new Int32Array(spots.length).fill(-1);
    const done = new Uint8Array(spots.length);
    const lists = new Map<number, number[]>([[0, []]]);
    const beds = inRoom(r).filter((e) => beside.test(e.type));
    // from the bedside, where there is one
    const near = (n: number) => !beds.length || beds.some((b) => Math.hypot(spots[n]!.x - b.cx, spots[n]!.z - b.cy) < 1700);
    const mine = spots.flatMap((_, n) => (room[n] === r ? [n] : []));
    const first = mine.some(near) ? mine.filter(near) : mine;
    for (const n of first) {
      cost[n] = 0;
      lists.get(0)!.push(n);
    }
    const keys = [0];
    let open = every;
    // whatever is reached later costs more: no need to walk on once there is a way to each goal
    while (keys.length && open) {
      let low = 0;
      for (let i = 1; i < keys.length; i++) if (keys[i]! < keys[low]!) low = i;
      const c = keys.splice(low, 1)[0]!;
      const list = lists.get(c)!;
      lists.delete(c);
      for (const n of list) {
        if (done[n] || cost[n] !== c) continue;
        done[n] = 1;
        open &= ~goal[n]!;
        for (const m of next[n]!) {
          const to = c + step[m]!;
          if (done[m] || (cost[m]! >= 0 && cost[m]! <= to)) continue;
          cost[m] = to;
          back[m] = n;
          const l = lists.get(to);
          if (l) l.push(m);
          else {
            lists.set(to, [m]);
            keys.push(to);
          }
        }
      }
    }
    return [...goals].map(([to, hit]): Route => {
      let best = -1;
      for (const n of hit) if (cost[n]! >= 0 && (best < 0 || cost[n]! < cost[best]!)) best = n;
      if (best < 0) return { from: r, to, points: null, outdoors: false, through: [], lengthMm: 0 };
      const way: number[] = [];
      for (let n = best; n >= 0; n = back[n]!) way.unshift(n);
      const last = room[best];
      // spots in a doorway may lie in no room or touch one in passing: a room is walked through from half a metre on
      const steps = new Map<Room, number>();
      for (const n of way) { const q = room[n]; if (q && q !== r && q !== last) steps.set(q, (steps.get(q) ?? 0) + 1); }
      let level = r.levelId;
      return {
        from: r,
        to,
        points: way.map((n) => { const s = spots[n]!; level = s.levelId ?? level; return { levelId: level, x: s.x, y: s.z, feetMm: s.feet, outdoors: !s.levelId }; }),
        outdoors: to !== 'out' && way.some((n) => !spots[n]!.levelId),
        through: [...steps].filter(([, n]) => n * GRID >= 500).map(([q]) => q),
        lengthMm: (way.length - 1) * GRID,
      };
    });
  });
}
