/**
 * Rooms: spaces subdivided by interior walls, with exact net floor areas and dimensions.
 *
 * Method (exact for orthogonal geometry):
 * 1. The interior floor of a space is the union of its containers' interior rectangles (typical
 *    published interior sizes — unverified, see specs.ts), plus, for each wall-removal join, the
 *    strip through the removed wall between the two interiors (over their shared length).
 * 2. Orthogonal interior walls are obstacles: their full thickness is removed from the floor. A wall
 *    end that stops short of another wall or the container's inner face by less than
 *    WALL_CLOSE_MM still closes the room (a drawing tolerance for hand-drawn ends).
 * 3. The floor is cut into a grid at every rectangle and wall edge; free cells that share an edge
 *    are connected. Each connected component is a room. Areas are sums of exact cell areas.
 * Doors in walls do not merge rooms (rooms are bounded by walls, as on drawings).
 * Diagonal walls do not split rooms yet; they are reported so the UI can say so.
 */
import {
  CONTAINER_SPECS,
  containerDims,
  hostSideLengthMm,
  type ContainerEntity,
  type Design,
  type JoinEntity,
  type Side,
  type SpaceTag,
  type WallEntity,
} from '@contain3r/model/v4';
import { containerRect, unionRect, type Pt, type Rect } from './footprint.js';
import { TOUCH_TOL, joinCut, unionArea, type Space } from './analysis.js';

/** Gaps shorter than this between a wall end and another boundary are treated as closed (drawing tolerance). */
export const WALL_CLOSE_MM = 100;
/** Walls within this angle of the axes count as orthogonal (radians, ~0.06°). */
const ORTHO_TOL = 1e-3;

export interface Room {
  /** Space key for a single-room space (so existing space tags keep working), else space key + '#' + bounding wall ids. */
  key: string;
  spaceKey: string;
  levelId: string;
  containerIds: string[];
  /** net interior floor area (typical interior sizes — unverified), mm² */
  areaMm2: number;
  /**
   * The part of the room's floor inside each container's interior, mm² (strips through removed
   * walls belong to no container). Sums to areaMm2 less those strips.
   */
  floorByContainer: Record<string, number>;
  bounds: Rect;
  /** true when the room is a plain rectangle (then width × depth = area) */
  rectangular: boolean;
  /** bounding width (plan x) and depth (plan y), mm */
  widthMm: number;
  depthMm: number;
  wallIds: string[];
  labelAt: Pt;
  /** the room's exact floor as rectangles that do not overlap (their areas sum to areaMm2) */
  rects: readonly Rect[];
  tag: SpaceTag;
}

export interface RoomsResult {
  rooms: Room[];
  /** walls on the level that are not orthogonal (they do not split rooms yet) */
  diagonalWallIds: string[];
}

/** Interior rectangle of a container (typical interior sizes, unverified). */
export function interiorRect(c: ContainerEntity): Rect {
  const ext = containerDims(c);
  const int =
    c.spec === 'custom'
      ? { lengthMm: Math.max(0, ext.lengthMm - 160), widthMm: Math.max(0, ext.widthMm - 86) }
      : CONTAINER_SPECS[c.spec].interior;
  const r = containerRect(c);
  const q = c.rot === 90 || c.rot === 270;
  const ix = (q ? ext.widthMm - int.widthMm : ext.lengthMm - int.lengthMm) / 2;
  const iy = (q ? ext.lengthMm - int.lengthMm : ext.widthMm - int.widthMm) / 2;
  return { minX: r.minX + ix, minY: r.minY + iy, maxX: r.maxX - ix, maxY: r.maxY - iy };
}

/** Interior height of a container, floor to ceiling (typical, unverified). */
export const interiorHeightMm = (c: ContainerEntity): number => (c.spec === 'custom' ? Math.max(0, containerDims(c).heightMm - 198) : CONTAINER_SPECS[c.spec].interior.heightMm);

function isOrtho(w: WallEntity) {
  const a = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
  const m = Math.abs(a) % (Math.PI / 2);
  return m < ORTHO_TOL || Math.PI / 2 - m < ORTHO_TOL;
}

/** Obstacle rectangle of an orthogonal wall: full thickness, ends extended by the closing tolerance. */
export function wallObstacle(w: WallEntity, close = WALL_CLOSE_MM): Rect {
  const h = w.thicknessMm / 2;
  const horiz = Math.abs(w.x2 - w.x1) >= Math.abs(w.y2 - w.y1);
  const ex = horiz ? close : 0;
  const ey = horiz ? 0 : close;
  return {
    minX: Math.min(w.x1, w.x2) - (horiz ? ex : h),
    maxX: Math.max(w.x1, w.x2) + (horiz ? ex : h),
    minY: Math.min(w.y1, w.y2) - (horiz ? h : ey),
    maxY: Math.max(w.y1, w.y2) + (horiz ? h : ey),
  };
}

