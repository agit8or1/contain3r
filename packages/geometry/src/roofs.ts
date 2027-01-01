/**
 * Exposed container roofs (construction estimating directive 2026-12-18 §10, milestone 8): the part
 * of each container's roof that is open to the sky (not under a container on the level above),
 * with every edge of it classified by what lies beyond: outdoors, an open courtyard, the wall of a
 * taller container or of a container above (flashing against a wall), or the roof of a neighbouring
 * container at the same height (a seam inside one roof).
 *
 * Method (as envelope.ts): the footprints of the level and of the level above cut the plane into a
 * grid of cells (coordinates within TOUCH_TOL merged). A cell is roof of container k when k covers
 * it on this level and nothing covers it on the level above. Open cells on this level are flooded
 * from outside; open cells not reached are courtyards. Pure and exact for the axis-aligned
 * footprints containers have.
 *
 * Overhangs are a design value, so the geometry gives what an overhang needs instead: the length
 * of the open edges (outdoors or courtyard) and the corners where two open edges meet. An outward
 * (convex) corner adds an overhang square and lengthens both edges' trim by the overhang; an inward
 * (concave) corner overlaps two strips (one square less) and shortens both.
 */
import { containerDims, levelElevationsMm, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containersOnLevel, TOUCH_TOL } from './analysis.js';
import { envelope, type Courtyard } from './envelope.js';
import { containerRect, type Rect } from './footprint.js';

/** the side of a roof an edge is on (its outward normal): minX = west, maxY = north in plan */
export type RoofSide = 'minX' | 'maxX' | 'minY' | 'maxY';
export const ROOF_SIDES: readonly RoofSide[] = ['minX', 'maxX', 'minY', 'maxY'];
export const OPPOSITE: Readonly<Record<RoofSide, RoofSide>> = { minX: 'maxX', maxX: 'minX', minY: 'maxY', maxY: 'minY' };

/** what lies beyond a roof edge */
export type RoofEdgeAgainst = 'outside' | 'courtyard' | 'wall' | 'roof';

export interface RoofEdge {
  side: RoofSide;
  /** the edge line: x for minX/maxX sides, y for minY/maxY */
  at: number;
  from: number;
  to: number;
  lengthMm: number;
  against: RoofEdgeAgainst;
  /** the neighbouring container (a roof seam, or the wall of a taller or upper container) */
  neighbourId?: string;
  courtyardId?: string;
}

export interface RoofPart {
  containerId: string;
  levelId: string;
  levelIndex: number;
  /** roof plan area open to the sky (external footprint), mm² */
  planMm2: number;
  /** bounds of the exposed part */
  bounds: Rect;
  /** the exposed part is one rectangle */
  rectangular: boolean;
  /** the whole roof of the container is exposed */
  whole: boolean;
  /** top of the roof above the lowest floor, mm */
  topMm: number;
  edges: RoofEdge[];
  /** corners where two open edges (outdoors or courtyard) meet: outward and inward */
  convexCorners: number;
  concaveCorners: number;
  /** per side: ends of open edges at outward corners (lengthened by an overhang) and inward corners (shortened) */
  convexEnds: Record<RoofSide, number>;
  concaveEnds: Record<RoofSide, number>;
}

export interface RoofCourtyard extends Courtyard {
  levelId: string;
  /** the containers around it are all this tall above the lowest floor (the lowest of them), mm */
  topMm: number;
  /** under a container of the level above (already roofed), mm² */
  coveredAboveMm2: number;
}

export interface RoofSurvey {
  parts: RoofPart[];
  courtyards: RoofCourtyard[];
  /** sum of the parts, mm² */
  planMm2: number;
}

function merged(values: number[], tol: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1]! > tol) out.push(v);
  return out;
}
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
const zero = (): Record<RoofSide, number> => ({ minX: 0, maxX: 0, minY: 0, maxY: 0 });

const cache = new WeakMap<Design, RoofSurvey>();

