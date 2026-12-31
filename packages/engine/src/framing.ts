/**
 * The framing of an interior wall, once for the drawing and for the quantities (owner's brief of 2026-12-31,
 * section 14): every stud with its place and length, the opening each door needs, and the pocket a door slides
 * into, in which no stud stands. Typical framing of walls that carry no load; nothing here is engineered.
 */
import type { ContainerEntity, OpeningEntity, WallEntity } from '@contain3r/model/v4';
import { resolveDoor } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';

export const STUD_MM = 38.1;
/** height drawn for the header over an opening */
export const HEADER_MM = 90;
/** a gap over an opening lower than this has no short studs in it */
const LEAST_SHORT_MM = 200;

/** The container most of a wall stands in: the middle of one that goes from a container into the next lies in the seam. */
export function hostOfWall(w: WallEntity, containers: Iterable<ContainerEntity>): ContainerEntity | null {
  const [x0, x1, y0, y1] = [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
  let best: { c: ContainerEntity; mm: number } | null = null;
  for (const c of containers) {
    if (c.levelId !== w.levelId) continue;
    const q = containerRect(c);
    const [dx, dy] = [Math.min(x1, q.maxX) - Math.max(x0, q.minX), Math.min(y1, q.maxY) - Math.max(y0, q.minY)];
    const mm = dx < 0 || dy < 0 ? 0 : Math.hypot(dx, dy);
    if (mm > 1 && (!best || mm > best.mm || (mm === best.mm && c.id.localeCompare(best.c.id) < 0))) best = { c, mm };
  }
  return best?.c ?? null;
}

export interface FramedStud {
  /** left edge along the wall, mm */
  x: number;
  /** its foot and its top above the floor, mm */
  h0: number;
  h1: number;
  /** at the spacing, beside an opening to the top, beside it under the header, or over or under it */
  role: 'field' | 'king' | 'jack' | 'short';
}
export interface FramedOpening {
  id: string;
  /** the door or window itself */
  a: number;
  b: number;
  /** with the pocket of a pocket door: what the header spans */
  from: number;
  to: number;
  low: number;
  high: number;
  /** the pocket, along the wall; null for other doors */
  pocket: { from: number; to: number; fits: boolean } | null;
}
export interface WallFrame {
  lengthMm: number;
  heightMm: number;
  spacingMm: number;
  /** one bottom plate, and the rest on top */
  plates: number;
  studs: FramedStud[];
  openings: FramedOpening[];
  /** studs of wall height to buy: the full ones, one for each beside an opening, and those the short pieces are cut from */
  buy: number;
}

export function frameWall(wall: WallEntity, hosted: readonly OpeningEntity[], heightMm: number, spacingMm: number, plates: number): WallFrame {
  const len = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  const top = heightMm - Math.max(1, plates - 1) * STUD_MM;
  const openings = hosted
    .flatMap((o) => (o.hostId === null ? [] : [o]))
    .map((o): FramedOpening => {
      const [a, b] = [Math.max(0, o.offsetMm - o.widthMm / 2), Math.min(len, o.offsetMm + o.widthMm / 2)];
      const door = resolveDoor(o);
      const p = door?.operation !== 'pocket' ? null : door.hinge === 'end' ? { from: b, to: b + o.widthMm } : { from: a - o.widthMm, to: a };
      const pocket = p && { from: Math.max(0, p.from), to: Math.min(len, p.to), fits: p.from >= -1 && p.to <= len + 1 };
      return { id: o.id, a, b, from: Math.min(a, pocket?.from ?? a), to: Math.max(b, pocket?.to ?? b), low: o.sillMm, high: Math.min(top, o.sillMm + o.heightMm), pocket };
    })
    .sort((p, q) => p.a - q.a);
  const studs: FramedStud[] = [];
  const last = len - STUD_MM;
  const field = (x: number) => {
    const h = openings.find((q) => x + STUD_MM > q.from - 2 * STUD_MM && x < q.to + 2 * STUD_MM);
    if (!h) studs.push({ x, h0: STUD_MM, h1: top, role: 'field' });
    else if (x >= h.from && x + STUD_MM <= h.to) {
      if (top - h.high > LEAST_SHORT_MM) studs.push({ x, h0: h.high + HEADER_MM, h1: top, role: 'short' });
      if (h.low > 100 && x >= h.a && x + STUD_MM <= h.b) studs.push({ x, h0: STUD_MM, h1: h.low - STUD_MM, role: 'short' });
    }
  };
  if (last > 0) {
    // the first stud stands at the start; the others have their middle on the spacing, so that two boards meet on one stud
    field(0);
    for (let n = 1; n * spacingMm + STUD_MM / 2 <= last + 0.5; n++) field(n * spacingMm - STUD_MM / 2);
    // the end of the wall has a stud, unless an opening or its own studs reach it
    if (!openings.some((q) => q.to + 2 * STUD_MM > last)) studs.push({ x: last, h0: STUD_MM, h1: top, role: 'field' });
  }
  for (const h of openings) {
    for (const x of [h.from - 2 * STUD_MM, h.to + STUD_MM]) if (x >= -0.5 && x <= last + 0.5) studs.push({ x, h0: STUD_MM, h1: top, role: 'king' });
    for (const x of [h.from - STUD_MM, h.to]) if (x >= -0.5 && x <= last + 0.5) studs.push({ x, h0: STUD_MM, h1: h.high, role: 'jack' });
  }
  studs.sort((p, q) => p.x - q.x || p.h0 - q.h0);
  // short pieces come out of whole studs, the longest first
  const rest: number[] = [];
  const whole = top - STUD_MM;
  for (const l of studs.filter((s) => s.role === 'short').map((s) => s.h1 - s.h0).sort((p, q) => q - p)) {
    const n = rest.findIndex((r) => r >= l + 3);
    if (n < 0) rest.push(whole - l - 3);
    else rest[n]! -= l + 3;
  }
  return { lengthMm: len, heightMm, spacingMm, plates, studs, openings, buy: studs.filter((s) => s.role !== 'short').length + rest.length };
}