const inside = (r: Rect, x: number, y: number) => x > r.minX && x < r.maxX && y > r.minY && y < r.maxY;
const overlaps = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

/** Interior floor rectangles of a space (container interiors + strips through removed walls). */
export function spaceFloor(
  d: Design,
  sp: Pick<Space, 'containerIds'>,
  joinsOf?: ReadonlyMap<string, readonly JoinEntity[]>,
  inside?: (c: ContainerEntity) => Rect,
): Rect[] {
  return spaceFloorOwned(d, sp, joinsOf, inside).rects;
}

/** spaceFloor with the container each rectangle is the interior of (null for strips). */
function spaceFloorOwned(
  d: Design,
  sp: Pick<Space, 'containerIds'>,
  joinsOf?: ReadonlyMap<string, readonly JoinEntity[]>,
  inside: (c: ContainerEntity) => Rect = interiorRect,
): { rects: Rect[]; owners: (string | null)[] } {
  const members = new Set(sp.containerIds);
  const rects: Rect[] = [];
  const owners: (string | null)[] = [];
  const inner = new Map<string, Rect>();
  for (const id of sp.containerIds) {
    const c = d.entities[id];
    if (c?.kind !== 'container') continue;
    const r = inside(c);
    inner.set(id, r);
    rects.push(r);
    owners.push(id);
  }
  const joins: JoinEntity[] = [];
  if (joinsOf) {
    for (const id of sp.containerIds) for (const j of joinsOf.get(id) ?? []) if (j.a === id) joins.push(j);
  } else for (const id in d.entities) if (d.entities[id]!.kind === 'join') joins.push(d.entities[id] as JoinEntity);
  for (const j of joins) {
    if (!members.has(j.a) || !members.has(j.b)) continue;
    const a = d.entities[j.a] as ContainerEntity;
    const b = d.entities[j.b] as ContainerEntity;
    const f = joinCut(a, b, j);
    const ia = inner.get(j.a);
    const ib = inner.get(j.b);
    // only a removal down to the floor joins the floors (a pass-through above the floor does not)
    if (!f || !ia || !ib || (f.sillMm ?? 0) > TOUCH_TOL) continue;
    if (f.axis === 'x') {
      const lo = Math.max(ia.minY, ib.minY, f.from);
      const hi = Math.min(ia.maxY, ib.maxY, f.to);
      if (hi > lo) {
        rects.push({ minX: Math.min(ia.maxX, ib.maxX), maxX: Math.max(ia.minX, ib.minX), minY: lo, maxY: hi });
        owners.push(null);
      }
    } else {
      const lo = Math.max(ia.minX, ib.minX, f.from);
      const hi = Math.min(ia.maxX, ib.maxX, f.to);
      if (hi > lo) {
        rects.push({ minY: Math.min(ia.maxY, ib.maxY), maxY: Math.max(ia.minY, ib.minY), minX: lo, maxX: hi });
        owners.push(null);
      }
    }
  }
  const keep = rects.map((r) => r.maxX > r.minX && r.maxY > r.minY);
  return { rects: rects.filter((_, i) => keep[i]), owners: owners.filter((_, i) => keep[i]) };
}

/** Floor area per container from areas per floor rectangle. */
function byOwner(owners: readonly (string | null)[], areas: readonly number[]): Record<string, number> {
  const out: Record<string, number> = {};
  owners.forEach((o, i) => {
    if (o && areas[i]) out[o] = (out[o] ?? 0) + areas[i]!;
  });
  return out;
}

/**
 * Rooms of every space. `spaces` come from detectSpaces(d). Walls are taken from the design
 * (interior walls on the space's level that overlap its floor). `inside` is the face the floor is
 * measured to: the container's interior (default), or its finished faces (finish.ts `finishedRect`).
 */
