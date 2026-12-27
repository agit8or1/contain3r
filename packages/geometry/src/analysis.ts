/**
 * Design analysis: collisions, adjacency, structural support screening and spaces.
 *
 * Support results are a PRELIMINARY geometric screen, not a structural analysis. Anything other
 * than corner castings bearing on corner castings is flagged as engineering-dependent.
 */
import {
  containerDims,
  CONTAINER_SPECS,
  type ContainerEntity,
  type Design,
  type JoinEntity,
  type OpeningEntity,
  type SpaceTag,
} from '@contain3r/model/v4';
import { containerCorners, containerRect, containsPt, expand, openingPlacement, type Pt, type Rect } from './footprint.js';
import type { SpatialIndex } from './spatial.js';

/** Two faces closer than this are treated as touching (mm). */
export const TOUCH_TOL = 2;
/** Corner castings within this distance are treated as aligned (mm). */
export const CASTING_TOL = 25;

export function intersectionArea(a: Rect, b: Rect): number {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Exact area of a union of axis-aligned rectangles: sweep over x with merged y-intervals.
 * O(n log n + k·n) where k is the number of distinct x edges.
 */
export function unionArea(rects: readonly Rect[]): number {
  const rs = rects.filter((r) => r.maxX > r.minX && r.maxY > r.minY);
  if (!rs.length) return 0;
  const xs = [...new Set(rs.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  const byMinX = [...rs].sort((a, b) => a.minX - b.minX);
  let area = 0;
  let active: Rect[] = [];
  let next = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i]!;
    const x1 = xs[i + 1]!;
    while (next < byMinX.length && byMinX[next]!.minX <= x0) active.push(byMinX[next++]!);
    active = active.filter((r) => r.maxX > x0);
    const iv = active.filter((r) => r.minX <= x0 && r.maxX >= x1).map((r) => [r.minY, r.maxY] as const);
    if (!iv.length) continue;
    iv.sort((a, b) => a[0] - b[0]);
    let len = 0;
    let [s, e] = iv[0]!;
    for (let j = 1; j < iv.length; j++) {
      const [a, b] = iv[j]!;
      if (a > e) {
        len += e - s;
        s = a;
        e = b;
      } else e = Math.max(e, b);
    }
    len += e - s;
    area += len * (x1 - x0);
  }
  return area;
}

export function containersOnLevel(d: Design, levelId: string): ContainerEntity[] {
  const out: ContainerEntity[] = [];
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind === 'container' && e.levelId === levelId) out.push(e);
  }
  return out;
}

/** Pairs of containers on the same level whose footprints overlap by more than `tol` on both axes. */
export function collisions(d: Design, index: SpatialIndex, levelId: string, tol = TOUCH_TOL): [string, string][] {
  const out: [string, string][] = [];
  for (const it of index.all(levelId)) {
    if (it.kind !== 'container') continue;
    for (const o of index.search(levelId, expand(it, -tol))) {
      if (o.kind !== 'container' || o.id <= it.id) continue;
      const w = Math.min(it.maxX, o.maxX) - Math.max(it.minX, o.minX);
      const h = Math.min(it.maxY, o.maxY) - Math.max(it.minY, o.minY);
      if (w > tol && h > tol) out.push([it.id, o.id]);
    }
  }
  return out;
}

export interface Adjacency {
  a: string;
  b: string;
  /** 'x' = the shared face is vertical (at x = `at`), 'y' = horizontal (at y = `at`) */
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  length: number;
}

/**
 * Shared face between two footprints: a face of one lies on a face of the other (within `tol`)
 * and they overlap along it by more than `tol`. Overlapping rectangles do not share a face.
 */
export function sharedFace(ra: Rect, rb: Rect, tol = TOUCH_TOL): Omit<Adjacency, 'a' | 'b'> | null {
  const oy = Math.min(ra.maxY, rb.maxY) - Math.max(ra.minY, rb.minY);
  const ox = Math.min(ra.maxX, rb.maxX) - Math.max(ra.minX, rb.minX);
  if (oy > tol) {
    const e1 = Math.abs(ra.maxX - rb.minX) <= tol;
    const e2 = Math.abs(rb.maxX - ra.minX) <= tol;
    if (e1 || e2) {
      const at = e1 ? (ra.maxX + rb.minX) / 2 : (rb.maxX + ra.minX) / 2;
      const from = Math.max(ra.minY, rb.minY);
      const to = Math.min(ra.maxY, rb.maxY);
      return { axis: 'x', at, from, to, length: to - from };
    }
  }
  if (ox > tol) {
    const e1 = Math.abs(ra.maxY - rb.minY) <= tol;
    const e2 = Math.abs(rb.maxY - ra.minY) <= tol;
    if (e1 || e2) {
      const at = e1 ? (ra.maxY + rb.minY) / 2 : (rb.maxY + ra.minY) / 2;
      const from = Math.max(ra.minX, rb.minX);
      const to = Math.min(ra.maxX, rb.maxX);
      return { axis: 'y', at, from, to, length: to - from };
    }
  }
  return null;
}

