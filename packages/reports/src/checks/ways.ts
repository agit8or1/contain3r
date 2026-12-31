/**
 * What is in the way on the walking routes of a home (directive R2 2026-12-27, section 3): places on them
 * that are narrow, and hinged doors that swing into each other or into something that stands there.
 * Widths are measured straight across, from finished wall to thing; a doorway counts with the opening's
 * width. The limit is a planning value of this program, not a rule of a building code.
 */
import { resolveDoor, type Design, type OpeningEntity } from '@contain3r/model/v4';
import { entityRect, openingHost, openingPlacement, type Pt, type Rect } from '@contain3r/geometry';
import { walkingRoutes, type Route, type RouteEnd } from '@contain3r/render3d';
import type { Facts } from './facts.js';
import { landings } from './stair-space.js';

/** 30 in: below this one turns sideways with something in the hands */
export const NARROW_WAY_MM = 762;
/** at its ends a way is beside a bed or before a fixture, not a passage */
const ENDS_MM = 600;
/** places nearer to each other than this are one */
const SAME_MM = 1500;
const GRID_MM = 50;
/** a leaf that touches this much floor of something is stopped by it: a corner brushed is not */
const HIT_MM2 = 30_000;

export interface NarrowPlace {
  levelId: string;
  at: Pt;
  widthMm: number;
  /** the free floor across it */
  rect: Rect;
  /** what it is between: things on one side or both, none between two walls; a doorway names its door */
  ids: string[];
}
/** Free length through a point along one axis, over floor and between things; null off the floor. */
function span(floor: readonly Rect[], things: readonly (Rect & { id: string })[], p: Pt, along: 'x' | 'y'): { lo: number; hi: number; ids: string[] } | null {
  const [s, t] = along === 'x' ? [p.x, p.y] : [p.y, p.x];
  const of = (r: Rect) => (along === 'x' ? [r.minX, r.maxX, r.minY, r.maxY] : [r.minY, r.maxY, r.minX, r.maxX]) as [number, number, number, number];
  const over = floor.map(of).filter(([, , u, v]) => t >= u && t <= v);
  const first = over.find(([a, b]) => s >= a && s <= b);
  if (!first) return null;
  let [lo, hi] = [first[0], first[1]];
  for (let grown = true; grown; ) {
    grown = false;
    for (const [a, b] of over) if (a <= hi + 2 && b >= lo - 2 && (a < lo || b > hi)) {
        [lo, hi] = [Math.min(lo, a), Math.max(hi, b)];
        grown = true;
      }
  }
  let [low, high]: (string | null)[] = [null, null];
  for (const q of things) {
    const [a, b, u, v] = of(q);
    if (t <= u || t >= v) continue;
    if (b <= s) {
      if (b > lo) [lo, low] = [b, q.id];
    } else if (a >= s) {
      if (a < hi) [hi, high] = [a, q.id];
    } else return null;
  }
  return { lo, hi, ids: [...new Set([low, high].filter((x) => x !== null))] as string[] };
}

/** a step through a narrow place counts as this many more: about 2 m of a wider way around it */
const AROUND = 16;
/** The floor of each level and what stands on it. */
const grounds = (f: Facts) =>
  new Map(f.d.levels.map((l) => {
    const rooms = f.rooms.filter((r) => r.room.levelId === l.id);
    return [l.id, { floor: rooms.flatMap((r) => r.finished?.rects ?? r.room.rects), things: rooms.flatMap((r) => r.furniture.map((e) => ({ ...entityRect(f.d, e)!, id: e.id }))) }] as const;
  }));
/**
 * The ways people take who avoid a squeeze where a wider way is not much longer. The shortest way alone brushes past
 * things for a few inches saved, and which of two equal ones it is depends on how the home is turned.
 */
