/**
 * Steel cut out of container walls, net of overlaps (construction estimating directive
 * 2026-12-18 §3: "square footage of removed steel, linear footage of actual cuts, number of
 * individual openings, number of panels removed … account for both physical steel walls …
 * avoid duplicate calculations where openings overlap").
 *
 * Every cut is a rectangle on one steel wall of one container: along the wall (plan mm) × height
 * above the interior floor (mm). A wall removal cuts both containers' walls; an opening in a wall
 * shared with a touching container cuts both walls too. Cuts are taken in a fixed order: wall
 * removals first (they own the steel they remove), then openings by id, so the answer never
 * depends on edit order. Each cut is charged only the steel no earlier cut on the same wall
 * already removed, and only the length of its edges that no earlier cut already made.
 *
 * Geometry only: no engineering. Every cut stays preliminary engineering in the takeoff.
 */
import type { ContainerEntity, JoinEntity, OpeningEntity } from '@contain3r/model/v4';
import { containerRect, openingPlacement, type Rect } from './footprint.js';
import { joinCut, unionArea } from './analysis.js';
import { interiorRect } from './rooms.js';

/** A rectangle on one steel wall: along the wall (plan mm) × height above the interior floor (mm). */
export interface WallRect {
  from: number;
  to: number;
  h0: number;
  h1: number;
}

/** One container wall a cut goes through. */
export interface CutPiece {
  /** container id + the wall (axis of the face and which side of the container it is on) */
  wall: string;
  containerId: string;
  rect: WallRect;
}

export interface SteelCut {
  /** the join (wall removal) or opening that makes the cut */
  ownerId: string;
  kind: 'removal' | 'opening';
  pieces: CutPiece[];
}

export interface NetCut {
  /** steel removed by this cut that no earlier cut removed, mm² */
  areaMm2: number;
  /** length of this cut's edges not already cut by an earlier cut, mm */
  cutLenMm: number;
  /** walls (panels) this cut removes some steel from */
  panels: number;
  /** the owners of earlier cuts that overlap this one */
  overlaps: string[];
}

const toRect = (r: WallRect): Rect => ({ minX: r.from, maxX: r.to, minY: r.h0, maxY: r.h1 });

/** Wall key of a container face at `at` on `axis` ('x' = a face of constant x). */
export function wallKey(c: ContainerEntity, axis: 'x' | 'y', at: number): string {
  const r = containerRect(c);
  const mid = axis === 'x' ? (r.minX + r.maxX) / 2 : (r.minY + r.maxY) / 2;
  return `${c.id}|${axis}${at < mid ? '-' : '+'}`;
}

/** Interior height of a container (mm), the cap of every cut in its walls. */
type HeightOf = (c: ContainerEntity) => number;

/** The pieces of a wall removal: the same opening through both containers' walls, inside each container's corner posts. */
export function removalPieces(a: ContainerEntity, b: ContainerEntity, j: Pick<JoinEntity, 'removal'>, heightOf: HeightOf): CutPiece[] {
  const f = joinCut(a, b, j);
  if (!f) return [];
  const H = Math.min(heightOf(a), heightOf(b));
  const h0 = Math.min(H, Math.max(0, f.sillMm ?? 0));
  const h1 = Math.min(H, Math.max(h0, f.headMm ?? H));
  const out: CutPiece[] = [];
  for (const c of [a, b]) {
    const ir = interiorRect(c);
    const [lo, hi] = f.axis === 'x' ? [ir.minY, ir.maxY] : [ir.minX, ir.maxX];
    const from = Math.max(f.from, lo);
    const to = Math.min(f.to, hi);
    if (to > from && h1 > h0) out.push({ wall: wallKey(c, f.axis, f.at), containerId: c.id, rect: { from, to, h0, h1 } });
  }
  return out;
}

/**
 * The pieces of an opening in a container wall: its own wall and, when the wall is shared with
 * `neighbour`, the neighbour's wall. `widthMm`/`heightMm` are the size cut (the rough opening when
 * a product gives one), centred on the opening.
 */
