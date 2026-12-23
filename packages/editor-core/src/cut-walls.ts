/**
 * Cutting a section out of any existing wall (owner request 2026-12-23: "make sure we can remove
 * existing walls (like cut out sections)"). One command for every wall:
 *
 * - an interior wall loses the section, floor to ceiling, and becomes two walls (or goes);
 * - a container wall shared with a touching container loses it through both steel walls (a wall
 *   removal, `join`), merged with removals it touches;
 * - any other container wall gets a cut-out: an opening with nothing in it.
 *
 * Doors, windows and wall-mounted devices in the section go with it; an opening it would cut
 * through part of is refused. Corner posts are never cut. Steel cuts stay preliminary engineering.
 */
import type { Draft } from 'immer';
import { deviceDef, hostSideLengthMm, newId, type ContainerEntity, type Design, type JoinEntity, type OpeningEntity, type Side, type WallEntity } from '@contain3r/model/v4';
import { containerRect, containerSides, interiorHeightMm, interiorRect, joinCut, openingPlacement, sharedFace } from '@contain3r/geometry';
import { reclampOpenings } from './commands.js';
import { CommandError, type Mutation } from './store.js';

/** the shortest section cut, and the shortest piece of interior wall left standing, mm */
export const MIN_CUT_MM = 150;
/** how far from a wall's line a device still hangs on it, beyond half its thickness, mm */
const ON_WALL_MM = 170;

export interface CutSection {
  hostId: string;
  /** the side of a container (as openings use it); any for an interior wall */
  side: Side;
  /** along the wall from its start, mm, in either order */
  fromMm: number;
  toMm: number;
}
export interface CutResult {
  widthMm: number;
  openings: number;
  devices: number;
  /** through steel: needs an engineer */
  steel: boolean;
}

type D = Draft<Design>;
type Line = { x: number; y: number; dx: number; dy: number };

export function cutWallSection(s: CutSection, out: Partial<CutResult> = {}): Mutation {
  return {
    label: 'Cut out a section of wall',
    recipe: (d) => {
      const host = d.entities[s.hostId];
      if (host?.kind !== 'wall' && host?.kind !== 'container') throw new CommandError('choose a wall to cut');
      if (host.locked) throw new CommandError('this wall is locked');
      const lo = Math.min(s.fromMm, s.toMm);
      const hi = Math.max(s.fromMm, s.toMm);
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) throw new CommandError('choose where to cut');
      Object.assign(out, { widthMm: 0, openings: 0, devices: 0, steel: host.kind === 'container' });
      if (host.kind === 'wall') cutInterior(d, host, lo, hi, out as CutResult);
      else cutContainer(d, host, s.side, lo, hi, out as CutResult);
    },
  };
}

const openingsOn = (d: D, hostId: string, side?: Side) => Object.values(d.entities).filter((e): e is Draft<OpeningEntity & { hostId: string; offsetMm: number; side: Side }> => e.kind === 'opening' && e.hostId === hostId && (side === undefined || e.side === side));

/** Removes the doors and windows inside a section; refuses one the cut would run through. */
function clearOpenings(d: D, list: { id: string; from: number; to: number }[], lo: number, hi: number, r: CutResult) {
  for (const o of list) {
    if (Math.min(o.to, hi) - Math.max(o.from, lo) <= 1) continue;
    if (o.from < lo - 1 || o.to > hi + 1) throw new CommandError('a door or window is partly in that section: cut past it, or stop short of it');
    delete d.entities[o.id];
    r.openings++;
  }
}

/** Removes the wall-mounted devices that hung on the section. */
function clearDevices(d: D, levelId: string, l: Line, lo: number, hi: number, reach: number, r: CutResult) {
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'device' || e.levelId !== levelId || deviceDef(e.type).mount !== 'wall') continue;
    const t = (e.cx - l.x) * l.dx + (e.cy - l.y) * l.dy;
    const n = Math.abs((e.cx - l.x) * l.dy - (e.cy - l.y) * l.dx);
    if (t < lo || t > hi || n > reach) continue;
    delete d.entities[e.id];
    r.devices++;
  }
}

