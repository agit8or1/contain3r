/**
 * Stretches of wall as seen from inside the rooms: what electrical devices are placed on. A run is
 * a straight piece of a container's inner face or of one side of an interior wall, between
 * corners, doors and removed walls. Windows stay in the run and are listed with their sills.
 */
import { OPENING_DEFS, resolveDoor, type ContainerEntity, type Design, type OpeningEntity, type Rotation, type WallEntity } from '@contain3r/model/v4';
import { joinCut, openingNeighbour } from './analysis.js';
import { containerRect, openingHost, openingPlacement, type Pt, type Rect } from './footprint.js';
import { interiorRect, wallObstacle } from './rooms.js';

export interface WallRunPiece {
  hostId: string;
  levelId: string;
  /** the way the face looks into the room, as an item's rotation (0: plan north) */
  rot: Rotation;
  /** true: along x, at y = `at`; false: along y, at x = `at` */
  horiz: boolean;
  at: number;
  from: number;
  to: number;
  /** what ends the run at each end: a door (or a way through) or a corner */
  fromDoor: string | null;
  toDoor: string | null;
  windows: { from: number; to: number; sillMm: number }[];
}
const FRONT: Record<Rotation, Pt> = { 0: { x: 0, y: -1 }, 90: { x: 1, y: 0 }, 180: { x: 0, y: 1 }, 270: { x: -1, y: 0 } };
export const facing = (rot: Rotation): Pt => FRONT[rot];
export const runPoint = (r: Pick<WallRunPiece, 'horiz' | 'at'>, t: number): Pt => (r.horiz ? { x: t, y: r.at } : { x: r.at, y: t });

interface Cut {
  from: number;
  to: number;
  door: string | null;
}
const inside = (r: Rect, p: Pt) => p.x > r.minX && p.x < r.maxX && p.y > r.minY && p.y < r.maxY;

