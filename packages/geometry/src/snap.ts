/**
 * Snapping. All functions are pure; distances are in millimetres.
 *
 * - Object snap: the edges of moving rectangles snap to the edges of nearby containers
 *   (faces and, when both axes snap, corners and corner castings) on the active level and the
 *   level below (for stacking).
 * - Grid snap: used per axis when no object snap is in range.
 * - Ortho: constrain a wall or move to horizontal/vertical.
 */
import { containerCorners, expand, translate, unionRect, type Pt, type Rect } from './footprint.js';
import type { SpatialIndex } from './spatial.js';
import type { ContainerEntity, Design, Side, WallEntity } from '@contain3r/model/v4';
import { clampOffset, sideLengthMm } from '@contain3r/model/v4';
import { containerSides, pointSegDist } from './footprint.js';
import { interiorRect } from './rooms.js';

export interface SnapGuide {
  axis: 'x' | 'y';
  /** world coordinate of the guide line */
  at: number;
  from: number;
  to: number;
}

export interface SnapOptions {
  /** object snap distance, mm */
  tolerance: number;
  /** grid step, mm (0 = off) */
  grid: number;
  objectSnap: boolean;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: SnapGuide[];
  snappedX: 'object' | 'grid' | 'none';
  snappedY: 'object' | 'grid' | 'none';
}

export const snapToGrid = (v: number, grid: number) => (grid > 0 ? Math.round(v / grid) * grid : v);
/**
 * Round a snapped displacement to 1/1000 µm. Snapping subtracts large coordinates (e.g. 6096 − 6096
 * computed through a drag delta), which leaves float residues like 2e-13 mm; snapped results must be
 * exact so touching boxes stay touching and typed values read back unchanged.
 */
const clean = (v: number) => Math.round(v * 1e9) / 1e9;

/**
 * Snap a move. `moving` are the rectangles being moved at their ORIGINAL position, (dx, dy) the
 * raw displacement; `targets` the rectangles they may snap to.
 */
export function snapMove(moving: readonly Rect[], dx: number, dy: number, targets: readonly Rect[], o: SnapOptions): SnapResult {
  const res: SnapResult = { dx, dy, guides: [], snappedX: 'none', snappedY: 'none' };
  const bb = unionRect(moving);
  if (!bb) return res;
  let bestX: { d: number; at: number; t: Rect; m: Rect } | null = null;
  let bestY: { d: number; at: number; t: Rect; m: Rect } | null = null;
  if (o.objectSnap && o.tolerance > 0) {
    for (const m0 of moving) {
      const m = translate(m0, dx, dy);
      for (const t of targets) {
        for (const me of [m.minX, m.maxX])
          for (const te of [t.minX, t.maxX]) {
            const d = te - me;
            if (Math.abs(d) <= o.tolerance && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, at: te, t, m };
          }
        for (const me of [m.minY, m.maxY])
          for (const te of [t.minY, t.maxY]) {
            const d = te - me;
            if (Math.abs(d) <= o.tolerance && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, at: te, t, m };
          }
      }
    }
  }
  if (bestX) {
    res.dx = clean(dx + bestX.d);
    res.snappedX = 'object';
  } else if (o.grid > 0) {
    res.dx = clean(snapToGrid(bb.minX + dx, o.grid) - bb.minX);
    res.snappedX = 'grid';
  }
  if (bestY) {
    res.dy = clean(dy + bestY.d);
    res.snappedY = 'object';
  } else if (o.grid > 0) {
    res.dy = clean(snapToGrid(bb.minY + dy, o.grid) - bb.minY);
    res.snappedY = 'grid';
  }
  if (bestX) {
    const m = translate(bestX.m, bestX.d, res.dy - dy);
    res.guides.push({ axis: 'x', at: bestX.at, from: Math.min(m.minY, bestX.t.minY), to: Math.max(m.maxY, bestX.t.maxY) });
  }
  if (bestY) {
    const m = translate(bestY.m, res.dx - dx, bestY.d);
    res.guides.push({ axis: 'y', at: bestY.at, from: Math.min(m.minX, bestY.t.minX), to: Math.max(m.maxX, bestY.t.maxX) });
  }
  return res;
}