function cutInterior(d: D, w: Draft<WallEntity>, lo: number, hi: number, r: CutResult) {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  // no stubs: what would be left shorter than a stud bay's edge goes too
  const from = lo < MIN_CUT_MM ? 0 : lo;
  const to = hi > len - MIN_CUT_MM ? len : Math.min(hi, len);
  if (to - from < MIN_CUT_MM) throw new CommandError('drag a longer section of the wall');
  const l: Line = { x: w.x1, y: w.y1, dx: (w.x2 - w.x1) / len, dy: (w.y2 - w.y1) / len };
  const ops = openingsOn(d, w.id);
  clearOpenings(d, ops.map((o) => ({ id: o.id, from: o.offsetMm - o.widthMm / 2, to: o.offsetMm + o.widthMm / 2 })), from, to, r);
  clearDevices(d, w.levelId, l, from, to, w.thicknessMm / 2 + ON_WALL_MM, r);
  r.widthMm = to - from;
  const at = (t: number) => ({ x: w.x1 + l.dx * t, y: w.y1 + l.dy * t });
  if (from === 0 && to === len) {
    delete d.entities[w.id];
    return;
  }
  if (from === 0) {
    const p = at(to);
    for (const o of openingsOn(d, w.id)) o.offsetMm -= to;
    Object.assign(w, { x1: p.x, y1: p.y });
    return;
  }
  const end = { x2: w.x2, y2: w.y2 };
  const a = at(from);
  const b = at(to);
  if (to < len) {
    const id = newId();
    d.entities[id] = { ...(JSON.parse(JSON.stringify(w)) as WallEntity), id, x1: b.x, y1: b.y, ...end };
    for (const o of openingsOn(d, w.id))
      if (o.offsetMm > from) {
        o.hostId = id;
        o.offsetMm -= to;
      }
  }
  Object.assign(w, { x2: a.x, y2: a.y });
  reclampOpenings(d, w.id);
}