export function wallRuns(d: Pick<Design, 'entities'>, levelId: string): WallRunPiece[] {
  const es = Object.values(d.entities);
  const boxes = es.filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === levelId);
  const walls = es.filter((e): e is WallEntity => e.kind === 'wall' && e.levelId === levelId && (Math.abs(e.x1 - e.x2) < 1 || Math.abs(e.y1 - e.y2) < 1));
  const hosted = new Map<string, OpeningEntity[]>();
  for (const e of es)
    if (e.kind === 'opening' && e.hostId !== null) {
      const a = hosted.get(e.hostId);
      if (a) a.push(e);
      else hosted.set(e.hostId, [e]);
    }
  // a door in the wall of one container goes through the wall of the one beside it as well
  const through = new Map<string, OpeningEntity[]>();
  for (const c of boxes)
    for (const o of hosted.get(c.id) ?? []) {
      const n = openingNeighbour(o, c, boxes);
      if (n) through.set(n.id, [...(through.get(n.id) ?? []), o]);
    }
  const obstacles = walls.map((w) => ({ id: w.id, r: wallObstacle(w, 0) }));
  const inner = boxes.map(interiorRect);
  const shells = boxes.map(containerRect);
  const out: WallRunPiece[] = [];

  const add = (hostId: string, rot: Rotation, at: number, from: number, to: number, cuts: Cut[], windows: WallRunPiece['windows']) => {
    const horiz = rot === 0 || rot === 180;
    const f = FRONT[rot];
    // an interior wall that meets the face splits it; one that lies along it hides it
    for (const o of obstacles) {
      if (o.id === hostId) continue;
      const [lo, hi, a, b] = horiz ? [o.r.minX, o.r.maxX, o.r.minY, o.r.maxY] : [o.r.minY, o.r.maxY, o.r.minX, o.r.maxX];
      const p = at + (horiz ? f.y : f.x) * 60;
      if (a < p + 60 && b > p - 60) cuts.push({ from: lo, to: hi, door: null });
    }
    cuts.sort((x, y) => x.from - y.from);
    let start = from;
    let startDoor: string | null = null;
    const push = (end: number, endDoor: string | null) => {
      if (end - start < 60) return;
      const mid = (start + end) / 2;
      const p = horiz ? { x: mid, y: at + f.y * 150 } : { x: at + f.x * 150, y: mid };
      if (!shells.some((r) => inside(r, p))) return;
      out.push({ hostId, levelId, rot, horiz, at, from: start, to: end, fromDoor: startDoor, toDoor: endDoor, windows: windows.filter((w) => w.to > start && w.from < end) });
    };
    for (const c of cuts) {
      if (c.to <= start) continue;
      if (c.from >= to) break;
      push(Math.min(c.from, to), c.door);
      start = c.to;
      startDoor = c.door;
    }
    if (start < to) push(to, null);
  };

  const openingsOn = (host: ContainerEntity | WallEntity, horiz: boolean, near: number | null) => {
    const cuts: Cut[] = [];
    const windows: WallRunPiece['windows'] = [];
    for (const o of [...(hosted.get(host.id) ?? []), ...(through.get(host.id) ?? [])]) {
      const p = openingPlacement(o, openingHost(d, o));
      if (!p || Math.abs(horiz ? p.dir.y : p.dir.x) > 0.5) continue;
      if (near !== null && Math.abs((horiz ? p.center.y : p.center.x) - near) > 200) continue;
      const c = horiz ? p.center.x : p.center.y;
      const span = { from: c - o.widthMm / 2, to: c + o.widthMm / 2 };
      if (OPENING_DEFS[o.type].kind === 'door') cuts.push({ ...span, door: o.id });
      else windows.push({ ...span, sillMm: o.sillMm });
    }
    return { cuts, windows };
  };

  boxes.forEach((c, i) => {
    const r = inner[i]!;
    const ext = shells[i]!;
    const removed: { axis: 'x' | 'y'; at: number; from: number; to: number; id: string }[] = [];
    for (const j of es) {
      if (j.kind !== 'join' || (j.a !== c.id && j.b !== c.id)) continue;
      const a = d.entities[j.a];
      const b = d.entities[j.b];
      const f = a?.kind === 'container' && b?.kind === 'container' ? joinCut(a, b, j) : null;
      if (f && (f.sillMm ?? 0) < 900) removed.push({ axis: f.axis, at: f.at, from: f.from, to: f.to, id: j.id });
    }
    const sides: [Rotation, number, number, number, number][] = [
      [180, r.minY, r.minX, r.maxX, ext.minY],
      [0, r.maxY, r.minX, r.maxX, ext.maxY],
      [90, r.minX, r.minY, r.maxY, ext.minX],
      [270, r.maxX, r.minY, r.maxY, ext.maxX],
    ];
    for (const [rot, at, from, to, line] of sides) {
      const horiz = rot === 0 || rot === 180;
      const o = openingsOn(c, horiz, line);
      for (const f of removed) if ((f.axis === 'y') === horiz && Math.abs(f.at - line) < 100) o.cuts.push({ from: f.from, to: f.to, door: f.id });
      add(c.id, rot, at, from, to, o.cuts, o.windows);
    }
  });
  for (const w of walls) {
    const horiz = Math.abs(w.y1 - w.y2) < 1;
    const [from, to] = horiz ? [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)] : [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
    const mid = horiz ? w.y1 : w.x1;
    for (const rot of (horiz ? [0, 180] : [90, 270]) as Rotation[]) {
      const f = FRONT[rot];
      const o = openingsOn(w, horiz, null);
      add(w.id, rot, mid + ((horiz ? f.y : f.x) * w.thicknessMm) / 2, from, to, o.cuts, o.windows);
    }
  }
  return out;
}

/** The part of a wall a pocket door slides into: nothing can be put in or fixed to it. Null for other doors. */
export function pocketCavity(d: Pick<Design, 'entities'>, o: OpeningEntity): { rect: Rect; mid: Pt; from: number; to: number } | null {
  const door = resolveDoor(o);
  const host = openingHost(d, o);
  const p = openingPlacement(o, host);
  if (door?.operation !== 'pocket' || !p || !host) return null;
  const s = door.hinge === 'end' ? 1 : -1;
  const [a, b] = [o.widthMm / 2, o.widthMm * 1.5].map((t) => ({ x: p.center.x + p.dir.x * s * t, y: p.center.y + p.dir.y * s * t })) as [Pt, Pt];
  const half = (host.kind === 'wall' ? host.thicknessMm : 100) / 2 + 30;
  const across = { x: Math.abs(p.normal.x) * half, y: Math.abs(p.normal.y) * half };
  const along = o.hostId === null ? 0 : o.offsetMm;
  const ends = [along + (s * o.widthMm) / 2, along + s * o.widthMm * 1.5];
  return { rect: { minX: Math.min(a.x, b.x) - across.x, maxX: Math.max(a.x, b.x) + across.x, minY: Math.min(a.y, b.y) - across.y, maxY: Math.max(a.y, b.y) + across.y }, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, from: Math.min(...ends), to: Math.max(...ends) };
}