export function easyRoutes(f: Facts, from?: readonly string[], ends?: readonly RouteEnd[], beside?: RegExp): Route[] {
  if (from || ends || beside) return easyRoutesOf(f, from, ends, beside);
  let r = USUAL.get(f);
  if (!r) USUAL.set(f, (r = easyRoutesOf(f)));
  return r;
}
/** the ways from the beds, asked for by the findings and by the check of the same design */
const USUAL = new WeakMap<Facts, Route[]>();
function easyRoutesOf(f: Facts, from?: readonly string[], ends?: readonly RouteEnd[], beside?: RegExp): Route[] {
  // nothing tight on the shortest ways: they are the easy ones, and looking for others would only take time
  const shortest = walkingRoutes(f.d, from, ends, beside);
  if (!narrowPlaces(f, shortest).length) return shortest;
  const on = grounds(f);
  const doors = f.openings.filter((o) => o.passage && o.o.widthMm < NARROW_WAY_MM && !o.outside);
  return walkingRoutes(f.d, from, ends, beside, (levelId, p) => {
    if (doors.some((o) => o.o.levelId === levelId && Math.hypot(p.x - o.at.x, p.y - o.at.y) < o.o.widthMm / 2 + 60)) return AROUND;
    const g = on.get(levelId);
    const [x, y] = g ? [span(g.floor, g.things, p, 'x'), span(g.floor, g.things, p, 'y')] : [null, null];
    return x && y && Math.round(Math.min(x.hi - x.lo, y.hi - y.lo)) < NARROW_WAY_MM ? AROUND : 0;
  });
}

export function narrowPlaces(f: Facts, routes: readonly Route[]): NarrowPlace[] {
  const on = grounds(f);
  const found: NarrowPlace[] = [];
  for (const { points } of routes) {
    if (!points) continue;
    const step = points.length > 1 ? Math.hypot(points[1]!.x - points[0]!.x, points[1]!.y - points[0]!.y) || 125 : 125;
    const skip = Math.ceil(ENDS_MM / step);
    for (const q of points.slice(skip, -skip)) {
      if (q.outdoors) continue;
      const { floor, things } = on.get(q.levelId)!;
      const [x, y] = [span(floor, things, q, 'x'), span(floor, things, q, 'y')];
      if (!x || !y) continue;
      const across = x.hi - x.lo < y.hi - y.lo;
      const widthMm = Math.round(Math.min(x.hi - x.lo, y.hi - y.lo));
      if (widthMm >= NARROW_WAY_MM) continue;
      found.push({ levelId: q.levelId, at: { x: q.x, y: q.y }, widthMm, rect: across ? { minX: x.lo, maxX: x.hi, minY: q.y - 60, maxY: q.y + 60 } : { minX: q.x - 60, maxX: q.x + 60, minY: y.lo, maxY: y.hi }, ids: across ? x.ids : y.ids });
    }
  }
  const doors = f.openings.filter((o) => o.passage && o.o.widthMm < NARROW_WAY_MM && !o.outside);
  for (const { points } of routes) for (const o of doors) {
    if (!points?.some((q) => q.levelId === o.o.levelId && Math.hypot(q.x - o.at.x, q.y - o.at.y) < o.o.widthMm / 2 + 60)) continue;
    const p = openingPlacement(o.o, openingHost(f.d, o.o))!;
    const flat = Math.abs(p.dir.x) > 0.5;
    const h = o.o.widthMm / 2;
    found.push({ levelId: o.o.levelId, at: o.at, widthMm: Math.round(o.o.widthMm), rect: { minX: o.at.x - (flat ? h : 60), maxX: o.at.x + (flat ? h : 60), minY: o.at.y - (flat ? 60 : h), maxY: o.at.y + (flat ? 60 : h) }, ids: [o.o.id] });
  }
  // the narrowest of each place
  const out: NarrowPlace[] = [];
  for (const n of found.sort((a, b) => a.widthMm - b.widthMm || a.at.x - b.at.x || a.at.y - b.at.y)) if (!out.some((o) => o.levelId === n.levelId && Math.hypot(o.at.x - n.at.x, o.at.y - n.at.y) < SAME_MM)) out.push(n);
  return out;
}

