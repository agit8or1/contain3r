/**
 * Building envelope per level (construction estimating directive 2026-12-18 §2, §10, §19): the
 * outer perimeter, open courtyards (ground enclosed on all sides by containers), the courtyard
 * perimeter, shared container joints and the exposed wall area. Pure, exact for the axis-aligned
 * footprints containers have (quarter-turn rotations).
 *
 * Method: the footprints' edges cut the plane into a grid of cells (coordinates within
 * TOUCH_TOL are merged, so containers placed touching count as touching). A cell is covered when
 * a footprint contains it. Open cells reached from outside the grid are outdoors; open cells not
 * reached are courtyards (each connected group one courtyard). Every edge between a covered and
 * an open cell is an exterior wall: facing outdoors (outer perimeter) or a courtyard. Edges
 * between two footprints are shared joints.
 *
 * A courtyard here is geometry only: whether it is covered (roofed) is a design choice made
 * elsewhere; quantities that exclude courtyards say so.
 */
import { containerDims, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containersOnLevel, sharedFace, TOUCH_TOL, unionArea } from './analysis.js';
import { containerRect, expand, type Rect } from './footprint.js';

export interface Courtyard {
  /** stable within one design state: the level and the courtyard's lowest grid cell */
  id: string;
  areaMm2: number;
  perimeterMm: number;
  bounds: Rect;
  /** its exact outline as rectangles that do not overlap */
  rects: Rect[];
  /** containers whose walls face the courtyard */
  containerIds: string[];
  /** the courtyard is one rectangle */
  rectangular: boolean;
}

export interface WallRun {
  containerId: string;
  faces: 'outside' | 'courtyard';
  /** the wall line: axis 'x' = vertical line at x = at, from…to along y */
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  lengthMm: number;
  heightMm: number;
  courtyardId?: string;
}

export interface Envelope {
  levelId: string;
  /** union of the container footprints */
  grossMm2: number;
  bounds: Rect | null;
  outerPerimeterMm: number;
  courtyards: Courtyard[];
  courtyardPerimeterMm: number;
  /** length of faces shared by two containers (each pair once) */
  sharedMm: number;
  /** exterior walls: outer perimeter and courtyard walls, each × its container's height (openings not deducted) */
  exposedWallMm2: number;
  /** the exterior wall runs, merged along each container's face */
  walls: WallRun[];
}

/** Sorted coordinates with values within `tol` merged (the first of a cluster is kept). */
function merged(values: number[], tol: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1]! > tol) out.push(v);
  return out;
}