export function detectRooms(d: Design, spaces: readonly Space[], inside: (c: ContainerEntity) => Rect = interiorRect): RoomsResult {
  const wallsByLevel = new Map<string, WallEntity[]>();
  const joinsOf = new Map<string, JoinEntity[]>();
  const diagonal: string[] = [];
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind === 'join') {
      for (const c of [e.a, e.b]) {
        let l = joinsOf.get(c);
        if (!l) joinsOf.set(c, (l = []));
        l.push(e);
      }
      continue;
    }
    if (e.kind !== 'wall') continue;
    if (!isOrtho(e)) {
      diagonal.push(id);
      continue;
    }
    let a = wallsByLevel.get(e.levelId);
    if (!a) wallsByLevel.set(e.levelId, (a = []));
    a.push(e);
  }
  const obstaclesByLevel = new Map<string, { w: WallEntity; r: Rect }[]>();
  for (const [lv, ws] of wallsByLevel)
    obstaclesByLevel.set(
      lv,
      ws.map((w) => ({ w, r: wallObstacle(w) })),
    );
  const rooms: Room[] = [];
  for (const sp of spaces) {
    const { rects: floor, owners } = spaceFloorOwned(d, sp, joinsOf, inside);
    const bb = unionRect(floor);
    if (!bb) continue;
    const walls = (obstaclesByLevel.get(sp.levelId) ?? []).filter(
      (x) => overlaps(x.r, bb) && floor.some((f) => overlaps(f, x.r)),
    );
    if (!walls.length) {
      const area = unionArea(floor);
      const rect = Math.abs(area - (bb.maxX - bb.minX) * (bb.maxY - bb.minY)) < 1;
      // container interiors do not overlap: each one is wholly in the room
      const per = byOwner(owners, floor.map((r) => (r.maxX - r.minX) * (r.maxY - r.minY)));
      rooms.push(makeRoom(d, sp, sp.key, area, bb, rect, [], { x: sp.labelAt.x, y: sp.labelAt.y }, per, floor));
      continue;
    }
    const sig = signature(floor, walls);
    let comps = splitCache.get(sig);
    if (comps) {
      splitCache.delete(sig); // refresh recency
      splitCache.set(sig, comps);
    } else {
      comps = splitFloor(floor, bb, walls);
      splitCache.set(sig, comps);
      if (splitCache.size > SPLIT_CACHE_MAX) splitCache.delete(splitCache.keys().next().value!);
    }
    const used = new Set<string>();
    for (const c of comps) {
      const wallIds = c.walls.map((k) => walls[k]!.w.id).sort();
      let key = comps.length === 1 ? sp.key : `${sp.key}#${wallIds.join(',')}`;
      for (let n = 2; used.has(key); n++) key = `${sp.key}#${wallIds.join(',')}~${n}`;
      used.add(key);
      const bw = c.bounds.maxX - c.bounds.minX;
      const bh = c.bounds.maxY - c.bounds.minY;
      rooms.push(makeRoom(d, sp, key, c.area, c.bounds, Math.abs(c.area - bw * bh) < 1, wallIds, c.labelAt, byOwner(owners, c.byRect), c.rects));
    }
  }
  return { rooms, diagonalWallIds: diagonal };
}

interface Component {
  area: number;
  bounds: Rect;
  /** indexes into the space's wall list */
  walls: number[];
  labelAt: Pt;
  /** area per floor rectangle (index into the floor list), by the rectangle holding each cell */
  byRect: number[];
  rects: Rect[];
}

/**
 * Memo of floor splits by geometry (floor rectangles + wall obstacles, in order). Rooms are
 * recomputed after every committed change; unchanged spaces hit this cache, so an edit costs
 * a grid split only for the spaces it touches. Bounded LRU; results are immutable.
 */
const splitCache = new Map<string, readonly Component[]>();
const SPLIT_CACHE_MAX = 8192;
const signature = (floor: readonly Rect[], walls: readonly { r: Rect }[]) => {
  let s = '';
  for (const r of floor) s += `${r.minX},${r.minY},${r.maxX},${r.maxY};`;
  s += '|';
  for (const { r } of walls) s += `${r.minX},${r.minY},${r.maxX},${r.maxY};`;
  return s;
};

