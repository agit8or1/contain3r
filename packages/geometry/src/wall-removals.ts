/**
 * Several removals in one shared wall and the conflicts between removals, openings and the
 * container structure (construction estimating directive 2026-12-18 §2: "multiple openings",
 * "retain intermediate structural sections", "conflicting openings, overlapping wall removals",
 * §4: "removed corner posts", "unsupported upper containers").
 *
 * Geometric screening only. None of these is an engineering check: every wall removal stays
 * preliminary engineering whatever these functions find.
 */
import type { ContainerEntity, Design, JoinEntity, OpeningEntity } from '@contain3r/model/v4';
import { containerRect, openingPlacement } from './footprint.js';
import { TOUCH_TOL, joinCut, openingNeighbour, sharedFace, unionArea, type JoinCut } from './analysis.js';
import { interiorRect } from './rooms.js';

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Heights of a cut above the interior floor; a whole-wall removal is floor to ceiling. */
export function cutHeights(c: Pick<JoinCut, 'sillMm' | 'headMm'>): [number, number] {
  return [c.sillMm ?? 0, c.headMm ?? Number.POSITIVE_INFINITY];
}

/** Two cuts in the same shared wall that remove some of the same steel (in plan and in height). */
export function cutsOverlap(p: JoinCut, q: JoinCut, tol = TOUCH_TOL): boolean {
  if (p.axis !== q.axis || Math.abs(p.at - q.at) > tol) return false;
  const plan = Math.min(p.to, q.to) - Math.max(p.from, q.from);
  const [p0, p1] = cutHeights(p);
  const [q0, q1] = cutHeights(q);
  return plan > tol && Math.min(p1, q1) - Math.max(p0, q0) > tol;
}

export interface WallRemoval {
  join: JoinEntity;
  cut: JoinCut;
}

/**
 * Every join with a cut, grouped by the pair of containers whose shared wall it removes, each
 * group sorted along the wall (then by id). Joins whose cut is gone (`brokenJoins`) are left out.
 */
export function wallRemovalsByPair(d: Design): Map<string, WallRemoval[]> {
  const pairs = new Map<string, JoinEntity[]>();
  for (const id in d.entities) {
    const j = d.entities[id]!;
    if (j.kind !== 'join') continue;
    const k = pairKey(j.a, j.b);
    const g = pairs.get(k);
    if (g) g.push(j);
    else pairs.set(k, [j]);
  }
  const out = new Map<string, WallRemoval[]>();
  for (const [k, js] of pairs) {
    const g = removalGroup(d, js);
    if (g.length) out.set(k, g);
  }
  return out;
}

/** Joins of one pair of containers with their cuts, sorted along the wall (then by id); joins without a cut are left out. */
export function removalGroup(d: Design, joins: readonly JoinEntity[]): WallRemoval[] {
  const g: WallRemoval[] = [];
  for (const j of joins) {
    const a = d.entities[j.a];
    const b = d.entities[j.b];
    if (a?.kind !== 'container' || b?.kind !== 'container') continue;
    const cut = joinCut(a, b, j);
    if (cut) g.push({ join: j, cut });
  }
  return g.sort((p, q) => p.cut.from - q.cut.from || (p.join.id < q.join.id ? -1 : 1));
}

/** The removals in the wall `a` and `b` share, sorted along it. */
export function wallRemovals(d: Design, a: string, b: string): WallRemoval[] {
  return wallRemovalsByPair(d).get(pairKey(a, b)) ?? [];
}

/**
 * The join a removal's quantities are already counted under, when its cut overlaps an earlier
 * one in the same wall (earlier = lower id, so the answer does not depend on edit order). Used
 * by the takeoff so overlapping removals never count the same steel twice.
 */
export function overlappedBy(group: readonly WallRemoval[], joinId: string): JoinEntity | null {
  const me = group.find((x) => x.join.id === joinId);
  if (!me) return null;
  for (const o of group) if (o.join.id < joinId && cutsOverlap(me.cut, o.cut)) return o.join;
  return null;
}

/**
 * The wall left between neighbouring removals of one shared wall, along the wall (plan mm):
 * the retained intermediate sections. Only gaps between two removals; the wall beyond the
 * first and last removal is the rest of the side wall.
 */