export interface SwingClash {
  levelId: string;
  /** the door, and the other door or the thing it meets */
  ids: [string, string];
  /** floor both need */
  at: Pt[];
}
/** The floor each leaf of a hinged door swings over, as a test for a point; empty for doors that slide. */
export function leaves(d: Design, o: OpeningEntity): { box: Rect; on: (p: Pt) => boolean }[] {
  const door = resolveDoor(o);
  const host = openingHost(d, o);
  const p = openingPlacement(o, host);
  if (!p || !door || !['swing', 'double-swing'].includes(door.operation)) return [];
  // containers: into the box; walls: towards the side they are on (openingLayout in render3d/src/parts.ts)
  const s = host?.kind === 'container' ? -1 : 1;
  const face = host?.kind === 'wall' ? host.thicknessMm / 2 : 0;
  const w = o.widthMm;
  const hung = door.operation === 'double-swing' ? [[-w / 2, 1, w / 2], [w / 2, -1, w / 2]] : [door.hinge === 'end' ? [w / 2, -1, w] : [-w / 2, 1, w]];
  return (hung as [number, number, number][]).map(([a, to, r]) => {
    const h = { x: p.center.x + p.dir.x * a + p.normal.x * s * face, y: p.center.y + p.dir.y * a + p.normal.y * s * face };
    return {
      box: { minX: h.x - r, maxX: h.x + r, minY: h.y - r, maxY: h.y + r },
      on: (q) => {
        const [dx, dy] = [q.x - h.x, q.y - h.y];
        const along = (dx * p.dir.x + dy * p.dir.y) * to;
        const out = (dx * p.normal.x + dy * p.normal.y) * s;
        return along >= 0 && out >= 0 && along * along + out * out <= r * r;
      },
    };
  });
}
/** Floor of a rectangle that the leaves of a door swing over, mm². */
export function sweptMm2(ls: ReturnType<typeof leaves>, r: Rect): number {
  let n = 0;
  if (ls.length) for (let x = r.minX + GRID_MM / 2; x < r.maxX; x += GRID_MM) for (let y = r.minY + GRID_MM / 2; y < r.maxY; y += GRID_MM) if (ls.some((l) => l.on({ x, y }))) n++;
  return n * GRID_MM * GRID_MM;
}
export interface StairSwing {
  levelId: string;
  door: string;
  stair: string;
  end: 'foot' | 'head';
}
/** Doors whose leaf sweeps the floor on which one steps onto or off an inside stair. */
export function stairSwings(f: Facts): StairSwing[] {
  const zones = Object.values(f.d.entities).flatMap((s) => (s.kind === 'outdoor' && s.type === 'stairsInterior' ? landings(f.d, s).map((l) => ({ ...l, stair: s.id })) : []));
  if (!zones.length) return [];
  return f.openings.flatMap(({ o }) => {
    const ls = zones.some((z) => z.levelId === o.levelId) ? leaves(f.d, o) : [];
    return zones.filter((z) => {
      if (z.levelId !== o.levelId) return false;
      return sweptMm2(ls, z.rect) >= HIT_MM2;
    }).map((z) => ({ levelId: z.levelId, door: o.id, stair: z.stair, end: z.end }));
  });
}
export function swingClashes(f: Facts): SwingClash[] {
  const doors = f.openings.map((o) => ({ o: o.o, ls: leaves(f.d, o.o) })).filter((q) => q.ls.length);
  const things = f.rooms.flatMap((r) => r.furniture.map((e) => ({ e, r: entityRect(f.d, e)! })));
  const out: SwingClash[] = [];
  const both = (box: Rect, test: (p: Pt) => boolean): Pt[] => {
    const at: Pt[] = [];
    for (let x = Math.ceil(box.minX / GRID_MM) * GRID_MM; x <= box.maxX; x += GRID_MM) for (let y = Math.ceil(box.minY / GRID_MM) * GRID_MM; y <= box.maxY; y += GRID_MM) if (test({ x, y })) at.push({ x, y });
    return at;
  };
  const add = (a: OpeningEntity, id: string, at: Pt[]) => void (at.length * GRID_MM * GRID_MM >= HIT_MM2 && out.push({ levelId: a.levelId, ids: [a.id, id], at }));
  doors.forEach((a, i) => {
    for (const b of doors.slice(i + 1)) if (b.o.levelId === a.o.levelId) add(a.o, b.o.id, a.ls.flatMap((l) => both(l.box, (p) => l.on(p) && b.ls.some((m) => m.on(p)))));
    for (const t of things) if (t.e.levelId === a.o.levelId) add(a.o, t.e.id, a.ls.flatMap((l) => both(l.box, (p) => l.on(p) && p.x > t.r.minX && p.x < t.r.maxX && p.y > t.r.minY && p.y < t.r.maxY)));
  });
  return out;
}
