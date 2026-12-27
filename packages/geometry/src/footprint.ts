/**
 * World-space geometry of v4 entities (millimetres, +y down, rotation clockwise in quarter turns).
 * Quarter-turn rotations are computed exactly (no trigonometry), so touching boxes stay touching.
 */
import {
  OPENING_DEFS,
  OUTDOOR_DEFS,
  containerDims,
  furnitureDims,
  sideLengthMm,
  type ContainerEntity,
  type Design,
  type Entity,
  type OpeningEntity,
  type Rotation,
  type Side,
  type WallEntity,
} from '@contain3r/model/v4';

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

export const rectW = (r: Rect) => r.maxX - r.minX;
export const rectH = (r: Rect) => r.maxY - r.minY;
export const rectCenter = (r: Rect): Pt => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
export const expand = (r: Rect, d: number): Rect => ({ minX: r.minX - d, minY: r.minY - d, maxX: r.maxX + d, maxY: r.maxY + d });
export const translate = (r: Rect, dx: number, dy: number): Rect => ({
  minX: r.minX + dx,
  minY: r.minY + dy,
  maxX: r.maxX + dx,
  maxY: r.maxY + dy,
});
export const rectsIntersect = (a: Rect, b: Rect) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
export const containsPt = (r: Rect, p: Pt, tol = 0) =>
  p.x >= r.minX - tol && p.x <= r.maxX + tol && p.y >= r.minY - tol && p.y <= r.maxY + tol;
export function unionRect(rs: Iterable<Rect>): Rect | null {
  let out: Rect | null = null;
  for (const r of rs)
    out = out
      ? { minX: Math.min(out.minX, r.minX), minY: Math.min(out.minY, r.minY), maxX: Math.max(out.maxX, r.maxX), maxY: Math.max(out.maxY, r.maxY) }
      : { ...r };
  return out;
}

/** Rotate a local offset clockwise (screen coordinates) by a quarter turn — exact. */
export function rotateQ(x: number, y: number, rot: Rotation): Pt {
  switch (rot) {
    case 0:
      return { x, y };
    case 90:
      return { x: -y, y: x };
    case 180:
      return { x: -x, y: -y };
    case 270:
      return { x: y, y: -x };
  }
}

