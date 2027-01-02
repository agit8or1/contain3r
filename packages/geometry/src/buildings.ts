/**
 * Which containers make one building: those that touch or stand over each other, on any floor. A home and its guest
 * house are two; what joins them outside (a deck, a roof) does not make them one.
 */
import type { Design } from '@contain3r/model/v4';
import { containerRect } from './footprint.js';
import { CASTING_TOL } from './analysis.js';

/** the number of the building of each container, in the order they stand in the design */
export function buildingsOf(d: Pick<Design, 'entities'>): Map<string, number> {
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [{ id: e.id, r: containerRect(e) }] : []));
  const out = new Map<string, number>();
  let n = 0;
  for (const first of boxes) {
    if (out.has(first.id)) continue;
    const todo = [first];
    out.set(first.id, n);
    for (let a = todo.pop(); a; a = todo.pop())
      for (const b of boxes) {
        if (out.has(b.id)) continue;
        const gap = Math.max(b.r.minX - a.r.maxX, a.r.minX - b.r.maxX, b.r.minY - a.r.maxY, a.r.minY - b.r.maxY);
        if (gap > CASTING_TOL) continue;
        out.set(b.id, n);
        todo.push(b);
      }
    n++;
  }
  return out;
}