export function retainedSections(group: readonly WallRemoval[], tol = TOUCH_TOL): { from: number; to: number; between: [string, string] }[] {
  const out: { from: number; to: number; between: [string, string] }[] = [];
  for (let i = 0; i + 1 < group.length; i++) {
    const p = group[i]!;
    const q = group[i + 1]!;
    if (q.cut.from - p.cut.to > tol) out.push({ from: p.cut.to, to: q.cut.from, between: [p.join.id, q.join.id] });
  }
  return out;
}

/**
 * Steel removed from one container's shared wall by a group of removals, without double counting
 * where removals overlap: the union of the cuts (plan length inside the container × height,
 * clamped to its interior height `H`), and the union length of the cuts that reach the floor
 * (where the base trim goes). mm² and mm.
 */
export function removedFromContainer(c: ContainerEntity, cuts: readonly JoinCut[], H: number, tol = TOUCH_TOL): { areaMm2: number; floorLenMm: number } {
  const ir = interiorRect(c);
  const rects = [];
  const floor: [number, number][] = [];
  for (const f of cuts) {
    const [lo, hi] = f.axis === 'x' ? [ir.minY, ir.maxY] : [ir.minX, ir.maxX];
    const s = Math.max(f.from, lo);
    const e = Math.min(f.to, hi);
    if (!(e > s)) continue;
    const h0 = Math.min(H, Math.max(0, f.sillMm ?? 0));
    const h1 = Math.min(H, Math.max(h0, f.headMm ?? H));
    // the face as x, the height as y: unionArea works on any two axes
    rects.push({ minX: s, maxX: e, minY: h0, maxY: h1 });
    if (h0 <= tol) floor.push([s, e]);
  }
  floor.sort((p, q) => p[0] - q[0]);
  let len = 0;
  let cur: [number, number] | null = null;
  for (const iv of floor) {
    if (cur && iv[0] <= cur[1]) cur[1] = Math.max(cur[1], iv[1]);
    else {
      if (cur) len += cur[1] - cur[0];
      cur = [iv[0], iv[1]];
    }
  }
  if (cur) len += cur[1] - cur[0];
  return { areaMm2: unionArea(rects), floorLenMm: len };
}

export type RemovalConflict =
  | { kind: 'overlap'; levelId: string; joins: [JoinEntity, JoinEntity] }
  | { kind: 'opening-in-removal'; levelId: string; opening: OpeningEntity; join: JoinEntity }
  | { kind: 'corner-post'; levelId: string; join: JoinEntity; container: ContainerEntity }
  | { kind: 'load-above'; levelId: string; join: JoinEntity; above: ContainerEntity };

/**
 * Conflicts of wall removals (directive 2026-12-18 §2, §4):
 * - `overlap`: two removals in one shared wall cut some of the same steel (a whole-wall removal
 *   overlaps every other removal in that wall);
 * - `opening-in-removal`: a door or window in either container's shared wall lies (partly)
 *   inside a removal, so the opening and the removal describe the same steel;
 * - `corner-post`: a partial removal reaches past a container's interior into its corner post
 *   or end frame (a whole-wall removal is taken as between the corner posts);
 * - `load-above`: a container on the level above stands over the removed span of the wall.
 */