export function adjacencies(d: Design, index: SpatialIndex, levelId: string, tol = TOUCH_TOL): Adjacency[] {
  const out: Adjacency[] = [];
  for (const it of index.all(levelId)) {
    if (it.kind !== 'container') continue;
    for (const o of index.search(levelId, expand(it, tol))) {
      if (o.kind !== 'container' || o.id <= it.id) continue;
      const f = sharedFace(it, o, tol);
      if (f) out.push({ a: it.id, b: o.id, ...f });
    }
  }
  return out;
}

export type SupportStatus = 'ground' | 'castings' | 'bearing-needs-engineering' | 'unsupported';
export interface SupportResult {
  id: string;
  status: SupportStatus;
  /** per corner c0..c3 */
  corners: ('casting' | 'roof' | 'none')[];
}

/**
 * Preliminary support screen for containers above the ground level: each corner casting should
 * bear on a corner casting of a container on the level directly below.
 */
export function supportCheck(d: Design, index: SpatialIndex): SupportResult[] {
  const out: SupportResult[] = [];
  d.levels.forEach((lvl, li) => {
    const ups = containersOnLevel(d, lvl.id);
    if (li === 0) {
      for (const c of ups) out.push({ id: c.id, status: 'ground', corners: ['casting', 'casting', 'casting', 'casting'] });
      return;
    }
    const below = d.levels[li - 1]!.id;
    for (const c of ups) {
      const corners = containerCorners(c).map((p): 'casting' | 'roof' | 'none' => {
        const q = { minX: p.x - CASTING_TOL, minY: p.y - CASTING_TOL, maxX: p.x + CASTING_TOL, maxY: p.y + CASTING_TOL };
        let roof = false;
        for (const it of index.search(below, q)) {
          if (it.kind !== 'container') continue;
          const lc = d.entities[it.id] as ContainerEntity;
          if (containerCorners(lc).some((k) => Math.hypot(k.x - p.x, k.y - p.y) <= CASTING_TOL)) return 'casting';
          if (containsPt(it, p, TOUCH_TOL)) roof = true;
        }
        return roof ? 'roof' : 'none';
      });
      const status: SupportStatus = corners.every((k) => k === 'casting')
        ? 'castings'
        : corners.some((k) => k === 'none')
          ? 'unsupported'
          : 'bearing-needs-engineering';
      out.push({ id: c.id, status, corners });
    }
  });
  return out;
}

export interface Space {
  key: string;
  levelId: string;
  containerIds: string[];
  /** union of the members' external footprints */
  grossAreaMm2: number;
  /** sum of the members' interior floor areas (typical published interiors — unverified) */
  netAreaMm2: number;
  netAreaStatus: 'typical-unverified' | 'user';
  tag: SpaceTag;
  /** representative point inside the space, for labels */
  labelAt: Pt;
}

export const spaceKey = (ids: readonly string[]) => [...ids].sort().join('+');

/**
 * Spaces: containers joined by wall-removal joins form one space; every other container is a
 * space of its own. Interior walls do not yet subdivide spaces (ROADMAP Phase 2 known issue).
 */