export function openingPieces(o: OpeningEntity, host: ContainerEntity, neighbour: ContainerEntity | null, widthMm: number, heightMm: number, heightOf: HeightOf): CutPiece[] {
  const p = openingPlacement(o, host);
  if (!p) return [];
  const axis: 'x' | 'y' = Math.abs(p.a.x - p.b.x) < Math.abs(p.a.y - p.b.y) ? 'x' : 'y';
  const at = axis === 'x' ? p.center.x : p.center.y;
  const mid = axis === 'x' ? p.center.y : p.center.x;
  const out: CutPiece[] = [];
  for (const c of neighbour ? [host, neighbour] : [host]) {
    const H = heightOf(c);
    const h0 = Math.min(H, Math.max(0, o.sillMm));
    const h1 = Math.min(H, Math.max(h0, o.sillMm + heightMm));
    const rect = { from: mid - widthMm / 2, to: mid + widthMm / 2, h0, h1 };
    if (rect.to > rect.from && h1 > h0) out.push({ wall: wallKey(c, axis, at), containerId: c.id, rect });
  }
  return out;
}

/** Length of [a, b] not covered by the closed intervals `cover`. */
function uncovered(a: number, b: number, cover: [number, number][]): number {
  const iv = cover
    .map(([s, e]) => [Math.max(a, s), Math.min(b, e)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((p, q) => p[0] - q[0]);
  let covered = 0;
  let cur: [number, number] | null = null;
  for (const x of iv) {
    if (cur && x[0] <= cur[1]) cur[1] = Math.max(cur[1], x[1]);
    else {
      if (cur) covered += cur[1] - cur[0];
      cur = [x[0], x[1]];
    }
  }
  if (cur) covered += cur[1] - cur[0];
  return Math.max(0, b - a - covered);
}

/**
 * Steel `r` removes beyond the `prior` cuts on the same wall (mm²), and the length of its edges
 * that lie outside every prior cut, boundary included (an edge on a prior cut's edge is already
 * cut). Exact for rectangles.
 */
export function netOfPrior(r: WallRect, prior: readonly WallRect[]): { areaMm2: number; cutLenMm: number } {
  const own = (r.to - r.from) * (r.h1 - r.h0);
  if (!prior.length) return { areaMm2: own, cutLenMm: 2 * (r.to - r.from + (r.h1 - r.h0)) };
  const areaMm2 = Math.max(0, unionArea([...prior.map(toRect), toRect(r)]) - unionArea(prior.map(toRect)));
  const horiz = (y: number) => uncovered(r.from, r.to, prior.filter((p) => p.h0 <= y && y <= p.h1).map((p) => [p.from, p.to] as [number, number]));
  const vert = (x: number) => uncovered(r.h0, r.h1, prior.filter((p) => p.from <= x && x <= p.to).map((p) => [p.h0, p.h1] as [number, number]));
  return { areaMm2, cutLenMm: horiz(r.h0) + horiz(r.h1) + vert(r.from) + vert(r.to) };
}

const overlapsRect = (p: WallRect, q: WallRect) => Math.min(p.to, q.to) > Math.max(p.from, q.from) && Math.min(p.h1, q.h1) > Math.max(p.h0, q.h0);

/** Cuts in charging order: removals, then openings, each by owner id. */
export function cutOrder(cuts: readonly SteelCut[]): SteelCut[] {
  const rank = (c: SteelCut) => (c.kind === 'removal' ? 0 : 1);
  return [...cuts].sort((p, q) => rank(p) - rank(q) || (p.ownerId < q.ownerId ? -1 : p.ownerId > q.ownerId ? 1 : 0));
}

/** Net steel and cut length of every cut (keyed by owner id), each charged only what earlier cuts did not already remove or cut. */
export function netCuts(cuts: readonly SteelCut[]): Map<string, NetCut> {
  const onWall = new Map<string, { owner: string; rect: WallRect }[]>();
  const out = new Map<string, NetCut>();
  for (const c of cutOrder(cuts)) {
    let areaMm2 = 0;
    let cutLenMm = 0;
    let panels = 0;
    const overlaps = new Set<string>();
    for (const p of c.pieces) {
      const prior = onWall.get(p.wall) ?? [];
      const n = netOfPrior(
        p.rect,
        prior.map((x) => x.rect),
      );
      areaMm2 += n.areaMm2;
      cutLenMm += n.cutLenMm;
      if (n.areaMm2 > 1) panels++;
      for (const x of prior) if (x.owner !== c.ownerId && overlapsRect(x.rect, p.rect)) overlaps.add(x.owner);
    }
    for (const p of c.pieces) {
      const l = onWall.get(p.wall);
      if (l) l.push({ owner: c.ownerId, rect: p.rect });
      else onWall.set(p.wall, [{ owner: c.ownerId, rect: p.rect }]);
    }
    out.set(c.ownerId, { areaMm2, cutLenMm, panels, overlaps: [...overlaps] });
  }
  return out;
}