/** Index of the merged coordinate for `v` (binary search, within tol). */
function at(grid: number[], v: number, tol: number): number {
  let lo = 0;
  let hi = grid.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (grid[m]! < v - tol) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export function envelope(d: Design, levelId: string, tol = TOUCH_TOL): Envelope {
  const cs: ContainerEntity[] = containersOnLevel(d, levelId);
  const empty: Envelope = { levelId, grossMm2: 0, bounds: null, outerPerimeterMm: 0, courtyards: [], courtyardPerimeterMm: 0, sharedMm: 0, exposedWallMm2: 0, walls: [] };
  if (!cs.length) return empty;
  const rects = cs.map(containerRect);
  const heights = cs.map((c) => containerDims(c).heightMm);
  const xs = merged(rects.flatMap((r) => [r.minX, r.maxX]), tol);
  const ys = merged(rects.flatMap((r) => [r.minY, r.maxY]), tol);
  // cells: (nx + 1) × (ny + 1) with a ring of outside cells around the footprints
  const nx = xs.length + 1;
  const ny = ys.length + 1;
  const owner = new Int32Array(nx * ny).fill(-1);
  rects.forEach((r, k) => {
    const i0 = at(xs, r.minX, tol) + 1;
    const i1 = at(xs, r.maxX, tol);
    const j0 = at(ys, r.minY, tol) + 1;
    const j1 = at(ys, r.maxY, tol);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (owner[i * ny + j] === -1) owner[i * ny + j] = k;
  });
  // cell i spans xs[i-1]..xs[i]; the ring cells (i = 0, i = nx-1) are unbounded and only ever open
  const cw = (i: number) => xs[i]! - xs[i - 1]!;
  const ch = (j: number) => ys[j]! - ys[j - 1]!;
  // flood outdoors from the ring; label courtyards
  const region = new Int32Array(nx * ny).fill(-2); // -2 unvisited open, -1 outdoors, ≥ 0 courtyard index
  const fill = (start: number, label: number) => {
    const stack = [start];
    region[start] = label;
    while (stack.length) {
      const c = stack.pop()!;
      const i = Math.floor(c / ny);
      const j = c % ny;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
        const n = a * ny + b;
        if (owner[n] !== -1 || region[n] !== -2) continue;
        region[n] = label;
        stack.push(n);
      }
    }
  };
  fill(0, -1);
  let courtyardCount = 0;
  for (let c = 0; c < nx * ny; c++) if (owner[c] === -1 && region[c] === -2) fill(c, courtyardCount++);

  const yards = Array.from({ length: courtyardCount }, (_, k) => ({ k, area: 0, perim: 0, minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, first: -1, rects: [] as Rect[], ids: new Set<string>() }));
  for (let i = 1; i < nx - 1; i++)
    for (let j = 1; j < ny - 1; j++) {
      const r = region[i * ny + j]!;
      if (owner[i * ny + j] !== -1 || r < 0) continue;
      const y = yards[r]!;
      y.area += cw(i) * ch(j);
      y.rects.push({ minX: xs[i - 1]!, minY: ys[j - 1]!, maxX: xs[i]!, maxY: ys[j]! });
      y.minX = Math.min(y.minX, xs[i - 1]!);
      y.maxX = Math.max(y.maxX, xs[i]!);
      y.minY = Math.min(y.minY, ys[j - 1]!);
      y.maxY = Math.max(y.maxY, ys[j]!);
      if (y.first < 0) y.first = i * ny + j;
    }

  // edges between covered and open cells; runs kept per container face, merged later
  const raw: WallRun[] = [];
  let outer = 0;
  let exposed = 0;
  const edge = (cov: number, open: number, axis: 'x' | 'y', line: number, from: number, to: number) => {
    const k = owner[cov]!;
    const r = region[open]!;
    const len = to - from;
    if (r === -1) outer += len;
    else {
      yards[r]!.perim += len;
      yards[r]!.ids.add(cs[k]!.id);
    }
    exposed += len * heights[k]!;
    raw.push({ containerId: cs[k]!.id, faces: r === -1 ? 'outside' : 'courtyard', axis, at: line, from, to, lengthMm: len, heightMm: heights[k]!, ...(r >= 0 ? { courtyardId: '' + r } : {}) });
  };
  for (let i = 0; i < nx - 1; i++)
    for (let j = 1; j < ny - 1; j++) {
      // vertical line x = xs[i] between cell i and i + 1
      const a = i * ny + j;
      const b = (i + 1) * ny + j;
      const ca = owner[a] !== -1;
      const cb = owner[b] !== -1;
      if (ca !== cb) edge(ca ? a : b, ca ? b : a, 'x', xs[i]!, ys[j - 1]!, ys[j]!);
    }
  for (let j = 0; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const a = i * ny + j;
      const b = i * ny + j + 1;
      const ca = owner[a] !== -1;
      const cb = owner[b] !== -1;
      if (ca !== cb) edge(ca ? a : b, ca ? b : a, 'y', ys[j]!, xs[i - 1]!, xs[i]!);
    }

  // merge collinear touching runs of the same container, face and courtyard
  raw.sort((p, q) => p.containerId.localeCompare(q.containerId) || p.axis.localeCompare(q.axis) || p.at - q.at || p.faces.localeCompare(q.faces) || p.from - q.from);
  const walls: WallRun[] = [];
  for (const w of raw) {
    const last = walls[walls.length - 1];
    if (last && last.containerId === w.containerId && last.axis === w.axis && last.at === w.at && last.faces === w.faces && last.courtyardId === w.courtyardId && Math.abs(last.to - w.from) <= tol) {
      last.to = w.to;
      last.lengthMm = last.to - last.from;
    } else walls.push({ ...w });
  }

  // the cells find what is a courtyard; its area is that between the walls as they stand, which the merged lines miss by a millimetre or two
  const covered = unionArea(rects);
  const exact = (cells: readonly Rect[]) => unionArea([...cells.map((c) => expand(c, tol)), ...rects]) - covered;
  const courtyards: Courtyard[] = yards.map((y) => {
    const bounds = { minX: y.minX, minY: y.minY, maxX: y.maxX, maxY: y.maxY };
    return {
      id: `${levelId}:courtyard:${y.first}`,
      areaMm2: exact(y.rects),
      perimeterMm: y.perim,
      bounds,
      rects: y.rects,
      containerIds: [...y.ids].sort(),
      rectangular: Math.abs((bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY) - y.area) < 1,
    };
  });
  for (const w of walls) if (w.courtyardId !== undefined) w.courtyardId = courtyards[Number(w.courtyardId)]!.id;

  let shared = 0;
  for (let a = 0; a < rects.length; a++) for (let b = a + 1; b < rects.length; b++) shared += sharedFace(rects[a]!, rects[b]!, tol)?.length ?? 0;
  return {
    levelId,
    grossMm2: covered,
    bounds: { minX: xs[0]!, minY: ys[0]!, maxX: xs[xs.length - 1]!, maxY: ys[ys.length - 1]! },
    outerPerimeterMm: outer,
    courtyards,
    courtyardPerimeterMm: courtyards.reduce((t, c) => t + c.perimeterMm, 0),
    sharedMm: shared,
    exposedWallMm2: exposed,
    walls,
  };
}
