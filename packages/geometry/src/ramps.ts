/**
 * Ramps of one or more runs (directive R2 2026-12-27, section 26): which run follows which over a landing, and
 * how high each stands, as a share of the whole climb. A landing between two runs is a deck that one run comes up
 * to and the next one starts from. Worked out from the drawing each time, never stored.
 */
import { stairUp, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { entityRect, type Rect } from './footprint.js';

export type Dir = { x: number; y: number };
/** a rectangle from the edge of another in a direction, `long` that way and `wide` across, its middle at `mid` across */
export function ahead(edge: number, dir: Dir, mid: number, long: number, wide: number): Rect {
  const [a, b] = [edge, edge + (dir.x + dir.y) * long].sort((p, q) => p - q) as [number, number];
  return dir.x ? { minX: a, maxX: b, minY: mid - wide / 2, maxY: mid + wide / 2 } : { minX: mid - wide / 2, maxX: mid + wide / 2, minY: a, maxY: b };
}
export const edgeOf = (r: Rect, dir: Dir) => (dir.x > 0 ? r.maxX : dir.x < 0 ? r.minX : dir.y > 0 ? r.maxY : r.minY);
export const midOf = (r: Rect, dir: Dir) => (dir.x ? (r.minY + r.maxY) / 2 : (r.minX + r.maxX) / 2);
export const across = (r: Rect, dir: Dir): [number, number] => (dir.x ? [r.minY, r.maxY] : [r.minX, r.maxX]);
export const meet = (a: Rect, b: Rect) => Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 5 && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 5;
export const back = (u: Dir): Dir => ({ x: -u.x || 0, y: -u.y || 0 });

export interface RampRun {
  e: OutdoorEntity;
  rect: Rect;
  up: Dir;
  /** the deck or porch its top comes up to, over its whole width */
  top: OutdoorEntity | null;
  /** share of the climb at its foot and at its top */
  from: number;
  to: number;
}
export interface RampRuns {
  /** the runs of each ramp, the highest first */
  ramps: RampRun[][];
  /** landings between two runs, by how much of the climb they stand at */
  landings: Map<string, number>;
}

/** The ramps on the ground, run by run. */
export function rampRuns(d: Pick<Design, 'entities' | 'levels'>): RampRuns {
  const ground = d.levels[0]?.id;
  const out: RampRuns = { ramps: [], landings: new Map() };
  const all: RampRun[] = [];
  const decks: { e: OutdoorEntity; rect: Rect }[] = [];
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind !== 'outdoor' || e.levelId !== ground) continue;
    if (e.type === 'ramp') all.push({ e, rect: entityRect(d, e)!, up: stairUp(e.rot), top: null, from: 0, to: 1 });
    else if (e.type === 'deck' || e.type === 'porch') decks.push({ e, rect: entityRect(d, e)! });
  }
  if (!all.length) return out;
  all.sort((a, b) => a.e.id.localeCompare(b.e.id));
  /** the deck that lies against an edge of a ramp, over its whole width; the longest of several */
  const at = (r: RampRun, dir: Dir) => {
    const [lo, hi] = across(r.rect, dir);
    const edge = edgeOf(r.rect, dir);
    return decks
      .filter((q) => { const [a, b] = across(q.rect, dir); return a <= lo + 20 && b >= hi - 20 && meet(q.rect, ahead(edge, dir, midOf(r.rect, dir), 60, hi - lo)); })
      .sort((p, q) => Math.abs(edgeOf(q.rect, dir) - edge) - Math.abs(edgeOf(p.rect, dir) - edge) || p.e.id.localeCompare(q.e.id))[0]?.e ?? null;
  };
  const starts = new Map<string, RampRun[]>();
  const foot = new Map<RampRun, string | null>();
  for (const r of all) {
    r.top = at(r, r.up);
    const f = at(r, back(r.up))?.id ?? null;
    foot.set(r, f);
    if (f) starts.set(f, [...(starts.get(f) ?? []), r]);
  }
  const used = new Set<RampRun>();
  const follow = (first: RampRun) => {
    const runs = [first];
    used.add(first);
    for (let r: RampRun | undefined = first; r; ) {
      const f: string | null = foot.get(r)!;
      const next: RampRun | undefined = f ? all.find((q) => !used.has(q) && q.top?.id === f) : undefined;
      if (next) {
        used.add(next);
        runs.push(next);
      }
      r = next;
    }
    const whole = runs.reduce((s, r) => s + r.e.depthMm, 0) || 1;
    let to = 1;
    for (const [i, r] of runs.entries()) {
      if (i) out.landings.set(r.top!.id, to);
      [r.to, r.from] = [to, i === runs.length - 1 ? 0 : to - r.e.depthMm / whole];
      to = r.from;
    }
    out.ramps.push(runs);
  };
  // from the top: a run whose top is not the start of another; what goes round in a ring comes last
  for (const r of all) if (!used.has(r) && !(r.top && starts.has(r.top.id))) follow(r);
  for (const r of all) if (!used.has(r)) follow(r);
  return out;
}