/** Candidate snap targets for a move: containers near the moving set on the given levels. */
export function snapTargets(index: SpatialIndex, levelIds: readonly string[], moving: readonly Rect[], excludeIds: ReadonlySet<string>, dx: number, dy: number, tolerance: number): Rect[] {
  const bb = unionRect(moving.map((r) => translate(r, dx, dy)));
  if (!bb) return [];
  const q = expand(bb, tolerance * 2);
  const out: Rect[] = [];
  for (const lid of levelIds)
    for (const it of index.search(lid, q)) if (it.kind === 'container' && !excludeIds.has(it.id)) out.push(it);
  return out;
}

/** Constrain a vector to the nearer of horizontal/vertical. */
export function ortho(dx: number, dy: number): Pt {
  return Math.abs(dx) >= Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: dy };
}

/** Snap a point to the nearest container corner within tolerance, else to the grid. */
export function snapPoint(p: Pt, design: Design, index: SpatialIndex, levelId: string, o: SnapOptions): { p: Pt; snapped: 'corner' | 'grid' | 'none' } {
  if (o.objectSnap && o.tolerance > 0) {
    let best: Pt | null = null;
    let bd = o.tolerance;
    const q = { minX: p.x - o.tolerance, minY: p.y - o.tolerance, maxX: p.x + o.tolerance, maxY: p.y + o.tolerance };
    for (const it of index.search(levelId, q)) {
      if (it.kind !== 'container') continue;
      const c = design.entities[it.id] as ContainerEntity;
      for (const k of containerCorners(c)) {
        const d = Math.hypot(k.x - p.x, k.y - p.y);
        if (d <= bd) {
          bd = d;
          best = k;
        }
      }
    }
    if (best) return { p: { ...best }, snapped: 'corner' };
  }
  if (o.grid > 0) return { p: { x: snapToGrid(p.x, o.grid), y: snapToGrid(p.y, o.grid) }, snapped: 'grid' };
  return { p, snapped: 'none' };
}

export interface WallAttach {
  hostId: string;
  side: Side;
  offsetMm: number;
  distance: number;
}

/**
 * Nearest container side or interior wall to a point, for attaching an opening of the given
 * width. The offset is snapped to `grid` along the wall and clamped so the opening stays on it.
 * On an interior wall the side is the face the point is on ('N' = left of x1→x2).
 */
export function nearestWall(p: Pt, design: Design, index: SpatialIndex, levelId: string, widthMm: number, maxDist: number, grid = 0): WallAttach | null {
  const q = { minX: p.x - maxDist, minY: p.y - maxDist, maxX: p.x + maxDist, maxY: p.y + maxDist };
  let best: WallAttach | null = null;
  for (const it of index.search(levelId, q)) {
    if (it.kind === 'wall') {
      const w = design.entities[it.id] as WallEntity;
      const a = { x: w.x1, y: w.y1 };
      const b = { x: w.x2, y: w.y2 };
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const d = pointSegDist(p, a, b);
      if (len < 1 || d > maxDist || (best && d >= best.distance)) continue;
      const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      let off = (p.x - a.x) * dir.x + (p.y - a.y) * dir.y;
      if (grid > 0) off = snapToGrid(off, grid);
      const side: Side = (p.x - a.x) * dir.y - (p.y - a.y) * dir.x >= 0 ? 'N' : 'S';
      best = { hostId: w.id, side, offsetMm: clampOffset(off, len, widthMm), distance: d };
      continue;
    }
    if (it.kind !== 'container') continue;
    const c = design.entities[it.id] as ContainerEntity;
    for (const s of containerSides(c)) {
      const d = pointSegDist(p, s.a, s.b);
      if (d > maxDist || (best && d >= best.distance)) continue;
      const dir = { x: (s.b.x - s.a.x) / s.length, y: (s.b.y - s.a.y) / s.length };
      let off = (p.x - s.a.x) * dir.x + (p.y - s.a.y) * dir.y;
      if (grid > 0) off = snapToGrid(off, grid);
      off = clampOffset(off, sideLengthMm(c, s.side), widthMm);
      best = { hostId: c.id, side: s.side, offsetMm: off, distance: d };
    }
  }
  return best;
}