function splitFloor(floor: readonly Rect[], bb: Rect, walls: readonly { r: Rect }[]): Component[] {
  const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const xs = [
    ...new Set([
      ...floor.flatMap((r) => [r.minX, r.maxX]),
      ...walls.flatMap(({ r }) => [clip(r.minX, bb.minX, bb.maxX), clip(r.maxX, bb.minX, bb.maxX)]),
    ]),
  ].sort((a, b) => a - b);
  const ys = [
    ...new Set([
      ...floor.flatMap((r) => [r.minY, r.maxY]),
      ...walls.flatMap(({ r }) => [clip(r.minY, bb.minY, bb.maxY), clip(r.maxY, bb.minY, bb.maxY)]),
    ]),
  ].sort((a, b) => a - b);
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  // cell state: -1 outside the floor, -2 wall, else free (component id after labelling)
  const cell = new Int32Array(nx * ny).fill(-1);
  const wallAt: (number[] | undefined)[] = new Array(nx * ny);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2;
      const cy = (ys[j]! + ys[j + 1]!) / 2;
      if (!floor.some((r) => inside(r, cx, cy))) continue;
      const hit: number[] = [];
      walls.forEach(({ r }, k) => {
        if (inside(r, cx, cy)) hit.push(k);
      });
      if (hit.length) {
        cell[i * ny + j] = -2;
        wallAt[i * ny + j] = hit;
      } else cell[i * ny + j] = 0;
    }
  let comp = 0;
  const comps: { area: number; bounds: Rect; walls: Set<number>; best: { a: number; p: Pt }; byRect: number[]; cells: [number, number][] }[] = [];
  const stack: number[] = [];
  const label = new Int32Array(nx * ny).fill(-1);
  for (let s = 0; s < nx * ny; s++) {
    if (cell[s] !== 0 || label[s]! >= 0) continue;
    const info = {
      area: 0,
      bounds: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
      walls: new Set<number>(),
      best: { a: -1, p: { x: 0, y: 0 } },
      byRect: new Array<number>(floor.length).fill(0),
      cells: [] as [number, number][],
    };
    label[s] = comp;
    stack.push(s);
    while (stack.length) {
      const c = stack.pop()!;
      const i = Math.floor(c / ny);
      const j = c % ny;
      const w = xs[i + 1]! - xs[i]!;
      const h = ys[j + 1]! - ys[j]!;
      info.area += w * h;
      info.cells.push([i, j]);
      const cx = (xs[i]! + xs[i + 1]!) / 2;
      const cy = (ys[j]! + ys[j + 1]!) / 2;
      const fr = floor.findIndex((r) => inside(r, cx, cy));
      if (fr >= 0) info.byRect[fr]! += w * h;
      info.bounds.minX = Math.min(info.bounds.minX, xs[i]!);
      info.bounds.maxX = Math.max(info.bounds.maxX, xs[i + 1]!);
      info.bounds.minY = Math.min(info.bounds.minY, ys[j]!);
      info.bounds.maxY = Math.max(info.bounds.maxY, ys[j + 1]!);
      if (w * h > info.best.a)
        info.best = { a: w * h, p: { x: (xs[i]! + xs[i + 1]!) / 2, y: (ys[j]! + ys[j + 1]!) / 2 } };
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const n = a * ny + b;
        if (cell[n] === -2) for (const k of wallAt[n]!) info.walls.add(k);
        if (cell[n] !== 0 || label[n]! >= 0) continue;
        label[n] = comp;
        stack.push(n);
      }
    }
    comps.push(info);
    comp++;
  }
  return comps.map((c) => ({
    area: c.area,
    bounds: c.bounds,
    walls: [...c.walls].sort((a, b) => a - b),
    labelAt: c.best.p,
    byRect: c.byRect,
    rects: mergeCells(c.cells, xs, ys),
  }));
}

/** Grid cells as few rectangles: runs along y, then equal runs of neighbouring columns joined. */
function mergeCells(cells: readonly [number, number][], xs: readonly number[], ys: readonly number[]): Rect[] {
  const cols = new Map<number, number[]>();
  for (const [i, j] of cells) (cols.get(i) ?? cols.set(i, []).get(i)!).push(j);
  const out: Rect[] = [];
  let open = new Map<string, Rect>();
  for (const i of [...cols.keys()].sort((a, b) => a - b)) {
    const js = cols.get(i)!.sort((a, b) => a - b);
    const next = new Map<string, Rect>();
    for (let k = 0; k < js.length; ) {
      let e = k;
      while (e + 1 < js.length && js[e + 1] === js[e]! + 1) e++;
      const key = `${js[k]}:${js[e]}`;
      const last = open.get(key);
      if (last && last.maxX === xs[i]) {
        last.maxX = xs[i + 1]!;
        next.set(key, last);
      } else {
        const r = { minX: xs[i]!, maxX: xs[i + 1]!, minY: ys[js[k]!]!, maxY: ys[js[e]! + 1]! };
        out.push(r);
        next.set(key, r);
      }
      k = e + 1;
    }
    open = next;
  }
  return out;
}

/** The room whose floor a point is on; a point in a wall or lining falls to the nearest room within `reach`. */
export function roomAt(rooms: readonly Room[], levelId: string, p: Pt, reach = 400): Room | null {
  let best: Room | null = null;
  let near = reach;
  for (const r of rooms) {
    if (r.levelId !== levelId || p.x < r.bounds.minX - near || p.x > r.bounds.maxX + near || p.y < r.bounds.minY - near || p.y > r.bounds.maxY + near) continue;
    for (const q of r.rects) {
      const gap = Math.hypot(Math.max(q.minX - p.x, 0, p.x - q.maxX), Math.max(q.minY - p.y, 0, p.y - q.maxY));
      if (gap === 0) return r;
      if (gap < near) [near, best] = [gap, r];
    }
  }
  return best;
}