export function detectSpaces(d: Design): Space[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (parent.get(c) !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  const containers: ContainerEntity[] = [];
  const joins: JoinEntity[] = [];
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind === 'container') {
      containers.push(e);
      parent.set(e.id, e.id);
    } else if (e.kind === 'join') joins.push(e);
  }
  for (const j of joins) {
    const a = d.entities[j.a];
    const b = d.entities[j.b];
    if (a?.kind !== 'container' || b?.kind !== 'container' || !joinCut(a, b, j)) continue;
    parent.set(find(j.a), find(j.b));
  }
  const groups = new Map<string, ContainerEntity[]>();
  for (const c of containers) {
    const r = find(c.id);
    let g = groups.get(r);
    if (!g) groups.set(r, (g = []));
    g.push(c);
  }
  const levelOrder = new Map(d.levels.map((l, i) => [l.id, i]));
  const spaces: Space[] = [];
  for (const g of groups.values()) {
    const ids = g.map((c) => c.id);
    const key = spaceKey(ids);
    const rects = g.map(containerRect);
    const net = g.reduce((s, c) => {
      const i = c.spec === 'custom' ? null : CONTAINER_SPECS[c.spec].interior;
      const dm = containerDims(c);
      return s + (i ? i.lengthMm * i.widthMm : Math.max(0, dm.lengthMm - 160) * Math.max(0, dm.widthMm - 86));
    }, 0);
    const biggest = rects.reduce((a, b) => ((a.maxX - a.minX) * (a.maxY - a.minY) >= (b.maxX - b.minX) * (b.maxY - b.minY) ? a : b));
    spaces.push({
      key,
      levelId: g[0]!.levelId,
      containerIds: ids.sort(),
      grossAreaMm2: unionArea(rects),
      netAreaMm2: net,
      netAreaStatus: 'typical-unverified',
      tag: d.spaces[key] ?? { use: 'unassigned' },
      labelAt: { x: (biggest.minX + biggest.maxX) / 2, y: (biggest.minY + biggest.maxY) / 2 },
    });
  }
  spaces.sort((a, b) => (levelOrder.get(a.levelId)! - levelOrder.get(b.levelId)!) || a.key.localeCompare(b.key));
  return spaces;
}

/** Joins whose containers no longer share a face (e.g. after a move). */
export function brokenJoins(d: Design): JoinEntity[] {
  const out: JoinEntity[] = [];
  for (const id in d.entities) {
    const j = d.entities[id]!;
    if (j.kind !== 'join') continue;
    const a = d.entities[j.a];
    const b = d.entities[j.b];
    if (a?.kind !== 'container' || b?.kind !== 'container' || !joinCut(a, b, j)) out.push(j);
  }
  return out;
}

/**
 * The part of the shared wall a join removes, in plan (along the shared face) and in height
 * above the interior floor (construction estimating directive 2026-12-18 §2). A join without
 * `removal` removes the whole shared length floor to ceiling (`full`, heights null). Null when the
 * containers no longer share a face or the removal lies outside it or has no height.
 */
export interface JoinCut {
  axis: 'x' | 'y';
  /** the shared face line */
  at: number;
  /** removed span along the face (plan mm), inside the shared face */
  from: number;
  to: number;
  /** above the interior floor; null = from the floor / to the ceiling */
  sillMm: number | null;
  headMm: number | null;
  full: boolean;
  /** the whole shared face */
  face: Omit<Adjacency, 'a' | 'b'>;
}

export function joinCut(a: ContainerEntity, b: ContainerEntity, j: Pick<JoinEntity, 'removal'>, tol = TOUCH_TOL): JoinCut | null {
  if (a.levelId !== b.levelId) return null;
  const f = sharedFace(containerRect(a), containerRect(b), tol);
  if (!f) return null;
  const r = j.removal;
  if (!r) return { axis: f.axis, at: f.at, from: f.from, to: f.to, sillMm: null, headMm: null, full: true, face: f };
  const from = Math.max(f.from, f.from + r.offsetMm);
  const to = Math.min(f.to, f.from + r.offsetMm + r.widthMm);
  if (!(to - from > tol) || !(r.headMm - r.sillMm > tol)) return null;
  return { axis: f.axis, at: f.at, from, to, sillMm: r.sillMm, headMm: r.headMm, full: false, face: f };
}

/**
 * The container on the other side of an opening in a container wall, when that wall is shared
 * with a touching container (directive 2026-12-18 §2: such an opening is an interior passage
 * through both walls, not an exterior opening). The opening must lie on the shared face over at
 * least half its width. `candidates` are the containers on the opening's level.
 */
export function openingNeighbour(o: OpeningEntity, host: ContainerEntity, candidates: Iterable<ContainerEntity>, tol = TOUCH_TOL): ContainerEntity | null {
  const p = openingPlacement(o, host);
  if (!p) return null;
  const R = containerRect(host);
  const vertical = Math.abs(p.normal.x) > Math.abs(p.normal.y);
  const lo = vertical ? Math.min(p.a.y, p.b.y) : Math.min(p.a.x, p.b.x);
  const hi = vertical ? Math.max(p.a.y, p.b.y) : Math.max(p.a.x, p.b.x);
  for (const c of candidates) {
    if (c.id === host.id || c.levelId !== host.levelId) continue;
    const f = sharedFace(R, containerRect(c), tol);
    if (!f || (f.axis === 'x') !== vertical) continue;
    const line = vertical ? p.a.x : p.a.y;
    if (Math.abs(line - f.at) > tol + 1) continue;
    const overlap = Math.min(hi, f.to) - Math.max(lo, f.from);
    if (overlap >= (hi - lo) / 2) return c;
  }
  return null;
}
