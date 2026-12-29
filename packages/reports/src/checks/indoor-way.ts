/**
 * The way on foot from a room to a point on the same floor (directive 2026-12-27, section 5): from doorway to
 * doorway, the shortest line that stays inside each room: round the corner of an L, round the courtyard and not over
 * it. Furniture makes the real way longer, never shorter.
 * It goes neither outdoors nor through somebody else's bedroom or a bathroom.
 */
import type { Pt, Rect, Room } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

const apart = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** for rounding only: more would let a line through the thin wall between two containers */
const SLACK_MM = 2;
/** The nearest point of the floor: doorways lie in the wall, a little outside it. */
function onFloor(rects: readonly Rect[], p: Pt): Pt {
  const near = rects.map((r) => ({ x: Math.min(Math.max(p.x, r.minX), r.maxX), y: Math.min(Math.max(p.y, r.minY), r.maxY) }));
  return near.reduce((m, q) => (apart(q, p) < apart(m, p) ? q : m), near[0] ?? p);
}

/** Whether a straight line stays on the floor of a room. */
function inside(rects: readonly Rect[], a: Pt, b: Pt): boolean {
  const on: [number, number][] = [];
  for (const r of rects) {
    let [t0, t1] = [0, 1];
    for (const [p, q, lo, hi] of [[a.x, b.x, r.minX, r.maxX], [a.y, b.y, r.minY, r.maxY]] as const) {
      const [l, h] = [lo - SLACK_MM - p, hi + SLACK_MM - p];
      const by = q - p;
      if (Math.abs(by) < 1e-9) {
        if (l > 0 || h < 0) t1 = -1;
        continue;
      }
      t0 = Math.max(t0, Math.min(l / by, h / by));
      t1 = Math.min(t1, Math.max(l / by, h / by));
    }
    if (t1 >= t0) on.push([t0, t1]);
  }
  let to = 0;
  for (const [t0, t1] of on.sort((p, q) => p[0] - q[0])) {
    if (t0 > to + 1e-6) return false;
    to = Math.max(to, t1);
  }
  return to >= 1 - 1e-6;
}
/** the corners of the floor of a room, and which of them see each other */
const corners = new WeakMap<Room, { at: Pt[]; mm: number[][] }>();
function cornersOf(r: Room) {
  let c = corners.get(r);
  if (!c) {
    const at = r.rects.flatMap((q): Pt[] => [{ x: q.minX, y: q.minY }, { x: q.maxX, y: q.minY }, { x: q.minX, y: q.maxY }, { x: q.maxX, y: q.maxY }]);
    corners.set(r, (c = { at, mm: at.map((p) => at.map((q) => (inside(r.rects, p, q) ? apart(p, q) : Infinity))) }));
  }
  return c;
}
/** The shortest line between two points of a room that stays in it, mm; the straight one where its floor does not hang together. */
export function acrossRoom(r: Room, from: Pt, to: Pt): number {
  if (r.rects.length < 2) return apart(from, to);
  const [a, b] = [onFloor(r.rects, from), onFloor(r.rects, to)];
  const ends = apart(from, a) + apart(b, to);
  if (inside(r.rects, a, b)) return ends + apart(a, b);
  const { at, mm } = cornersOf(r);
  const best = at.map((p) => (inside(r.rects, a, p) ? apart(a, p) : Infinity));
  const done = at.map(() => false);
  let least = Infinity;
  for (;;) {
    let i = -1;
    for (let k = 0; k < at.length; k++) if (!done[k] && best[k]! < (i < 0 ? least : best[i]!)) i = k;
    if (i < 0) break;
    done[i] = true;
    if (inside(r.rects, at[i]!, b)) least = Math.min(least, best[i]! + apart(at[i]!, b));
    for (let k = 0; k < at.length; k++) best[k] = Math.min(best[k]!, best[i]! + mm[i]![k]!);
  }
  return ends + (least === Infinity ? apart(a, b) : least);
}

/** mm, or null when there is no such way */
export function indoorWay(f: Facts, from: RoomFacts, start: Pt, to: RoomFacts, end: Pt): number | null {
  if (from === to) return acrossRoom(from.room, start, end);
  const doors = [...new Set(f.rooms.flatMap((r) => r.openings))].filter((o) => o.passage && !o.outside && o.a && o.b);
  const through = (r: RoomFacts) => r === from || r === to || (r.kind !== 'bedroom' && r.kind !== 'bathroom');
  const best = new Map<string, number>();
  const todo: { r: RoomFacts; p: Pt; mm: number }[] = [{ r: from, p: start, mm: 0 }];
  while (todo.length) {
    const s = todo.splice(todo.reduce((b, q, i) => (q.mm < todo[b]!.mm ? i : b), 0), 1)[0]!;
    if (s.r === to && s.p === end) return s.mm;
    if (s.r === to) todo.push({ r: to, p: end, mm: s.mm + acrossRoom(to.room, s.p, end) });
    for (const o of doors) {
      const other = o.a === s.r.room ? o.b : o.b === s.r.room ? o.a : null;
      const r = other && f.rooms.find((x) => x.room === other);
      if (!r || !through(r)) continue;
      const mm = s.mm + acrossRoom(s.r.room, s.p, o.at);
      const k = `${o.o.id}:${r.room.key}`;
      if (mm >= (best.get(k) ?? Infinity)) continue;
      best.set(k, mm);
      todo.push({ r, p: o.at, mm });
    }
  }
  return null;
}