/**
 * Narrowest clear width a person passes in a room made of rectangles: at every place the shorter of
 * the free lengths along x and along y; recesses narrower than `recess` are not passages and are left out.
 */
export function narrowestMm(rects: readonly Rect[], recess = 450): number {
  const xs = [...new Set(rects.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.minY, r.maxY]))].sort((a, b) => a - b);
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const free = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => rects.some((r) => inside(r, (xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2))));
  let best = Infinity;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      if (!free[i]![j]) continue;
      let [a, b, c, e] = [i, i + 1, j, j + 1];
      while (a > 0 && free[a - 1]![j]) a--;
      while (b < nx && free[b]![j]) b++;
      while (c > 0 && free[i]![c - 1]) c--;
      while (e < ny && free[i]![e]) e++;
      const w = Math.min(xs[b]! - xs[a]!, ys[e]! - ys[c]!);
      if (w >= recess) best = Math.min(best, w);
    }
  return Number.isFinite(best) ? best : 0;
}

/**
 * The part of a room it is used as: of all free rectangles in it with at least `least` mm² of floor, the one whose shorter
 * side is longest (the largest of these). A recess or the end of an L does not make a wide room narrow. A room smaller
 * than that is judged by the largest rectangle in it.
 */
export function mainPart(rects: readonly Rect[], least = MAIN_MM2): { widthMm: number; lengthMm: number; areaMm2: number; rect: Rect } | null {
  const xs = [...new Set(rects.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.minY, r.maxY]))].sort((a, b) => a - b);
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const free = Array.from({ length: Math.max(0, nx) }, (_, i) => Array.from({ length: Math.max(0, ny) }, (_, j) => rects.some((r) => inside(r, (xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2))));
  let best: { widthMm: number; lengthMm: number; areaMm2: number; rect: Rect } | null = null;
  const better = (a: NonNullable<typeof best>) => {
    if (!best) return true;
    const [ok, was] = [a.areaMm2 >= least, best.areaMm2 >= least];
    if (ok !== was) return ok;
    return ok && Math.abs(a.widthMm - best.widthMm) > 0.5 ? a.widthMm > best.widthMm : a.areaMm2 > best.areaMm2;
  };
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      // from this corner to the right, as deep as every column so far allows
      let deep = ny;
      for (let a = i; a < nx && free[a]![j]; a++) {
        let e = j;
        while (e < deep && free[a]![e]) e++;
        deep = e;
        // a wide piece may be better short: every depth counts only at its largest, for a rectangle's sides only grow with it
        const [w, h] = [xs[a + 1]! - xs[i]!, ys[deep]! - ys[j]!];
        const found = { widthMm: Math.min(w, h), lengthMm: Math.max(w, h), areaMm2: w * h, rect: { minX: xs[i]!, maxX: xs[a + 1]!, minY: ys[j]!, maxY: ys[deep]! } };
        if (better(found)) best = found;
      }
    }
  return best;
}
/** 70 sq ft: what a room to live in has at least in most codes */
const MAIN_MM2 = 6.5032e6;

function makeRoom(
  d: Design,
  sp: Space,
  key: string,
  area: number,
  b: Rect,
  rectangular: boolean,
  wallIds: string[],
  labelAt: Pt,
  floorByContainer: Record<string, number>,
  rects: readonly Rect[],
): Room {
  return {
    key,
    spaceKey: sp.key,
    levelId: sp.levelId,
    containerIds: sp.containerIds,
    areaMm2: area,
    floorByContainer,
    bounds: b,
    rectangular,
    widthMm: b.maxX - b.minX,
    depthMm: b.maxY - b.minY,
    wallIds,
    labelAt,
    rects,
    tag: d.spaces[key] ?? (key !== sp.key ? { use: 'unassigned' } : sp.tag),
  };
}

/** Where an opening may be along its wall: the whole of an interior wall; between the corner posts of a container's side. */
export function hostSpan(h: ContainerEntity | WallEntity, side: Side): [number, number] {
  const len = hostSideLengthMm(h, side);
  if (h.kind === 'wall') return [0, len];
  const r = containerRect(h);
  const i = interiorRect(h);
  const q = h.rot === 90 || h.rot === 270;
  // the interior is centred in the container on both axes
  const post = (side === 'N' || side === 'S') !== q ? i.minX - r.minX : i.minY - r.minY;
  return [post, len - post];
}