/** Constrain a vector to the nearest multiple of `stepDeg` (polar snap), keeping its length. */
export function polar(dx: number, dy: number, stepDeg = 15): Pt {
  const len = Math.hypot(dx, dy);
  if (!len) return { x: 0, y: 0 };
  const step = (stepDeg * Math.PI) / 180;
  const a = Math.round(Math.atan2(dy, dx) / step) * step;
  // exact axes (no 1e-16 residue on 0/90/180/270°)
  const c = Math.round(Math.cos(a) * 1e12) / 1e12;
  const s = Math.round(Math.sin(a) * 1e12) / 1e12;
  return { x: clean(len * c), y: clean(len * s) };
}

export type WallSnapKind = 'corner' | 'inner-corner' | 'wall-end' | 'on-wall' | 'face' | 'inner-face' | 'grid' | 'none';
export interface WallSnap {
  p: Pt;
  snapped: WallSnapKind;
}

/**
 * Snap a wall end point. Priority: points (container corners, container inner corners, other
 * wall ends), then lines (other walls' centrelines, container inner and outer faces; the free
 * coordinate along an axis-aligned line still snaps to the grid), then the grid.
 * `excludeId` = the wall being edited.
 */
export function snapWallPoint(p: Pt, design: Design, index: SpatialIndex, levelId: string, o: SnapOptions, excludeId?: string): WallSnap {
  if (o.objectSnap && o.tolerance > 0) {
    const t = o.tolerance;
    const q = { minX: p.x - t - 300, minY: p.y - t - 300, maxX: p.x + t + 300, maxY: p.y + t + 300 };
    let best: WallSnap | null = null;
    let bd = t;
    const lines: { a: Pt; b: Pt; kind: WallSnapKind }[] = [];
    const point = (k: Pt, kind: WallSnapKind) => {
      const d = Math.hypot(k.x - p.x, k.y - p.y);
      if (d <= bd) {
        bd = d;
        best = { p: { x: k.x, y: k.y }, snapped: kind };
      }
    };
    for (const it of index.search(levelId, q)) {
      if (it.id === excludeId) continue;
      const e = design.entities[it.id];
      if (e?.kind === 'container') {
        const ks = containerCorners(e);
        for (const k of ks) point(k, 'corner');
        const r = interiorRect(e);
        const ik = [
          { x: r.minX, y: r.minY },
          { x: r.maxX, y: r.minY },
          { x: r.maxX, y: r.maxY },
          { x: r.minX, y: r.maxY },
        ];
        for (const k of ik) point(k, 'inner-corner');
        for (let i = 0; i < 4; i++) {
          lines.push({ a: ks[i]!, b: ks[(i + 1) % 4]!, kind: 'face' });
          lines.push({ a: ik[i]!, b: ik[(i + 1) % 4]!, kind: 'inner-face' });
        }
      } else if (e?.kind === 'wall') {
        const a = { x: e.x1, y: e.y1 };
        const b = { x: e.x2, y: e.y2 };
        point(a, 'wall-end');
        point(b, 'wall-end');
        lines.push({ a, b, kind: 'on-wall' });
      }
    }
    if (best) return best;
    // lines: project onto the nearest one in range
    let bl: { p: Pt; d: number; kind: WallSnapKind; axis: 'x' | 'y' | null } | null = null;
    for (const l of lines) {
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const u = Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / l2));
      const pr = { x: l.a.x + u * dx, y: l.a.y + u * dy };
      const d = Math.hypot(pr.x - p.x, pr.y - p.y);
      if (d <= t && (!bl || d < bl.d)) bl = { p: pr, d, kind: l.kind, axis: dx === 0 ? 'x' : dy === 0 ? 'y' : null };
    }
    if (bl) {
      // the line fixes one coordinate; the other may still follow the grid (within the segment)
      const out = { ...bl.p };
      if (o.grid > 0 && bl.axis === 'x') out.y = snapToGrid(p.y, o.grid);
      if (o.grid > 0 && bl.axis === 'y') out.x = snapToGrid(p.x, o.grid);
      return { p: out, snapped: bl.kind };
    }
  }
  if (o.grid > 0) return { p: { x: snapToGrid(p.x, o.grid), y: snapToGrid(p.y, o.grid) }, snapped: 'grid' };
  return { p, snapped: 'none' };
}
