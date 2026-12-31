/**
 * The pieces of wall that are really there (owner's brief of 2026-12-31, section 20): the inside faces of
 * a container and the faces of an interior wall, between the doors and the walls taken out. Board and
 * trim are cut for these, not for a length with the doors taken off somewhere.
 */
import { OPENING_DEFS, type ContainerEntity, type Design, type OpeningEntity, type WallEntity } from '@contain3r/model/v4';
import { TOUCH_TOL, interiorRect, joinCut, openingPlacement } from '@contain3r/geometry';
import { interiorSize } from './takeoff2/engine.js';

export interface WallSegment {
  /** “side wall 1”, “end wall 2” */
  wall: string;
  /** along the face from its start, mm */
  from: number;
  to: number;
}
type Span = [number, number];
/** what is left of 0…length without the gaps */
export function without(length: number, gaps: readonly Span[], least = 1): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (Math.min(a, length) - at > least) out.push([at, Math.min(a, length)]);
    at = Math.max(at, Math.min(b, length));
  }
  if (length - at > least) out.push([at, length]);
  return out;
}

const isDoor = (o: OpeningEntity) => OPENING_DEFS[o.type].kind === 'door';
const doorsIn = (d: Design, hostId: string) => Object.values(d.entities).filter((e): e is OpeningEntity => e.kind === 'opening' && e.hostId === hostId && isDoor(e));

/** The faces inside a container that are left where walls are taken out down to the floor; with `doors`, also without its doors. */
export function containerSegments(d: Design, c: ContainerEntity, doors: boolean): WallSegment[] {
  const ir = interiorRect(c);
  const i = interiorSize(c);
  const gaps: { x: boolean; at: number; s: Span }[] = [];
  for (const j of Object.values(d.entities)) {
    if (j.kind !== 'join' || (j.a !== c.id && j.b !== c.id)) continue;
    const o = d.entities[j.a === c.id ? j.b : j.a];
    const f = o?.kind === 'container' ? joinCut(c, o, j) : null;
    // one that starts above the floor leaves the wall, and its trim, along the floor
    if (f && (f.sillMm ?? 0) <= TOUCH_TOL) gaps.push({ x: f.axis === 'y', at: f.at, s: [f.from, f.to] });
  }
  if (doors)
    for (const o of doorsIn(d, c.id)) {
      const p = openingPlacement(o, c);
      if (!p) continue;
      const x = Math.abs(p.dir.x) > 0.5;
      const [a, b] = x ? [p.a.x, p.b.x] : [p.a.y, p.b.y];
      gaps.push({ x, at: x ? p.center.y : p.center.x, s: [Math.min(a, b), Math.max(a, b)] });
    }
  // the long sides first, then the ends; each by where it lies on the plan
  const faces = [
    { x: true, at: ir.minY, from: ir.minX, len: ir.maxX - ir.minX },
    { x: true, at: ir.maxY, from: ir.minX, len: ir.maxX - ir.minX },
    { x: false, at: ir.minX, from: ir.minY, len: ir.maxY - ir.minY },
    { x: false, at: ir.maxX, from: ir.minY, len: ir.maxY - ir.minY },
  ];
  const long = faces.filter((f) => Math.abs(f.len - i.L) <= Math.abs(f.len - i.W));
  const near = i.W / 2;
  return [...long, ...faces.filter((f) => !long.includes(f))].flatMap((f, n) => {
    const mine = gaps.filter((g) => g.x === f.x && Math.abs(g.at - f.at) < near).map((g): Span => [Math.max(0, g.s[0] - f.from), Math.max(0, g.s[1] - f.from)]);
    return without(f.len, mine).map(([from, to]) => ({ wall: n < 2 ? `side wall ${n + 1}` : `end wall ${n - 1}`, from, to }));
  });
}

/** An interior wall between its doors. */
export function wallSegments(d: Design, w: WallEntity): Span[] {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  return without(len, doorsIn(d, w.id).flatMap((o): Span[] => (o.hostId === null ? [] : [[Math.max(0, o.offsetMm - o.widthMm / 2), Math.max(0, o.offsetMm + o.widthMm / 2)]])));
}
/** How the parts of one face are told apart: nothing where it is whole. */
export const partName = (n: number, of: number): string => (of > 1 ? `, stretch ${n + 1} of ${of}` : '');
