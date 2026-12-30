/**
 * From the door of a bedroom to a window one could leave by: how wide the free floor is at its narrowest place.
 * Advice of this program. It says nothing about whether the window is large enough or meets a code: that is in
 * code.ts, and depends on the product.
 */
import { OPENING_DEFS, type FurnitureEntity } from '@contain3r/model/v4';
import { containsPt, entityRect, openingHost, openingPlacement, type Pt, type Rect } from '@contain3r/geometry';
import type { Facts, OpeningFacts, RoomFacts } from './facts.js';
import { edges } from './accessible.js';

/** a person walking straight ahead, with nothing to climb over: a planning value of this program (24 in), not of a code */
export const WINDOW_WAY_MM = 610;
/** wider than this is not measured */
export const MOST_MM = 1220;
/** what is pushed aside in passing, or lies flat */
const ASIDE = /Chair$|^barStool|^rug/;
const STEP = 30;

/** narrower than the planning value by more than the measuring grid can be wrong */
export const tooNarrow = (widthMm: number): boolean => widthMm < WINDOW_WAY_MM - STEP;

export interface WindowWay {
  room: RoomFacts;
  /** the window, or the glass door, with the widest way to it */
  window: OpeningFacts;
  /** the narrowest place on that way, mm; 0: none, MOST_MM: at least that */
  widthMm: number;
  /** what makes it too narrow (tooNarrow): each of these alone, or all together where none is alone to blame */
  items: FurnitureEntity[];
}

/** where one stands before an opening: the middle of its inside face, along the wall, and into the room */
function before(f: Facts, r: RoomFacts, floor: readonly Rect[], o: OpeningFacts): { at: Pt; along: Pt; into: Pt; half: number } | null {
  const p = openingPlacement(o.o, openingHost(f.d, o.o));
  if (!p) return null;
  const into: Pt = o.a === r.room ? p.normal : { x: -p.normal.x, y: -p.normal.y };
  for (let n = 0; n <= 600; n += 5) {
    const at = { x: p.center.x + into.x * n, y: p.center.y + into.y * n };
    if (floor.some((q) => containsPt(q, at))) return { at, along: p.dir, into, half: o.o.widthMm / 2 };
  }
  return null;
}

/** The widest way from any of the doors to the window, as the largest circle that can be moved along it. */
function widest(floor: readonly Rect[], things: readonly Rect[], from: NonNullable<ReturnType<typeof before>>[], to: NonNullable<ReturnType<typeof before>>): number {
  const solid = [...edges(floor), ...things];
  const x0 = Math.min(...floor.map((r) => r.minX));
  const y0 = Math.min(...floor.map((r) => r.minY));
  const nx = Math.floor((Math.max(...floor.map((r) => r.maxX)) - x0) / STEP) + 1;
  const ny = Math.floor((Math.max(...floor.map((r) => r.maxY)) - y0) / STEP) + 1;
  const at = (i: number): Pt => ({ x: x0 + (i % nx) * STEP, y: y0 + Math.floor(i / nx) * STEP });
  // free floor around each point
  const free = new Float64Array(nx * ny);
  for (let i = 0; i < free.length; i++) {
    const [px, py] = [x0 + (i % nx) * STEP, y0 + Math.floor(i / nx) * STEP];
    if (!floor.some((r) => px >= r.minX && px <= r.maxX && py >= r.minY && py <= r.maxY)) continue;
    let least = MOST_MM * MOST_MM;
    for (const r of solid) {
      const dx = px < r.minX ? r.minX - px : px > r.maxX ? px - r.maxX : 0;
      const dy = py < r.minY ? r.minY - py : py > r.maxY ? py - r.maxY : 0;
      const q = dx * dx + dy * dy;
      if (q < least) least = q;
    }
    free[i] = Math.sqrt(least);
  }
  const near = (p: Pt, z: (typeof from)[number], radius: number) => {
    const d = { x: p.x - z.at.x, y: p.y - z.at.y };
    return Math.abs(d.x * z.along.x + d.y * z.along.y) <= z.half && d.x * z.into.x + d.y * z.into.y <= radius + 2 * STEP;
  };
  const passes = (width: number): boolean => {
    const radius = width / 2;
    const ok = (i: number) => free[i]! >= radius - STEP / 2 && free[i]! > 0;
    const seen = new Uint8Array(nx * ny);
    const next: number[] = [];
    for (let i = 0; i < free.length; i++) if (ok(i) && from.some((z) => near(at(i), z, radius))) { seen[i] = 1; next.push(i); }
    while (next.length) {
      const i = next.pop()!;
      if (near(at(i), to, radius)) return true;
      const x = i % nx;
      const go = (j: number) => { if (j >= 0 && j < seen.length && !seen[j] && ok(j)) { seen[j] = 1; next.push(j); } };
      if (x > 0) go(i - 1);
      if (x < nx - 1) go(i + 1);
      go(i - nx);
      go(i + nx);
    }
    return false;
  };
  if (passes(MOST_MM)) return MOST_MM;
  let [low, high] = [0, MOST_MM];
  while (high - low > 10) { const m = (low + high) / 2; if (passes(m)) low = m; else high = m; }
  return Math.round(low);
}

/** For each bedroom with a window that can open: the widest way to one. Rooms with a door to the outside need none, and are not in the list. */
export function windowWays(f: Facts): WindowWay[] {
  return f.rooms.flatMap((r): WindowWay[] => {
    const floor = r.finished?.rects ?? [];
    if (!r.sleeps || !floor.length || r.openings.some((o) => o.outside && o.passage)) return [];
    const doors = r.openings.filter((o) => !o.outside && o.passage).flatMap((o) => before(f, r, floor, o) ?? []);
    const windows = r.openings.filter((o) => o.outside && OPENING_DEFS[o.o.type].kind === 'window' && o.o.type !== 'picWindow');
    const things = r.furniture.filter((e) => !ASIDE.test(e.type));
    if (!doors.length) return [];
    const measured = windows.flatMap((o) => { const to = before(f, r, floor, o); return to ? [{ o, to, widthMm: widest(floor, things.map((e) => entityRect(f.d, e)!), doors, to) }] : []; });
    const best = measured.reduce<(typeof measured)[number] | null>((a, b) => (a && a.widthMm >= b.widthMm ? a : b), null);
    if (!best) return [];
    const without = (skip: FurnitureEntity) => widest(floor, things.filter((e) => e !== skip).map((e) => entityRect(f.d, e)!), doors, best.to);
    const alone = tooNarrow(best.widthMm) ? things.filter((e) => without(e) > best.widthMm + STEP) : [];
    const all = tooNarrow(best.widthMm) && !alone.length ? things : [];
    return [{ room: r, window: best.o, widthMm: best.widthMm, items: alone.length ? alone : all }];
  });
}
