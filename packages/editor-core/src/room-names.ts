/**
 * What a room is called and used for is kept by the walls and containers around it. When one of them is added,
 * taken away or replaced, the room is the same to its owner (directive 2026-12-27 part 2, section 5.3): what was
 * chosen for it goes to the room that has most of its floor.
 */
import type { ContainerEntity, Design, SpaceTag } from '@contain3r/model/v4';
import { detectRooms, detectSpaces, intersectionArea, type Pt, type Rect, type Room } from '@contain3r/geometry';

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

/** the ways a plan can be turned or mirrored: plan x and y of a step along x, and of one along y */
const TURNS = [[1, 0, 0, 1], [-1, 0, 0, -1], [0, 1, -1, 0], [0, -1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0]] as const;
type Move = (p: Pt) => Pt;
const near = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
/** Where the floor of each container that moved went: slid, turned or mirrored, by what went the same way with it. */
function moves(a: Design, b: Design): Map<string, Move> {
  const out = new Map<string, Move>();
  const gone: { id: string; from: Pt[]; to: Pt[] }[] = [];
  const boxes: [ContainerEntity, ContainerEntity][] = [];
  for (const e of Object.values(a.entities)) {
    const f = b.entities[e.id];
    if (!f || f === e || f.kind !== e.kind) continue;
    if (e.kind === 'wall' && f.kind === 'wall') gone.push({ id: e.id, from: [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }], to: [{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }] });
    else if ('cx' in e && 'cx' in f && typeof e.cx === 'number' && typeof f.cx === 'number') gone.push({ id: e.id, from: [{ x: e.cx, y: e.cy! }], to: [{ x: f.cx, y: f.cy! }] });
    if (e.kind === 'container' && f.kind === 'container' && (e.cx !== f.cx || e.cy !== f.cy || e.rot !== f.rot)) boxes.push([e, f]);
  }
  for (const [e, f] of boxes) {
    if (out.has(e.id)) continue;
    let best: { go: Move; ids: string[] } | null = null;
    for (const [xx, xy, yx, yy] of TURNS) {
      const go: Move = (p) => ({ x: f.cx + (p.x - e.cx) * xx + (p.y - e.cy) * yx, y: f.cy + (p.x - e.cx) * xy + (p.y - e.cy) * yy });
      const ids = gone.filter((g) => g.from.every((p) => g.to.some((q) => near(go(p), q)))).map((g) => g.id);
      if (!best || ids.length > best.ids.length) best = { go, ids };
    }
    out.set(e.id, best!.go);
    for (const id of best!.ids) if (!out.has(id)) out.set(id, best!.go);
  }
  return out;
}
const moved = (r: Rect, go: Move): Rect => {
  const [p, q] = [go({ x: r.minX, y: r.minY }), go({ x: r.maxX, y: r.maxY })];
  return { minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minY: Math.min(p.y, q.y), maxY: Math.max(p.y, q.y) };
};

/**
 * Uses and names to write down for rooms whose walls changed, null to take one away; empty when all is as it was.
 * Rooms are told by their floor, which goes along with the container it is in: a key can come to stand for another
 * room when a wall goes.
 */
export function keptRooms(before: Design, after: Design): Record<string, SpaceTag | null> {
  if (!Object.keys(before.spaces).length || same(before, after)) return {};
  const went = moves(before, after);
  const now = roomsOf(after);
  const was = roomsOf(before).map((r) => {
    const box = r.containerIds[0];
    const [go, to] = [box ? went.get(box) : undefined, box ? after.entities[box] : undefined];
    return { ...r, levelId: to?.levelId ?? r.levelId, rects: go ? r.rects.map((q) => moved(q, go)) : r.rects };
  });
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