/** a corner post with its weld is about 7 in each way, mm */
export const CORNER_POST_MM = 178;
export const cornerPosts = (r: Rect): Rect[] => [r.minX, r.maxX - CORNER_POST_MM].flatMap((x) => [r.minY, r.maxY - CORNER_POST_MM].map((y) => ({ minX: x, maxX: x + CORNER_POST_MM, minY: y, maxY: y + CORNER_POST_MM })));

/** room for a box beside a corner post, mm */
const BOX_BESIDE_POST_MM = 50;
/** The runs less the pockets of pocket doors and the corner posts, for what needs a box or pipes in the wall: a post is not drilled. What is left beyond a pocket still counts as beside its door. */
export function runsClearOfPockets(d: Pick<Design, 'entities'>, levelId: string, boxes = true): WallRunPiece[] {
  const pockets = Object.values(d.entities).flatMap((o) => {
    const c = o.kind === 'opening' && o.levelId === levelId && o.hostId !== null ? pocketCavity(d, o) : null;
    return c ? [{ id: o.id, hostId: (o as OpeningEntity).hostId, rect: c.rect }] : [];
  });
  // what hangs on the lining is wide, and its middle stands clear of a post by itself (`boxes` false)
  const posts = Object.values(d.entities).flatMap((c) => (boxes && c.kind === 'container' && c.levelId === levelId ? cornerPosts(containerRect(c)) : []));
  return wallRuns(d, levelId).flatMap((run) => {
    let left = [run];
    for (const p of pockets) {
      if (p.hostId !== run.hostId || (run.horiz ? run.at < p.rect.minY || run.at > p.rect.maxY : run.at < p.rect.minX || run.at > p.rect.maxX)) continue;
      const [a, b] = run.horiz ? [p.rect.minX, p.rect.maxX] : [p.rect.minY, p.rect.maxY];
      left = left.flatMap((r) => (b <= r.from || a >= r.to ? [r] : [{ ...r, to: a, toDoor: p.id }, { ...r, from: b, fromDoor: p.id }].filter((x) => x.to - x.from >= 60)));
    }
    for (const p of posts) {
      if (run.horiz ? run.at < p.minY || run.at > p.maxY : run.at < p.minX || run.at > p.maxX) continue;
      const [a, b] = run.horiz ? [p.minX - BOX_BESIDE_POST_MM, p.maxX + BOX_BESIDE_POST_MM] : [p.minY - BOX_BESIDE_POST_MM, p.maxY + BOX_BESIDE_POST_MM];
      left = left.flatMap((r) => {
        if (b <= r.from || a >= r.to) return [r];
        const [before, after] = [a - r.from >= 60, r.to - b >= 60];
        // a post at the end of a run takes nothing from what ends it: the door is still the next thing along the wall
        return [...(before ? [{ ...r, to: a, toDoor: after ? null : r.toDoor }] : []), ...(after ? [{ ...r, from: b, fromDoor: before ? null : r.fromDoor }] : [])];
      });
    }
    return left;
  });
}

/** The nearest wall face to a point within `max` mm, for putting a device on it. */
export function nearestRun(runs: readonly WallRunPiece[], p: Pt, max: number): { run: WallRunPiece; t: number; dist: number } | null {
  let best: { run: WallRunPiece; t: number; dist: number } | null = null;
  for (const run of runs) {
    const along = run.horiz ? p.x : p.y;
    const t = Math.max(run.from + 40, Math.min(run.to - 40, along));
    const q = runPoint(run, t);
    const f = FRONT[run.rot];
    const behind = (p.x - q.x) * f.x + (p.y - q.y) * f.y < 0;
    const dist = Math.hypot(p.x - q.x, p.y - q.y) + (behind ? 40 : 0);
    if (dist <= max && (!best || dist < best.dist)) best = { run, t, dist };
  }
  return best;
}
