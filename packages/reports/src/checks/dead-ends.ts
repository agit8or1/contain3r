/**
 * Floor that is there and of no use (directive R2 2026-12-27, section 21): the end of a hall past its last
 * door with nothing standing there, and corners too narrow to use. Read from how the floor of each room is
 * used (`geometry/src/floor-use.ts`); no part of the room is invented. Lengths are planning values.
 */
import { OUTDOOR_DEFS } from '@contain3r/model/v4';
import { containsPt, entityRect, type Rect } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

/** a shorter end is the room a door needs to swing and a person to turn */
export const DEAD_END_MM = 1219;
/** this far beside the hall something still belongs to it */
const BESIDE_MM = 500;
const STEP_MM = 50;

export interface DeadEnd {
  r: RoomFacts;
  lengthMm: number;
  widthMm: number;
  rect: Rect;
}
export function deadEnds(f: Facts): DeadEnd[] {
  const levels = f.d.levels.map((l) => l.id);
  const stairs = Object.values(f.d.entities).flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' ? [{ at: levels.indexOf(e.levelId), rect: entityRect(f.d, e)! }] : []));
  return f.rooms.flatMap((r) => {
    const ground = r.finished?.rects ?? r.room.rects;
    const level = levels.indexOf(r.room.levelId);
    // stairs from the floor below arrive here as well
    const things = [...r.furniture.map((e) => entityRect(f.d, e)!), ...stairs.filter((s) => s.at === level || s.at === level - 1).map((s) => s.rect)];
    return r.halls.flatMap((h): DeadEnd[] => {
      const b = h.bounds;
      const along = b.maxX - b.minX >= b.maxY - b.minY;
      const [lo, hi, a0, a1] = along ? [b.minX, b.maxX, b.minY, b.maxY] : [b.minY, b.maxY, b.minX, b.maxX];
      const floor = (s: number, t: number) => ground.some((q) => containsPt(q, along ? { x: s, y: t } : { x: t, y: s }));
      /** from … to along the hall where something is reached from it */
      const spans = [
        ...things.map((q) => (along ? [q.minX, q.maxX, q.minY, q.maxY] : [q.minY, q.maxY, q.minX, q.maxX]) as [number, number, number, number]),
        ...r.openings.filter((o) => o.passage).map((o): [number, number, number, number] => {
          const [s, t] = along ? [o.at.x, o.at.y] : [o.at.y, o.at.x];
          return [s - o.o.widthMm / 2, s + o.o.widthMm / 2, t, t];
        }),
      ].filter(([p, q, u, v]) => p < hi + BESIDE_MM && q > lo - BESIDE_MM && u < a1 + BESIDE_MM && v > a0 - BESIDE_MM);
      const used = (s: number) => floor(s, a0 - 150) || floor(s, a1 + 150) || spans.some(([p, q]) => s >= p && s <= q);
      const end = (from: number, dir: 1 | -1): number => {
        // something at the end itself: more floor, a door, a chair
        if (floor(from + dir * 150, (a0 + a1) / 2) || spans.some(([p, q]) => (dir > 0 ? q > from - 1 : p < from + 1))) return 0;
        let n = 0;
        while (n < hi - lo && !used(from - dir * (n + 1))) n += STEP_MM;
        return Math.min(n, hi - lo);
      };
      const ends = ([[lo, -1], [hi, 1]] as const).map(([from, dir]) => ({ from, dir, n: end(from, dir) })).filter((e) => e.n >= DEAD_END_MM);
      return ends.map(({ from, dir, n }) => {
        const [p, q] = dir > 0 ? [from - n, from] : [from, from + n];
        return { r, lengthMm: n, widthMm: h.widthMm, rect: along ? { minX: p, maxX: q, minY: a0, maxY: a1 } : { minX: a0, maxX: a1, minY: p, maxY: q } };
      });
    });
  });
}