function cutContainer(d: D, c: Draft<ContainerEntity>, side: Side, lo0: number, hi0: number, r: CutResult) {
  const s = containerSides(c).find((x) => x.side === side);
  if (!s) throw new CommandError('choose a side of the container');
  const l: Line = { x: s.a.x, y: s.a.y, dx: (s.b.x - s.a.x) / s.length, dy: (s.b.y - s.a.y) / s.length };
  const alongX = Math.abs(l.dx) > 0.5;
  // plan positions along the wall, between the corner posts
  const ir = interiorRect(c);
  const [min, max] = alongX ? [ir.minX, ir.maxX] : [ir.minY, ir.maxY];
  const start = alongX ? l.x : l.y;
  const sign = alongX ? Math.sign(l.dx) : Math.sign(l.dy);
  const plan = [start + sign * lo0, start + sign * hi0].sort((p, q) => p - q) as [number, number];
  const lo = Math.max(min, plan[0]);
  const hi = Math.min(max, plan[1]);
  if (hi - lo < MIN_CUT_MM) throw new CommandError('drag a longer section of the wall, between its corner posts');
  const toSide = (p: number) => (p - start) * sign;
  const at = alongX ? l.y : l.x;
  const head = interiorHeightMm(c);

  // the parts shared with touching containers: through both walls
  const taken: [number, number][] = [];
  let removed = false;
  for (const n of Object.values(d.entities)) {
    if (n.kind !== 'container' || n.id === c.id || n.levelId !== c.levelId) continue;
    const f = sharedFace(containerRect(c), containerRect(n));
    if (!f || (f.axis === 'y') !== alongX || Math.abs(f.at - at) > 5) continue;
    const ni = interiorRect(n);
    const [nlo, nhi] = alongX ? [ni.minX, ni.maxX] : [ni.minY, ni.maxY];
    taken.push([f.from, f.to]);
    let a = Math.max(lo, f.from, nlo);
    let b = Math.min(hi, f.to, nhi);
    if (b - a < MIN_CUT_MM) continue;
    const joins = Object.values(d.entities).filter((j): j is Draft<JoinEntity> => j.kind === 'join' && ((j.a === c.id && j.b === n.id) || (j.a === n.id && j.b === c.id)));
    if (joins.some((j) => !j.removal)) throw new CommandError('this shared wall is already removed');
    if (n.locked) throw new CommandError('the container on the other side is locked');
    const headMm = Math.min(head, interiorHeightMm(n));
    // removals it touches become part of this one
    for (const j of joins) {
      const cut = joinCut(d.entities[j.a] as ContainerEntity, d.entities[j.b] as ContainerEntity, j);
      if (!cut || cut.to < a - 1 || cut.from > b + 1) continue;
      a = Math.min(a, cut.from);
      b = Math.max(b, cut.to);
      delete d.entities[j.id];
    }
    for (const h of [c, n]) clearOpenings(d, spansOn(d, h, alongX, f.at), a, b, r);
    const id = newId();
    d.entities[id] = { id, levelId: c.levelId, kind: 'join', a: c.id, b: n.id, status: 'preliminary-engineering', removal: { offsetMm: a - f.from, widthMm: b - a, sillMm: 0, headMm } };
    r.widthMm += b - a;
    removed = true;
  }

  // what is left faces outdoors: cut-outs
  taken.sort((p, q) => p[0] - q[0]);
  const free: [number, number][] = [];
  let from = lo;
  for (const [a, b] of taken) {
    if (a > from) free.push([from, Math.min(a, hi)]);
    from = Math.max(from, b);
  }
  if (hi > from) free.push([from, hi]);
  for (const span of free) {
    let [a, b] = span;
    if (b - a < MIN_CUT_MM) continue;
    // a cut-out it touches grows
    for (const o of openingsOn(d, c.id, side)) {
      if (o.type !== 'cutout' || o.sillMm > 1) continue;
      const m = start + sign * o.offsetMm;
      if (m + o.widthMm / 2 < a - 1 || m - o.widthMm / 2 > b + 1) continue;
      a = Math.min(a, m - o.widthMm / 2);
      b = Math.max(b, m + o.widthMm / 2);
      delete d.entities[o.id];
    }
    clearOpenings(d, spansOn(d, c, alongX, at), a, b, r);
    const id = newId();
    const width = Math.min(b - a, hostSideLengthMm(c, side));
    d.entities[id] = { id, levelId: c.levelId, kind: 'opening', type: 'cutout', hostId: c.id, side, offsetMm: toSide((a + b) / 2), widthMm: width, heightMm: head, sillMm: 0 };
    r.widthMm += b - a;
    removed = true;
  }
  if (!removed) throw new CommandError('drag a longer section of the wall, between its corner posts');
  clearDevices(d, c.levelId, { ...l, x: alongX ? 0 : at, y: alongX ? at : 0, dx: alongX ? 1 : 0, dy: alongX ? 0 : 1 }, lo, hi, ON_WALL_MM + 80, r);
}

/** the openings in a container's wall on a plan line, as spans along it */
function spansOn(d: D, c: Draft<ContainerEntity>, alongX: boolean, at: number) {
  return openingsOn(d, c.id).flatMap((o) => {
    const p = openingPlacement(o as OpeningEntity, c as ContainerEntity);
    if (!p || Math.abs(p.dir.x) > 0.5 !== alongX || Math.abs((alongX ? p.center.y : p.center.x) - at) > 200) return [];
    const m = alongX ? p.center.x : p.center.y;
    return [{ id: o.id, from: m - o.widthMm / 2, to: m + o.widthMm / 2 }];
  });
}