/** Axis-aligned rectangle of a centred box with local size (len along local x, wid along local y). */
export function boxRect(cx: number, cy: number, len: number, wid: number, rot: Rotation): Rect {
  const q = rot === 90 || rot === 270;
  const hw = (q ? wid : len) / 2;
  const hh = (q ? len : wid) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

export function containerRect(c: Pick<ContainerEntity, 'spec' | 'custom' | 'cx' | 'cy' | 'rot'>): Rect {
  const d = containerDims(c);
  return boxRect(c.cx, c.cy, d.lengthMm, d.widthMm, c.rot);
}

/** Corners clockwise from the local top-left (local −x, −y): c0, c1, c2, c3. */
export function containerCorners(c: Pick<ContainerEntity, 'spec' | 'custom' | 'cx' | 'cy' | 'rot'>): [Pt, Pt, Pt, Pt] {
  const d = containerDims(c);
  const l = d.lengthMm / 2;
  const w = d.widthMm / 2;
  return ([[-l, -w], [l, -w], [l, w], [-l, w]] as const).map(([x, y]) => {
    const p = rotateQ(x, y, c.rot);
    return { x: c.cx + p.x, y: c.cy + p.y };
  }) as [Pt, Pt, Pt, Pt];
}

export interface SideSeg {
  side: Side;
  a: Pt;
  b: Pt;
  length: number;
}
const SIDE_ORDER: Side[] = ['N', 'E', 'S', 'W'];

/** Sides in clockwise order; each runs from its start corner a to end corner b. */
export function containerSides(c: Pick<ContainerEntity, 'spec' | 'custom' | 'cx' | 'cy' | 'rot'>): SideSeg[] {
  const k = containerCorners(c);
  return SIDE_ORDER.map((side, i) => {
    const a = k[i]!;
    const b = k[(i + 1) % 4]!;
    return { side, a, b, length: sideLengthMm(c, side) };
  });
}

export interface OpeningPlacement {
  center: Pt;
  /** unit vector along the wall (direction of travel from the side's start corner) */
  dir: Pt;
  /** outward unit normal (pointing out of the host container) */
  normal: Pt;
  a: Pt;
  b: Pt;
  widthMm: number;
  hostId: string | null;
}

/** The container or interior wall an opening is hosted on (undefined for free or dangling openings). */
export function openingHost(d: Pick<Design, 'entities'>, o: OpeningEntity): ContainerEntity | WallEntity | undefined {
  if (o.hostId === null) return undefined;
  const h = d.entities[o.hostId];
  return h?.kind === 'container' || h?.kind === 'wall' ? h : undefined;
}

/**
 * Where an opening sits in the plan. Returns null for a hosted opening whose host is missing.
 * On a container the normal points out of the box; on a wall it points to the opening's `side`
 * face ('N' = left of x1→x2 on screen), the face the door swings towards.
 */
export function openingPlacement(o: OpeningEntity, host: ContainerEntity | WallEntity | undefined): OpeningPlacement | null {
  if (o.hostId === null) {
    const d = rotateQ(1, 0, o.rot);
    const n = rotateQ(0, -1, o.rot);
    const h = o.widthMm / 2;
    const center = { x: o.cx, y: o.cy };
    return {
      center,
      dir: d,
      normal: n,
      a: { x: o.cx - d.x * h, y: o.cy - d.y * h },
      b: { x: o.cx + d.x * h, y: o.cy + d.y * h },
      widthMm: o.widthMm,
      hostId: null,
    };
  }
  if (!host) return null;
  if (host.kind === 'wall') {
    const len = Math.hypot(host.x2 - host.x1, host.y2 - host.y1) || 1;
    const dir = { x: (host.x2 - host.x1) / len, y: (host.y2 - host.y1) / len };
    const sgn = o.side === 'S' || o.side === 'W' ? -1 : 1;
    const normal = { x: dir.y * sgn, y: -dir.x * sgn };
    const center = { x: host.x1 + dir.x * o.offsetMm, y: host.y1 + dir.y * o.offsetMm };
    const h = o.widthMm / 2;
    return { center, dir, normal, a: { x: center.x - dir.x * h, y: center.y - dir.y * h }, b: { x: center.x + dir.x * h, y: center.y + dir.y * h }, widthMm: o.widthMm, hostId: o.hostId };
  }
  const s = containerSides(host).find((x) => x.side === o.side)!;
  const dir = { x: (s.b.x - s.a.x) / s.length, y: (s.b.y - s.a.y) / s.length };
  const normal = { x: dir.y, y: -dir.x };
  const center = { x: s.a.x + dir.x * o.offsetMm, y: s.a.y + dir.y * o.offsetMm };
  const h = o.widthMm / 2;
  return {
    center,
    dir,
    normal,
    a: { x: center.x - dir.x * h, y: center.y - dir.y * h },
    b: { x: center.x + dir.x * h, y: center.y + dir.y * h },
    widthMm: o.widthMm,
    hostId: o.hostId,
  };
}

export function wallRect(w: Pick<WallEntity, 'x1' | 'y1' | 'x2' | 'y2' | 'thicknessMm'>): Rect {
  const h = w.thicknessMm / 2;
  return {
    minX: Math.min(w.x1, w.x2) - h,
    minY: Math.min(w.y1, w.y2) - h,
    maxX: Math.max(w.x1, w.x2) + h,
    maxY: Math.max(w.y1, w.y2) + h,
  };
}

export const wallLength = (w: Pick<WallEntity, 'x1' | 'y1' | 'x2' | 'y2'>) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1);

/** Depth of the band drawn for an opening across its wall (for bounds and hit testing). */
export const OPENING_BAND_MM = 300;

export function furnitureRect(f: Pick<import('@contain3r/model/v4').FurnitureEntity, 'type' | 'cx' | 'cy' | 'rot'>): Rect {
  const d = furnitureDims(f);
  return boxRect(f.cx, f.cy, d.lengthMm, d.widthMm, f.rot);
}

/**
 * Axis-aligned bounds of any entity, or null for entities without a plan footprint (joins)
 * or dangling references.
 */
export function entityRect(d: Pick<Design, 'entities'>, e: Entity): Rect | null {
  switch (e.kind) {
    case 'container':
      return containerRect(e);
    case 'furniture':
      return furnitureRect(e);
    case 'outdoor':
      return boxRect(e.cx, e.cy, e.widthMm, e.depthMm, e.rot);
    case 'wall':
      return wallRect(e);
    case 'opening': {
      const p = openingPlacement(e, openingHost(d, e));
      if (!p) return null;
      const h = OPENING_BAND_MM / 2;
      return {
        minX: Math.min(p.a.x, p.b.x) - h,
        minY: Math.min(p.a.y, p.b.y) - h,
        maxX: Math.max(p.a.x, p.b.x) + h,
        maxY: Math.max(p.a.y, p.b.y) + h,
      };
    }
    case 'device': // the size of its symbol on the plan
      return { minX: e.cx - 120, minY: e.cy - 120, maxX: e.cx + 120, maxY: e.cy + 120 };
    case 'join':
      return null;
  }
}

export function pointSegDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Default size of the outdoor element types (re-exported for convenience). */
export { OPENING_DEFS, OUTDOOR_DEFS };
