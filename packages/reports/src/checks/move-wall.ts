/**
 * Moving an interior wall (directive 2026-12-27, phases 7.9 and 8.10): the last thing tried for a room that is too
 * tight, after moving, turning and changing what stands in it. The wall moves square to itself, away from the room;
 * walls that end on it follow, with their doors where they were. Whether the result works is for the checks to say.
 */
import { formatLength, type Design, type Entity, type FurnitureEntity, type WallEntity } from '@contain3r/model/v4';
import { containsPt, entityRect } from '@contain3r/geometry';
import type { Facts, RoomFacts } from './facts.js';

export interface WallMove {
  next: Design;
  label: string;
  /** for the order: the distance, more when other things move along */
  mm: number;
  /** the distance itself */
  by: number;
  wall: string;
}
/** how far a wall is moved, the least first, mm: 3 in to 2 ft */
const STEPS = [76, 152, 229, 305, 457, 610] as const;
/** an end nearer than this to the middle of a wall ends on it; an item or device nearer than this to its face stands at it */
const ON_MM = 120;
const AT_MM = 200;
/** a door keeps this much wall beside it */
const DOOR_END_MM = 60;

const along = (w: WallEntity): 'x' | 'y' | null => (Math.abs(w.y1 - w.y2) < 1 ? 'x' : Math.abs(w.x1 - w.x2) < 1 ? 'y' : null);

/** The design with a wall moved by `by` (mm, square to it); null when a wall or door cannot follow, or something it takes along is locked. */
export function withWallMoved(d: Design, id: string, by: number, take: readonly FurnitureEntity[] = []): Design | null {
  const w = d.entities[id];
  if (w?.kind !== 'wall' || w.locked) return null;
  const a = along(w);
  if (!a || take.some((e) => e.locked)) return null;
  const line = a === 'x' ? w.y1 : w.x1;
  const [lo, hi] = a === 'x' ? [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)] : [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
  const entities: Record<string, Entity> = { ...d.entities };
  const shift = a === 'x' ? { x: 0, y: by } : { x: by, y: 0 };
  entities[id] = { ...w, x1: w.x1 + shift.x, x2: w.x2 + shift.x, y1: w.y1 + shift.y, y2: w.y2 + shift.y };
  for (const v of Object.values(d.entities)) {
    if (v.levelId !== w.levelId || v.id === id) continue;
    if (v.kind === 'wall' && along(v) && along(v) !== a) {
      const meets = (x: number, y: number) => (a === 'x' ? Math.abs(y - line) < ON_MM && x > lo - ON_MM && x < hi + ON_MM : Math.abs(x - line) < ON_MM && y > lo - ON_MM && y < hi + ON_MM);
      const [first, last] = [meets(v.x1, v.y1), meets(v.x2, v.y2)];
      if (!first && !last) continue;
      if (v.locked || (first && last)) return null;
      const n: WallEntity = first ? { ...v, x1: v.x1 + shift.x, y1: v.y1 + shift.y } : { ...v, x2: v.x2 + shift.x, y2: v.y2 + shift.y };
      const length = (q: WallEntity) => Math.hypot(q.x2 - q.x1, q.y2 - q.y1);
      // it may not turn round
      if (length(n) < 150 || Math.sign(n.x2 - n.x1) !== Math.sign(v.x2 - v.x1) || Math.sign(n.y2 - n.y1) !== Math.sign(v.y2 - v.y1)) return null;
      entities[v.id] = n;
      const grown = length(n) - length(v);
      for (const o of Object.values(d.entities)) {
        if (o.kind !== 'opening' || o.hostId !== v.id) continue;
        // measured from the start of the wall: a door stays where it is when the start moves
        const offsetMm = first ? o.offsetMm + grown : o.offsetMm;
        if (offsetMm - o.widthMm / 2 < DOOR_END_MM || offsetMm + o.widthMm / 2 > length(n) - DOOR_END_MM) return null;
        if (first) entities[o.id] = { ...o, offsetMm };
      }
    }
    // what hangs on it, placed by hand, goes with it; the rest is laid out again
    if (v.kind === 'device' && !v.auto) {
      const [across, on] = a === 'x' ? [v.cy, v.cx] : [v.cx, v.cy];
      if (Math.abs(across - line) < ON_MM && on > lo && on < hi) {
        if (v.locked) return null;
        entities[v.id] = { ...v, cx: v.cx + shift.x, cy: v.cy + shift.y };
      }
    }
  }
  for (const e of take) entities[e.id] = { ...e, cx: e.cx + shift.x, cy: e.cy + shift.y };
  return { ...d, entities };
}

/** Ways to give a room more floor by moving one of its interior walls, the smallest first. */
export function wallMoves(d: Design, f: Facts, room: RoomFacts): WallMove[] {
  const out: WallMove[] = [];
  const inside = (x: number, y: number) => room.room.rects.some((r) => containsPt(r, { x, y }));
  for (const w of Object.values(d.entities)) {
    if (w.kind !== 'wall' || w.type !== 'interior' || w.locked || w.levelId !== room.room.levelId) continue;
    const a = along(w);
    if (!a) continue;
    const reach = w.thicknessMm / 2 + 150;
    // along a long wall this room may be at one end only
    const at = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => ({ x: w.x1 + (w.x2 - w.x1) * k, y: w.y1 + (w.y2 - w.y1) * k }));
    const side = (s: number) => at.some((p) => (a === 'x' ? inside(p.x, p.y + s * reach) : inside(p.x + s * reach, p.y)));
    const [low, high] = [side(-1), side(1)];
    if (low === high) continue;
    const away = low ? 1 : -1;
    const line = a === 'x' ? w.y1 : w.x1;
    const [lo, hi] = a === 'x' ? [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)] : [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
    // on its other side: what stands at the wall may go along
    const beyond = Object.values(d.entities).filter((e): e is FurnitureEntity => {
      if (e.kind !== 'furniture' || e.levelId !== w.levelId) return false;
      const r = entityRect(d, e)!;
      const [near, from, to] = a === 'x' ? [away > 0 ? r.minY - line : line - r.maxY, r.minX, r.maxX] : [away > 0 ? r.minX - line : line - r.maxX, r.minY, r.maxY];
      return near > -1 && near < w.thicknessMm / 2 + AT_MM && to > lo && from < hi;
    });
    const words = a === 'x' ? (away > 0 ? 'down' : 'up') : away > 0 ? 'right' : 'left';
    const other = f.rooms.find((r) => r !== room && r.room.levelId === w.levelId && at.some((p) => r.room.rects.some((q) => containsPt(q, a === 'x' ? { x: p.x, y: p.y + away * reach } : { x: p.x + away * reach, y: p.y }))));
    for (const mm of STEPS)
      for (const take of beyond.length ? [[], beyond] : [[]]) {
        const next = withWallMoved(d, w.id, away * mm, take);
        if (next) out.push({ next, mm: mm + take.length * 100, by: mm, wall: w.id, label: `Move the wall${other ? ` between ${room.name} and ${other.name}` : ` of ${room.name}`} ${formatLength(mm, d.units)} ${words}${take.length ? ', with what stands at it on the other side' : ''}` });
      }
  }
  return out.sort((x, y) => x.mm - y.mm);
}
