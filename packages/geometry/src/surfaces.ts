/**
 * Insulation surfaces of one container (construction estimating directive §8, milestone 5).
 *
 * Splits the container's walls, ceiling and floor into the surface classes of the insulation
 * design, each with its OUTSIDE face (the steel's exterior, external dimensions) and its INSIDE
 * face (interior dimensions), net of openings and wall removals:
 *
 * - exterior walls and courtyard walls: faces not against another container on the level
 *   (courtyard walls from the envelope's runs when given), less the openings in them;
 * - shared walls: faces against a conditioned container, less passages and removals (inside only:
 *   the outside face touches the other container);
 * - walls against an unconditioned container: the same, in their own class;
 * - roof / ceiling under a container above; floor with an open underside / floor on a container below.
 *
 * A side partly shared is split by length. The inside face of a side is its exposed fraction of
 * the interior side (interior length × interior height). Pure, millimetres.
 */
import type { ContainerEntity, OpeningEntity } from '@contain3r/model/v4';
import { openingNeighbour, sharedFace, TOUCH_TOL } from './analysis.js';
import type { WallRun } from './envelope.js';
import { containerRect, containerSides, openingPlacement } from './footprint.js';

export interface SurfaceInput {
  c: ContainerEntity;
  /** interior size, mm */
  interior: { L: number; W: number; H: number };
  /** external height, mm */
  heightMm: number;
  /** touching containers on the same level, and whether each is conditioned */
  neighbours: readonly { c: ContainerEntity; conditioned: boolean }[];
  /** wall area removed inside this container, per neighbour id (union of its removals), mm² */
  removedMm2?: ReadonlyMap<string, number>;
  openings: readonly OpeningEntity[];
  /** footprint under containers on the level above, mm² */
  coveredAboveMm2: number;
  /** footprint resting on containers on the level below, mm² */
  onBelowMm2: number;
  /** this container's exterior wall runs facing a courtyard (envelope.ts) */
  courtyardRuns?: readonly WallRun[];
}

export interface ContainerSurfaces {
  exteriorOut: number;
  exteriorIn: number;
  courtyardOut: number;
  courtyardIn: number;
  sharedIn: number;
  unconditionedIn: number;
  roofOut: number;
  roofIn: number;
  ceilingSharedIn: number;
  floorOut: number;
  floorIn: number;
  floorSharedIn: number;
  /** exterior length of exposed walls (outer, courtyard), mm */
  exteriorLenMm: number;
  courtyardLenMm: number;
  /** per side: 'shared' when any of it is against a conditioned container (for finished dimensions) */
  sides: Record<Side, { shared: number; unconditioned: number; courtyard: number; exterior: number }>;
  /** per side: inside area of each kind of wall, less openings and removals, mm² */
  insideOf: Record<Side, { shared: number; unconditioned: number; courtyard: number; exterior: number }>;
}

export type Side = 'minX' | 'maxX' | 'minY' | 'maxY';
const SIDES: Side[] = ['minX', 'maxX', 'minY', 'maxY'];

