/**
 * The way on foot from a room to a point on the same floor (directive 2026-12-27, section 5): from doorway to
 * doorway, straight across each room. Furniture and corners of a room make the real way longer, never shorter.
 * It goes neither outdoors nor through somebody else's bedroom or a bathroom.
 */
import type { Pt } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

const apart = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** mm, or null when there is no such way */
export function indoorWay(f: Facts, from: RoomFacts, start: Pt, to: RoomFacts, end: Pt): number | null {
  if (from === to) return apart(start, end);
  const doors = [...new Set(f.rooms.flatMap((r) => r.openings))].filter((o) => o.passage && !o.outside && o.a && o.b);
  const through = (r: RoomFacts) => r === from || r === to || (r.kind !== 'bedroom' && r.kind !== 'bathroom');
  const best = new Map<string, number>();
  const todo: { r: RoomFacts; p: Pt; mm: number }[] = [{ r: from, p: start, mm: 0 }];
  while (todo.length) {
    const s = todo.splice(todo.reduce((b, q, i) => (q.mm < todo[b]!.mm ? i : b), 0), 1)[0]!;
    if (s.r === to && s.p === end) return s.mm;
    if (s.r === to) todo.push({ r: to, p: end, mm: s.mm + apart(s.p, end) });
    for (const o of doors) {
      const other = o.a === s.r.room ? o.b : o.b === s.r.room ? o.a : null;
      const r = other && f.rooms.find((x) => x.room === other);
      if (!r || !through(r)) continue;
      const mm = s.mm + apart(s.p, o.at);
      const k = `${o.o.id}:${r.room.key}`;
      if (mm >= (best.get(k) ?? Infinity)) continue;
      best.set(k, mm);
      todo.push({ r, p: o.at, mm });
    }
  }
  return null;
}
