/**
 * What a room is called and used for is kept by the walls and containers around it. When one of them is added,
 * taken away or replaced, the room is the same to its owner (directive 2026-12-27 part 2, section 5.3): what was
 * chosen for it goes to the room that has most of its floor.
 */
import type { Design, SpaceTag } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, intersectionArea, type Room } from '@contain3r/geometry';

/** a room goes on as another when more than this share of the new one was its floor */
const SAME = 0.45;
const roomsOf = (d: Design) => detectRooms(d, detectSpaces(d)).rooms;
/** only these stand around rooms */
const bounds = (d: Design) => Object.values(d.entities).filter((e) => e.kind === 'container' || e.kind === 'wall' || e.kind === 'join');
function same(a: Design, b: Design): boolean {
  if (a.entities === b.entities && a.levels === b.levels) return true;
  const [x, y] = [bounds(a), bounds(b)];
  return x.length === y.length && x.every((e) => b.entities[e.id] === e);
}
const shared = (a: Room, b: Room) => a.rects.reduce((n, r) => n + b.rects.reduce((m, q) => m + intersectionArea(r, q), 0), 0);

/**
 * Uses and names to write down for rooms whose walls changed, null to take one away; empty when all is as it was.
 * Rooms are told by their floor: a key can come to stand for another room when a wall goes.
 */
export function keptRooms(before: Design, after: Design): Record<string, SpaceTag | null> {
  if (!Object.keys(before.spaces).length || same(before, after)) return {};
  const [was, now] = [roomsOf(before), roomsOf(after)];
  const pairs = was
    .flatMap((r) => (before.spaces[r.key] ? now.flatMap((q) => { const mm2 = r.levelId === q.levelId ? shared(r, q) : 0; return mm2 > SAME * q.areaMm2 ? [{ r, q, mm2 }] : []; }) : []))
    .sort((a, b) => b.mm2 - a.mm2 || a.q.key.localeCompare(b.q.key));
  const mine = new Map<string, SpaceTag>();
  const used = new Set<string>();
  for (const { r, q } of pairs) {
    if (used.has(r.key) || mine.has(q.key)) continue;
    used.add(r.key);
    mine.set(q.key, before.spaces[r.key]!);
  }
  const rooms = new Set(was.map((r) => r.key));
  const out: Record<string, SpaceTag | null> = {};
  for (const q of now) {
    const [tag, had] = [mine.get(q.key), before.spaces[q.key]];
    // what this step wrote down itself stays
    if (after.spaces[q.key] !== had || tag === had) continue;
    if (tag) out[q.key] = tag;
    else if (rooms.has(q.key)) out[q.key] = null;
  }
  return out;
}
