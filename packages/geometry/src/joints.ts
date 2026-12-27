/**
 * Exterior joints between containers (construction estimating directive 2026-12-18 §6,
 * milestone 7): what must be sealed where containers meet the weather. Every physical joint is
 * measured ONCE (per pair, per seam, per corner), never once per container: "Prevent duplicate
 * joint quantities between containers".
 *
 * - container-vertical: where two side-by-side containers meet at an exterior face, the seam at
 *   each end of their shared face that is open to the outside or a courtyard; its length is the
 *   lower of the two heights.
 * - container-roof-seam: the shared face of two side-by-side containers along their roofs, less
 *   the parts under a container on the level above.
 * - container-stack: an upper container's exterior wall flush with the wall of a container below:
 *   the horizontal seam between them.
 * - roof-intersection: an upper container's exterior wall standing on the roof of a container
 *   below (not flush with its wall): wall-to-roof flashing.
 * - floor-intersection: the exterior walls of the lowest level at their base.
 * - exterior-corner: the corners of each level's outline (outer and courtyard), outside (convex)
 *   and inside (concave), each × the height there.
 *
 * Pure and exact for axis-aligned footprints (containers turn in quarter turns). Coordinates
 * within TOUCH_TOL are merged, as in envelope.ts.
 */
import { containerDims, type ContainerEntity, type Design } from '@contain3r/model/v4';
import { containersOnLevel, intersectionArea, sharedFace, TOUCH_TOL } from './analysis.js';
import { envelope } from './envelope.js';
import { containerRect, type Rect } from './footprint.js';

export type ContainerJointKind = 'container-vertical' | 'container-roof-seam' | 'container-stack' | 'roof-intersection' | 'floor-intersection' | 'exterior-corner';
export const CONTAINER_JOINT_KINDS: readonly ContainerJointKind[] = ['container-vertical', 'container-roof-seam', 'container-stack', 'roof-intersection', 'floor-intersection', 'exterior-corner'];

export interface JointRun {
  kind: ContainerJointKind;
  levelId: string;
  /** the containers that make the joint (one for a floor intersection or an outside corner) */
  containerIds: string[];
  lengthMm: number;
  /** separate runs (seams, corners) this record stands for: pieces of flashing start at each */
  runs: number;
  /** corners only: inside (concave) or outside (convex) */
  corner?: 'inside' | 'outside';
}

export interface JointTotals {
  lengthMm: number;
  runs: number;
}

export interface ContainerJoints {
  runs: JointRun[];
  /** per kind and level: `${kind}|${levelId}` */
  byKindLevel: Map<string, JointTotals & { containerIds: string[] }>;
  total: Record<ContainerJointKind, JointTotals>;
}

/** points this far past the end of a seam decide whether it is open to the weather (mm) */
const PROBE = 10;

const inside = (r: Rect, x: number, y: number) => x > r.minX && x < r.maxX && y > r.minY && y < r.maxY;

/** [from, to] less the intervals in `cut` (each clipped): the remaining length */
function remaining(from: number, to: number, cut: [number, number][]): number {
  const iv = cut
    .map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((p, q) => p[0] - q[0]);
  let covered = 0;
  let end = from;
  for (const [a, b] of iv) {
    if (b <= end) continue;
    covered += b - Math.max(a, end);
    end = b;
  }
  return to - from - covered;
}