export function removalConflicts(d: Design, tol = TOUCH_TOL): RemovalConflict[] {
  const out: RemovalConflict[] = [];
  const groups = wallRemovalsByPair(d);
  const levelIdx = new Map(d.levels.map((l, i) => [l.id, i]));
  const byLevel = new Map<string, ContainerEntity[]>();
  const openingsOn = new Map<string, OpeningEntity[]>();
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind === 'container') {
      const l = byLevel.get(e.levelId);
      if (l) l.push(e);
      else byLevel.set(e.levelId, [e]);
    } else if (e.kind === 'opening' && e.hostId !== null) {
      const l = openingsOn.get(e.hostId);
      if (l) l.push(e);
      else openingsOn.set(e.hostId, [e]);
    }
  }
  for (const g of groups.values()) {
    for (let i = 0; i < g.length; i++)
      for (let k = i + 1; k < g.length; k++) if (cutsOverlap(g[i]!.cut, g[k]!.cut, tol)) out.push({ kind: 'overlap', levelId: g[i]!.join.levelId, joins: [g[i]!.join, g[k]!.join] });
    const j0 = g[0]!.join;
    const A = d.entities[j0.a] as ContainerEntity;
    const B = d.entities[j0.b] as ContainerEntity;
    for (const host of [A, B]) {
      const partner = host === A ? B : A;
      for (const o of openingsOn.get(host.id) ?? []) {
        if (openingNeighbour(o, host, [partner], tol) !== partner) continue;
        const p = openingPlacement(o, host);
        if (!p) continue;
        const cutAxisX = g[0]!.cut.axis === 'x';
        const lo = cutAxisX ? Math.min(p.a.y, p.b.y) : Math.min(p.a.x, p.b.x);
        const hi = cutAxisX ? Math.max(p.a.y, p.b.y) : Math.max(p.a.x, p.b.x);
        for (const r of g) {
          const [h0, h1] = cutHeights(r.cut);
          const plan = Math.min(hi, r.cut.to) - Math.max(lo, r.cut.from);
          const h = Math.min(h1, o.sillMm + o.heightMm) - Math.max(h0, o.sillMm);
          if (plan > tol && h > tol) out.push({ kind: 'opening-in-removal', levelId: o.levelId, opening: o, join: r.join });
        }
      }
    }
    for (const r of g) {
      if (r.cut.full) continue;
      for (const c of [A, B]) {
        const ir = interiorRect(c);
        const [lo, hi] = r.cut.axis === 'x' ? [ir.minY, ir.maxY] : [ir.minX, ir.maxX];
        if (r.cut.from < lo - tol || r.cut.to > hi + tol) out.push({ kind: 'corner-post', levelId: r.join.levelId, join: r.join, container: c });
      }
    }
    const li = levelIdx.get(j0.levelId);
    const up = li === undefined ? undefined : d.levels[li + 1];
    if (!up) continue;
    for (const c of byLevel.get(up.id) ?? []) {
      const R = containerRect(c);
      for (const r of g) {
        const f = r.cut;
        const across = f.axis === 'x' ? R.minX < f.at - tol && R.maxX > f.at + tol : R.minY < f.at - tol && R.maxY > f.at + tol;
        const onLine = f.axis === 'x' ? R.minX <= f.at + tol && R.maxX >= f.at - tol : R.minY <= f.at + tol && R.maxY >= f.at - tol;
        const [s, e] = f.axis === 'x' ? [R.minY, R.maxY] : [R.minX, R.maxX];
        if ((across || onLine) && Math.min(e, f.to) - Math.max(s, f.from) > tol) {
          out.push({ kind: 'load-above', levelId: r.join.levelId, join: r.join, above: c });
          break;
        }
      }
    }
  }
  return out;
}

/** The wall between `a` and `b` and its removals: where a new removal of `widthMm` fits (the largest free span), or null. */
export function freeSpanForRemoval(d: Design, a: ContainerEntity, b: ContainerEntity, tol = TOUCH_TOL): { offsetMm: number; widthMm: number } | null {
  const f = sharedFace(containerRect(a), containerRect(b), tol);
  if (!f) return null;
  const g = wallRemovals(d, a.id, b.id);
  if (g.some((r) => r.cut.full)) return null;
  const ia = interiorRect(a);
  const ib = interiorRect(b);
  const [alo, ahi] = f.axis === 'x' ? [ia.minY, ia.maxY] : [ia.minX, ia.maxX];
  const [blo, bhi] = f.axis === 'x' ? [ib.minY, ib.maxY] : [ib.minX, ib.maxX];
  // keep clear of both containers' corner posts
  const lo = Math.max(f.from, alo, blo);
  const hi = Math.min(f.to, ahi, bhi);
  let best: { s: number; e: number } | null = null;
  let s = lo;
  for (const r of g) {
    if (r.cut.from - s > (best ? best.e - best.s : 0)) best = { s, e: Math.min(r.cut.from, hi) };
    s = Math.max(s, r.cut.to);
  }
  if (hi - s > (best ? best.e - best.s : 0)) best = { s, e: hi };
  if (!best || best.e - best.s <= tol) return null;
  return { offsetMm: best.s - f.from, widthMm: best.e - best.s };
}