/** the container's own name of each side of the plan: its sides turn with it, those of the plan do not */
export function sideNames(c: ContainerEntity): Record<Side, 'N' | 'E' | 'S' | 'W'> {
  const r = containerRect(c);
  const out = {} as Record<Side, 'N' | 'E' | 'S' | 'W'>;
  for (const s of containerSides(c)) {
    const [x, y] = [(s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2];
    const near: [Side, number][] = [['minX', Math.abs(x - r.minX)], ['maxX', Math.abs(x - r.maxX)], ['minY', Math.abs(y - r.minY)], ['maxY', Math.abs(y - r.maxY)]];
    out[near.sort((a, b) => a[1] - b[1])[0]![0]] = s.side;
  }
  return out;
}

export function containerSurfaces(p: SurfaceInput): ContainerSurfaces {
  const R = containerRect(p.c);
  const spanX = R.maxX - R.minX;
  const spanY = R.maxY - R.minY;
  const span = (s: Side) => (s === 'minX' || s === 'maxX' ? spanY : spanX);
  // the interior side running along the longer external side is the interior length
  const inner = (s: Side) => (span(s) >= (s === 'minX' || s === 'maxX' ? spanX : spanY) ? Math.max(p.interior.L, p.interior.W) : Math.min(p.interior.L, p.interior.W));
  const sideOf = (axis: 'x' | 'y', at: number): Side => (axis === 'x' ? (Math.abs(at - R.minX) <= Math.abs(at - R.maxX) ? 'minX' : 'maxX') : Math.abs(at - R.minY) <= Math.abs(at - R.maxY) ? 'minY' : 'maxY');

  const sides = Object.fromEntries(SIDES.map((s) => [s, { shared: 0, unconditioned: 0, courtyard: 0, exterior: 0 }])) as ContainerSurfaces['sides'];
  for (const n of p.neighbours) {
    const f = sharedFace(R, containerRect(n.c));
    if (!f) continue;
    sides[sideOf(f.axis, f.at)][n.conditioned ? 'shared' : 'unconditioned'] += f.length;
  }
  for (const r of p.courtyardRuns ?? []) if (r.faces === 'courtyard' && r.containerId === p.c.id) sides[sideOf(r.axis, r.at)].courtyard += r.lengthMm;
  for (const s of SIDES) {
    const v = sides[s];
    const open = Math.max(0, span(s) - v.shared - v.unconditioned);
    v.courtyard = Math.min(v.courtyard, open);
    v.exterior = open - v.courtyard;
  }

  const H = p.interior.H;
  const out = { exteriorOut: 0, exteriorIn: 0, courtyardOut: 0, courtyardIn: 0, sharedIn: 0, unconditionedIn: 0 };
  const insideOf = Object.fromEntries(SIDES.map((s) => [s, { shared: 0, unconditioned: 0, courtyard: 0, exterior: 0 }])) as ContainerSurfaces['insideOf'];
  const facing = new Map(p.neighbours.flatMap((n) => { const f = sharedFace(R, containerRect(n.c)); return f ? [[n.c.id, sideOf(f.axis, f.at)] as const] : []; }));
  let exteriorLenMm = 0;
  let courtyardLenMm = 0;
  for (const s of SIDES) {
    const v = sides[s];
    const k = inner(s) / (span(s) || 1);
    out.exteriorOut += v.exterior * p.heightMm;
    out.courtyardOut += v.courtyard * p.heightMm;
    out.exteriorIn += v.exterior * k * H;
    out.courtyardIn += v.courtyard * k * H;
    out.sharedIn += v.shared * k * H;
    out.unconditionedIn += v.unconditioned * k * H;
    for (const key of ['shared', 'unconditioned', 'courtyard', 'exterior'] as const) insideOf[s][key] = v[key] * k * H;
    exteriorLenMm += v.exterior;
    courtyardLenMm += v.courtyard;
  }

  // openings: passages come off the shared class of their neighbour, the rest off the exterior or courtyard
  const nb = p.neighbours.map((n) => n.c);
  const cond = new Map(p.neighbours.map((n) => [n.c.id, n.conditioned]));
  for (const o of p.openings) {
    const inA = o.widthMm * Math.min(o.heightMm, H);
    const other = openingNeighbour(o, p.c, nb, TOUCH_TOL);
    if (other) {
      const at = facing.get(other.id);
      if (at) insideOf[at][cond.get(other.id) ? 'shared' : 'unconditioned'] -= inA;
      if (cond.get(other.id)) out.sharedIn -= inA;
      else out.unconditionedIn -= inA;
      continue;
    }
    const pl = openingPlacement(o, p.c);
    let yard = false;
    if (pl && p.courtyardRuns?.length) {
      const vertical = Math.abs(pl.normal.x) > Math.abs(pl.normal.y);
      const line = vertical ? pl.a.x : pl.a.y;
      const lo = vertical ? Math.min(pl.a.y, pl.b.y) : Math.min(pl.a.x, pl.b.x);
      const hi = vertical ? Math.max(pl.a.y, pl.b.y) : Math.max(pl.a.x, pl.b.x);
      yard = p.courtyardRuns.some((r) => r.faces === 'courtyard' && (r.axis === 'x') === vertical && Math.abs(r.at - line) <= TOUCH_TOL + 1 && Math.min(hi, r.to) - Math.max(lo, r.from) >= (hi - lo) / 2);
    }
    if (pl) insideOf[Math.abs(pl.normal.x) > Math.abs(pl.normal.y) ? sideOf('x', pl.a.x) : sideOf('y', pl.a.y)][yard ? 'courtyard' : 'exterior'] -= inA;
    if (yard) {
      out.courtyardOut -= o.widthMm * o.heightMm;
      out.courtyardIn -= inA;
    } else {
      out.exteriorOut -= o.widthMm * o.heightMm;
      out.exteriorIn -= inA;
    }
  }
  for (const [id, a] of p.removedMm2 ?? []) {
    const at = facing.get(id);
    if (at) insideOf[at][cond.get(id) === false ? 'unconditioned' : 'shared'] -= a;
    if (cond.get(id) === false) out.unconditionedIn -= a;
    else out.sharedIn -= a;
  }
  for (const k of Object.keys(out) as (keyof typeof out)[]) out[k] = Math.max(0, out[k]);

  for (const s of SIDES) for (const k of ['shared', 'unconditioned', 'courtyard', 'exterior'] as const) insideOf[s][k] = Math.max(0, insideOf[s][k]);

  const A = spanX * spanY;
  const inArea = p.interior.L * p.interior.W;
  const roofOut = Math.max(0, A - p.coveredAboveMm2);
  const floorOut = Math.max(0, A - p.onBelowMm2);
  const roofIn = A > 0 ? (inArea * roofOut) / A : 0;
  const floorIn = A > 0 ? (inArea * floorOut) / A : 0;
  return {
    ...out,
    roofOut,
    roofIn,
    ceilingSharedIn: Math.max(0, inArea - roofIn),
    floorOut,
    floorIn,
    floorSharedIn: Math.max(0, inArea - floorIn),
    exteriorLenMm,
    courtyardLenMm,
    sides,
    insideOf,
  };
}