/** The exposed roofs of every level, measured once per design state. */
export function roofSurvey(d: Design, tol = TOUCH_TOL): RoofSurvey {
  const hit = cache.get(d);
  if (hit) return hit;
  const elev = levelElevationsMm(d);
  const parts: RoofPart[] = [];
  const courtyards: RoofCourtyard[] = [];
  d.levels.forEach((level, li) => {
    const cs: ContainerEntity[] = containersOnLevel(d, level.id);
    if (!cs.length) return;
    const up = li + 1 < d.levels.length ? containersOnLevel(d, d.levels[li + 1]!.id) : [];
    const rects = cs.map(containerRect);
    const upRects = up.map(containerRect);
    const top = cs.map((c) => elev[li]! + containerDims(c).heightMm);
    const xs = merged([...rects, ...upRects].flatMap((r) => [r.minX, r.maxX]), tol);
    const ys = merged([...rects, ...upRects].flatMap((r) => [r.minY, r.maxY]), tol);
    const nx = xs.length + 1;
    const ny = ys.length + 1;
    const owner = new Int32Array(nx * ny).fill(-1);
    const above = new Int32Array(nx * ny).fill(-1);
    const paint = (arr: Int32Array, rs: Rect[]) =>
      rs.forEach((r, k) => {
        const i0 = at(xs, r.minX, tol) + 1;
        const i1 = at(xs, r.maxX, tol);
        const j0 = at(ys, r.minY, tol) + 1;
        const j1 = at(ys, r.maxY, tol);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (arr[i * ny + j] === -1) arr[i * ny + j] = k;
      });
    paint(owner, rects);
    paint(above, upRects);
    const cw = (i: number) => xs[i]! - xs[i - 1]!;
    const ch = (j: number) => ys[j]! - ys[j - 1]!;
    // open cells: outdoors (-1) or courtyard index (≥ 0)
    const region = new Int32Array(nx * ny).fill(-2);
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
    let yards = 0;
    const yardCell: number[] = [];
    for (let c = 0; c < nx * ny; c++)
      if (owner[c] === -1 && region[c] === -2) {
        yardCell.push(c);
        fill(c, yards++);
      }
    // match each courtyard region to the envelope's courtyard (same area, a cell centre inside its bounds)
    const env = envelope(d, level.id, tol);
    const yardId: string[] = [];
    const yardAbove = new Array<number>(yards).fill(0);
    for (let k = 0; k < yards; k++) {
      const c = yardCell[k]!;
      const i = Math.floor(c / ny);
      const j = c % ny;
      const px = (xs[i - 1]! + xs[i]!) / 2;
      const py = (ys[j - 1]! + ys[j]!) / 2;
      const e = env.courtyards.find((y) => px > y.bounds.minX && px < y.bounds.maxX && py > y.bounds.minY && py < y.bounds.maxY);
      yardId.push(e?.id ?? `${level.id}:courtyard:?${k}`);
    }
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) if (region[i * ny + j]! >= 0 && above[i * ny + j] !== -1) yardAbove[region[i * ny + j]!]! += cw(i) * ch(j);
    for (const y of env.courtyards) {
      const k = yardId.indexOf(y.id);
      const tops = y.containerIds.map((id) => top[cs.findIndex((c) => c.id === id)]!).filter((t) => t !== undefined);
      courtyards.push({ ...y, levelId: level.id, topMm: tops.length ? Math.min(...tops) : elev[li]!, coveredAboveMm2: k >= 0 ? yardAbove[k]! : 0 });
    }

    const roofOf = (c: number) => (owner[c] !== -1 && above[c] === -1 ? owner[c]! : -1);
    /** containers with nothing over any part of them: their roof is the container’s own, whatever a neighbour a hair away does to the grid */
    const bare = cs.map(() => true);
    for (let c = 0; c < nx * ny; c++) if (owner[c] !== -1 && above[c] !== -1) bare[owner[c]!] = false;
    const acc = cs.map(() => ({ area: 0, minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, raw: [] as RoofEdge[], cvx: 0, ccv: 0, cvxEnds: zero(), ccvEnds: zero() }));
    for (let i = 1; i < nx - 1; i++)
      for (let j = 1; j < ny - 1; j++) {
        const k = roofOf(i * ny + j);
        if (k < 0) continue;
        const a = acc[k]!;
        a.area += cw(i) * ch(j);
        a.minX = Math.min(a.minX, xs[i - 1]!);
        a.maxX = Math.max(a.maxX, xs[i]!);
        a.minY = Math.min(a.minY, ys[j - 1]!);
        a.maxY = Math.max(a.maxY, ys[j]!);
      }
    /** what is beyond roof cell `c` (of container k) in cell `n` */
    const beyond = (k: number, n: number): Pick<RoofEdge, 'against' | 'neighbourId' | 'courtyardId'> | null => {
      const o = owner[n]!;
      if (o === k && above[n] === -1) return null; // same roof
      if (above[n] !== -1) return { against: 'wall', neighbourId: up[above[n]!]!.id };
      if (o === -1) return region[n]! >= 0 ? { against: 'courtyard', courtyardId: yardId[region[n]!]! } : { against: 'outside' };
      // another container on this level, roof open: same height = a seam, taller = its wall, lower = an open edge
      if (Math.abs(top[o]! - top[k]!) <= tol) return { against: 'roof', neighbourId: cs[o]!.id };
      return top[o]! > top[k]! ? { against: 'wall', neighbourId: cs[o]!.id } : { against: 'outside' };
    };
    const open = (b: ReturnType<typeof beyond>) => !!b && (b.against === 'outside' || b.against === 'courtyard');
    for (let i = 1; i < nx - 1; i++)
      for (let j = 1; j < ny - 1; j++) {
        const c = i * ny + j;
        const k = roofOf(c);
        if (k < 0) continue;
        const sides: [RoofSide, number, number, number, number][] = [
          ['minX', (i - 1) * ny + j, xs[i - 1]!, ys[j - 1]!, ys[j]!],
          ['maxX', (i + 1) * ny + j, xs[i]!, ys[j - 1]!, ys[j]!],
          ['minY', i * ny + j - 1, ys[j - 1]!, xs[i - 1]!, xs[i]!],
          ['maxY', i * ny + j + 1, ys[j]!, xs[i - 1]!, xs[i]!],
        ];
        for (const [side, n, line, from, to] of sides) {
          const b = beyond(k, n);
          if (b) acc[k]!.raw.push({ side, at: line, from, to, lengthMm: to - from, ...b });
        }
      }
    // corners: every grid vertex with its four quadrant cells
    for (let i = 0; i < nx - 1; i++)
      for (let j = 0; j < ny - 1; j++) {
        // vertex (xs[i], ys[j]); quadrants: sw (i, j), se (i + 1, j), nw (i, j + 1), ne (i + 1, j + 1)
        const q = { sw: i * ny + j, se: (i + 1) * ny + j, nw: i * ny + j + 1, ne: (i + 1) * ny + j + 1 };
        const r = { sw: roofOf(q.sw), se: roofOf(q.se), nw: roofOf(q.nw), ne: roofOf(q.ne) };
        const isRoof = (x: number) => x >= 0;
        const n = (['sw', 'se', 'nw', 'ne'] as const).filter((k) => isRoof(r[k])).length;
        if (n === 1) {
          const k = (['sw', 'se', 'nw', 'ne'] as const).find((x) => isRoof(r[x]))!;
          const kk = r[k];
          // the roof quadrant's two edges at this vertex, and the cells beyond them
          const [hz, vt] = k === 'sw' ? [q.nw, q.se] : k === 'se' ? [q.ne, q.sw] : k === 'nw' ? [q.sw, q.ne] : [q.se, q.nw];
          const [hSide, vSide]: [RoofSide, RoofSide] = [k === 'sw' || k === 'se' ? 'maxY' : 'minY', k === 'sw' || k === 'nw' ? 'maxX' : 'minX'];
          if (open(beyond(kk, hz)) && open(beyond(kk, vt))) {
            const a = acc[kk]!;
            a.cvx++;
            a.cvxEnds[hSide]++;
            a.cvxEnds[vSide]++;
          }
        } else if (n === 3) {
          const k = (['sw', 'se', 'nw', 'ne'] as const).find((x) => !isRoof(r[x]))!;
          const cell = q[k];
          // the two roof cells beside the open quadrant
          const [hN, vN] = k === 'sw' ? [q.nw, q.se] : k === 'se' ? [q.ne, q.sw] : k === 'nw' ? [q.sw, q.ne] : [q.se, q.nw];
          const kh = roofOf(hN);
          const kv = roofOf(vN);
          const bh = beyond(kh, cell);
          const bv = beyond(kv, cell);
          if (open(bh) && open(bv)) {
            // the cell above/below the open quadrant (hN) faces it across a horizontal edge; the one beside (vN) across a vertical edge
            const hSide: RoofSide = k === 'sw' || k === 'se' ? 'minY' : 'maxY';
            const vSide: RoofSide = k === 'sw' || k === 'nw' ? 'minX' : 'maxX';
            acc[kh]!.ccv++;
            acc[kh]!.ccvEnds[hSide]++;
            acc[kv]!.ccvEnds[vSide]++;
          }
        }
      }
    cs.forEach((c, k) => {
      const a = acc[k]!;
      if (a.area <= 0) return;
      a.raw.sort((p, q) => p.side.localeCompare(q.side) || p.at - q.at || p.against.localeCompare(q.against) || (p.neighbourId ?? '').localeCompare(q.neighbourId ?? '') || (p.courtyardId ?? '').localeCompare(q.courtyardId ?? '') || p.from - q.from);
      const edges: RoofEdge[] = [];
      for (const e of a.raw) {
        const last = edges[edges.length - 1];
        if (last && last.side === e.side && last.at === e.at && last.against === e.against && last.neighbourId === e.neighbourId && last.courtyardId === e.courtyardId && Math.abs(last.to - e.from) <= tol) {
          last.to = e.to;
          last.lengthMm = last.to - last.from;
        } else edges.push({ ...e });
      }
      const bounds = { minX: a.minX, minY: a.minY, maxX: a.maxX, maxY: a.maxY };
      const rect = rects[k]!;
      parts.push({
        containerId: c.id,
        levelId: level.id,
        levelIndex: li,
        planMm2: bare[k] ? (rect.maxX - rect.minX) * (rect.maxY - rect.minY) : a.area,
        bounds,
        rectangular: Math.abs((bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY) - a.area) < 1,
        whole: bare[k]! || Math.abs((rect.maxX - rect.minX) * (rect.maxY - rect.minY) - a.area) < 1,
        topMm: top[k]!,
        edges,
        convexCorners: a.cvx,
        concaveCorners: a.ccv,
        convexEnds: a.cvxEnds,
        concaveEnds: a.ccvEnds,
      });
    });
  });
  const out: RoofSurvey = { parts, courtyards, planMm2: parts.reduce((s, p) => s + p.planMm2, 0) };
  cache.set(d, out);
  return out;
}

/** the long axis of a container's footprint in plan: 'x' when it is longer along x */
export function longAxis(r: Rect): 'x' | 'y' {
  return r.maxX - r.minX >= r.maxY - r.minY ? 'x' : 'y';
}