function merged(values: number[], tol: number): number[] {
  const s = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1]! > tol) out.push(v);
  return out;
}
function idx(grid: number[], v: number, tol: number): number {
  let lo = 0;
  let hi = grid.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (grid[m]! < v - tol) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** corners of the union of footprints: grid vertices where the outline turns */
function corners(cs: readonly ContainerEntity[], rects: readonly Rect[], heights: readonly number[], levelId: string, tol: number): JointRun[] {
  const xs = merged(rects.flatMap((r) => [r.minX, r.maxX]), tol);
  const ys = merged(rects.flatMap((r) => [r.minY, r.maxY]), tol);
  const nx = xs.length + 1;
  const ny = ys.length + 1;
  const owner = new Int32Array(nx * ny).fill(-1);
  rects.forEach((r, k) => {
    const i0 = idx(xs, r.minX, tol) + 1;
    const i1 = idx(xs, r.maxX, tol);
    const j0 = idx(ys, r.minY, tol) + 1;
    const j1 = idx(ys, r.maxY, tol);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (owner[i * ny + j] === -1) owner[i * ny + j] = k;
  });
  const out: JointRun[] = [];
  // vertex (i, j) sits at xs[i], ys[j], between cells i, i+1 and j, j+1
  for (let i = 0; i < xs.length; i++)
    for (let j = 0; j < ys.length; j++) {
      const q = [owner[i * ny + j]!, owner[(i + 1) * ny + j]!, owner[(i + 1) * ny + j + 1]!, owner[i * ny + j + 1]!];
      const n = q.filter((o) => o >= 0).length;
      const add = (ks: number[], corner: 'inside' | 'outside') => {
        const ids = [...new Set(ks.map((k) => cs[k]!.id))].sort();
        out.push({ kind: 'exterior-corner', levelId, containerIds: ids, lengthMm: Math.min(...ks.map((k) => heights[k]!)), runs: 1, corner });
      };
      if (n === 1) add([q.find((o) => o >= 0)!], 'outside');
      else if (n === 3) add(q.filter((o) => o >= 0), 'inside');
      else if (n === 2 && ((q[0]! >= 0 && q[2]! >= 0) || (q[1]! >= 0 && q[3]! >= 0))) for (const o of q) if (o >= 0) add([o], 'outside'); // two footprints touching only at a point
    }
  return out;
}

/** Every exterior joint between containers, each once. */
export function containerJoints(d: Design, tol = TOUCH_TOL): ContainerJoints {
  const runs: JointRun[] = [];
  const levels = d.levels.map((l) => l.id);
  const byLevel = new Map(levels.map((id) => [id, containersOnLevel(d, id)]));
  levels.forEach((levelId, li) => {
    const cs = byLevel.get(levelId)!;
    if (!cs.length) return;
    const rects = cs.map(containerRect);
    const heights = cs.map((c) => containerDims(c).heightMm);
    const covered = (x: number, y: number) => rects.some((r) => inside(r, x, y));
    const above = li + 1 < levels.length ? (byLevel.get(levels[li + 1]!) ?? []).map(containerRect) : [];

    for (let a = 0; a < cs.length; a++)
      for (let b = a + 1; b < cs.length; b++) {
        const f = sharedFace(rects[a]!, rects[b]!, tol);
        if (!f || f.length <= tol) continue;
        const ids = [cs[a]!.id, cs[b]!.id].sort();
        // vertical seams: each end of the shared face open to the weather on at least one side
        for (const [end, dir] of [
          [f.from, -1],
          [f.to, 1],
        ] as const) {
          const along = end + dir * PROBE;
          const open = f.axis === 'x' ? !covered(f.at - PROBE, along) || !covered(f.at + PROBE, along) : !covered(along, f.at - PROBE) || !covered(along, f.at + PROBE);
          if (open) runs.push({ kind: 'container-vertical', levelId, containerIds: ids, lengthMm: Math.min(heights[a]!, heights[b]!), runs: 1 });
        }
        // roof seam: the shared face less what containers above cover (a wall standing on the seam covers it)
        const cut: [number, number][] = [];
        for (const u of above)
          if (f.axis === 'x' ? u.minX <= f.at + tol && u.maxX >= f.at - tol : u.minY <= f.at + tol && u.maxY >= f.at - tol) cut.push(f.axis === 'x' ? [u.minY, u.maxY] : [u.minX, u.maxX]);
        const len = remaining(f.from, f.to, cut);
        if (len > tol) runs.push({ kind: 'container-roof-seam', levelId, containerIds: ids, lengthMm: len, runs: 1 });
      }

    // stacked seams and roof intersections: this level's exterior walls over the level below
    if (li > 0) {
      const below = byLevel.get(levels[li - 1]!) ?? [];
      const env = envelope(d, levelId, tol);
      const rectOf = new Map(cs.map((c, k) => [c.id, rects[k]!]));
      for (const w of env.walls) {
        const ur = rectOf.get(w.containerId)!;
        for (const dc of below) {
          const dr = containerRect(dc);
          if (intersectionArea(ur, dr) <= 0) continue;
          const [lo, hi] = w.axis === 'x' ? [dr.minY, dr.maxY] : [dr.minX, dr.maxX];
          const len = Math.min(w.to, hi) - Math.max(w.from, lo);
          if (len <= tol) continue;
          const [e0, e1] = w.axis === 'x' ? [dr.minX, dr.maxX] : [dr.minY, dr.maxY];
          const flush = Math.abs(w.at - e0) <= tol || Math.abs(w.at - e1) <= tol;
          const onRoof = w.at > e0 + tol && w.at < e1 - tol;
          if (flush || onRoof) runs.push({ kind: flush ? 'container-stack' : 'roof-intersection', levelId, containerIds: [w.containerId, dc.id].sort(), lengthMm: len, runs: 1 });
        }
      }
    } else {
      // the base of the lowest level's exterior walls
      const env = envelope(d, levelId, tol);
      for (const w of env.walls) runs.push({ kind: 'floor-intersection', levelId, containerIds: [w.containerId], lengthMm: w.lengthMm, runs: 1 });
    }

    runs.push(...corners(cs, rects, heights, levelId, tol));
  });

  const byKindLevel = new Map<string, JointTotals & { containerIds: string[] }>();
  const total = Object.fromEntries(CONTAINER_JOINT_KINDS.map((k) => [k, { lengthMm: 0, runs: 0 }])) as Record<ContainerJointKind, JointTotals>;
  for (const r of runs) {
    const k = `${r.kind}|${r.levelId}`;
    const t = byKindLevel.get(k) ?? { lengthMm: 0, runs: 0, containerIds: [] };
    t.lengthMm += r.lengthMm;
    t.runs += r.runs;
    for (const c of r.containerIds) if (!t.containerIds.includes(c)) t.containerIds.push(c);
    byKindLevel.set(k, t);
    total[r.kind].lengthMm += r.lengthMm;
    total[r.kind].runs += r.runs;
  }
  for (const t of byKindLevel.values()) t.containerIds.sort();
  return { runs, byKindLevel, total };
}
