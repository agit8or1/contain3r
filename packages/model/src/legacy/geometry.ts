/**
 * Geometry for the legacy design format. Units: feet. Plan axes: +x right, +y down
 * (SVG convention). A container's (x, y) is the top-left of its UNROTATED footprint;
 * rotation is clockwise about the footprint centre.
 */
import { CONTAINERS, OPENINGS } from './catalog.js';
import type { ContainerItem, Side } from './types.js';

export interface Pt {
  x: number;
  y: number;
}
export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Normalise any angle to the nearest of 0/90/180/270. */
export function snapRotation(deg: number): 0 | 90 | 180 | 270 {
  const r = (((Math.round(deg / 90) * 90) % 360) + 360) % 360;
  return r as 0 | 90 | 180 | 270;
}

export function containerCorners(it: Pick<ContainerItem, 'type' | 'x' | 'y' | 'rotation'>): [Pt, Pt, Pt, Pt] {
  const c = CONTAINERS[it.type];
  const w = c.lengthFt;
  const h = c.widthFt;
  const cx = it.x + w / 2;
  const cy = it.y + h / 2;
  const rot = ((it.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const local: [number, number][] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  return local.map(([x, y]) => ({
    x: cx + x * cos - y * sin,
    y: cy + x * sin + y * cos,
  })) as [Pt, Pt, Pt, Pt];
}

/** Axis-aligned footprint. Exact for 90° multiples (the only rotations the legacy UI produces). */
export function containerRect(it: Pick<ContainerItem, 'type' | 'x' | 'y' | 'rotation'>): Rect {
  const cs = containerCorners(it);
  const r = {
    minX: Math.min(...cs.map((p) => p.x)),
    minY: Math.min(...cs.map((p) => p.y)),
    maxX: Math.max(...cs.map((p) => p.x)),
    maxY: Math.max(...cs.map((p) => p.y)),
  };
  // remove trig noise (cos 90° = 6e-17) so touching boxes don't register as overlapping
  const q = (v: number) => Math.round(v * 1e9) / 1e9;
  return { minX: q(r.minX), minY: q(r.minY), maxX: q(r.maxX), maxY: q(r.maxY) };
}

/** Side order: N = corners 0→1, E = 1→2, S = 2→3, W = 3→0 (length sides are N and S). */
export function sideLength(type: ContainerItem['type'], side: Side): number {
  const c = CONTAINERS[type];
  return side === 'N' || side === 'S' ? c.lengthFt : c.widthFt;
}

/**
 * Clamp an opening's centre so the whole opening lies on its host side.
 * If the opening is wider than the side it is centred (and flagged by the caller).
 */
export function clampOpeningPosition(positionFt: number, sideLenFt: number, openingWidthFt: number): number {
  if (!Number.isFinite(positionFt)) return sideLenFt / 2;
  if (openingWidthFt >= sideLenFt) return sideLenFt / 2;
  const half = openingWidthFt / 2;
  return Math.min(sideLenFt - half, Math.max(half, positionFt));
}

export function openingFits(type: keyof typeof OPENINGS, sideLenFt: number): boolean {
  return OPENINGS[type].widthFt <= sideLenFt;
}

/** Positive-area intersection of two rectangles (0 when they only touch). */
export function intersectionArea(a: Rect, b: Rect): number {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Exact area of the union of axis-aligned rectangles (coordinate-compression sweep).
 * O(n² log n); fine for thousands of rectangles.
 */
export function unionArea(rects: readonly Rect[]): number {
  const rs = rects.filter((r) => r.maxX > r.minX && r.maxY > r.minY);
  if (rs.length === 0) return 0;
  const xs = [...new Set(rs.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i]!;
    const x1 = xs[i + 1]!;
    const dx = x1 - x0;
    if (dx <= 0) continue;
    const spans = rs
      .filter((r) => r.minX <= x0 && r.maxX >= x1)
      .map((r) => [r.minY, r.maxY] as const)
      .sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let curS = -Infinity;
    let curE = -Infinity;
    for (const [s, e] of spans) {
      if (s > curE) {
        if (curE > curS) covered += curE - curS;
        curS = s;
        curE = e;
      } else if (e > curE) curE = e;
    }
    if (curE > curS) covered += curE - curS;
    area += covered * dx;
  }
  return area;
}

/** Pairs of indices whose rectangles overlap with positive area (> epsSqFt). */
export function overlappingPairs(rects: readonly Rect[], epsSqFt = 1e-6): [number, number][] {
  const out: [number, number][] = [];
  const order = rects.map((r, i) => ({ r, i })).sort((a, b) => a.r.minX - b.r.minX);
  for (let a = 0; a < order.length; a++) {
    const A = order[a]!;
    for (let b = a + 1; b < order.length; b++) {
      const B = order[b]!;
      if (B.r.minX >= A.r.maxX) break; // sorted by minX: no further overlaps possible
      if (intersectionArea(A.r, B.r) > epsSqFt) out.push(A.i < B.i ? [A.i, B.i] : [B.i, A.i]);
    }
  }
  return out.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}

export function pointSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { dist: Math.hypot(px - cx, py - cy), t };
}
