/**
 * Other widths for the courtyard of a home that is drawn already (space-planning directive 2026-12-28, section 12).
 * The wings between the two long rows slide along them, with everything in and on them. The containers stay the same,
 * so a narrower courtyard makes the home take up less ground and gives no floor indoors: that is said, not assumed.
 * Every width is checked in full, and one that causes a new problem is not offered. Nothing here changes the design.
 */
import { withContents, moveRecipe } from '@contain3r/editor-core';
import { inText, OPENING_DEFS, OUTDOOR_DEFS, containerLabel, formatLength, type ContainerEntity, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, envelope, intersectionArea, openingHost, openingPlacement, sharedFace, unionRect, type Rect } from '@contain3r/geometry';
import { keepTags } from './add-container.js';
import { costDifference } from './check.js';
import { follow, newProblems } from './correct.js';
import { designFacts, type Facts } from './facts.js';
import { findings, type Finding } from './findings.js';

export const COURTYARD_NOTICE = 'The wings slide along the rows they stand between, with all that is in them. The containers stay the same, so a narrower courtyard gives no more floor indoors: the home takes up less ground, and the rooms on the courtyard get less light and look at each other from nearer. Openings and steel that move are for an engineer to confirm.';
export const COURTYARD_SIZES = { now: 'As it is', compact: 'Compact: the narrowest that works', balanced: 'Balanced: between the two', wide: 'The widest these rows allow', own: 'The width you entered' } as const;
export type CourtyardSizeId = keyof typeof COURTYARD_SIZES;
export interface CourtyardSize {
  id: CourtyardSizeId;
  label: string;
  widthMm: number;
  /** the design with it, for a trial; null for the design as it is, and when it does not work */
  next: Design | null;
  /** why it does not work */
  why: string | null;
  courtyardMm2: number;
  /** ground under the containers and in the courtyard */
  groundMm2: number;
  /** null when not worked out */
  floorMm2: number | null;
  cents: { is: number; low: number; high: number } | null;
  without: string[];
  /** what moves, and how far */
  moves: string[];
}
export interface CourtyardSizes {
  depthMm: number;
  /** whole feet that can be asked for */
  leastFt: number;
  mostFt: number;
  sizes: CourtyardSize[];
}

const FT = 304.8;
/** below 8 ft it is a passage and no courtyard: a planning value of this program */
const LEAST_FT = 8;
const TOL_MM = 5;
/** paving narrower than this is not worth keeping */
const SLAB_MM = 900;
type Axis = 'x' | 'y';
const across = (r: Rect, a: Axis): [number, number] => (a === 'x' ? [r.minX, r.maxX] : [r.minY, r.maxY]);
const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const within = (r: Rect, q: Rect, m = TOL_MM) => r.minX >= q.minX - m && r.maxX <= q.maxX + m && r.minY >= q.minY - m && r.maxY <= q.maxY + m;
const boxes = (d: Design) => Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container');
const span = (r: Rect, a: Axis, from: number, to: number): Rect => (a === 'x' ? { ...r, minX: from, maxX: to } : { ...r, minY: from, maxY: to });

interface Yard {
  r: Rect;
  axis: Axis;
  /** the wing on the low and on the high side: its containers on every floor, and the ground they cover */
  wings: [Wing, Wing];
}
interface Wing {
  all: ContainerEntity[];
  r: Rect;
}
/** The containers on one side of the courtyard that stand between its rows, and those on top of them; null when they cannot slide. */
function wing(d: Design, yard: Rect, a: Axis, high: boolean): Wing | null {
  const other: Axis = a === 'x' ? 'y' : 'x';
  const ground = boxes(d).filter((c) => c.levelId === d.levels[0]!.id);
  const [lo, hi] = across(yard, other);
  const between = (c: ContainerEntity) => { const [p, q] = across(containerRect(c), other); return p >= lo - TOL_MM && q <= hi + TOL_MM; };
  const side = (c: ContainerEntity) => { const [p, q] = across(containerRect(c), a); return high ? p >= across(yard, a)[1] - TOL_MM : q <= across(yard, a)[0] + TOL_MM; };
  const mine = ground.filter((c) => between(c) && side(c));
  const first = mine.filter((c) => Math.abs((high ? across(containerRect(c), a)[0] : across(containerRect(c), a)[1]) - across(yard, a)[high ? 1 : 0]) <= TOL_MM);
  // the whole side of the courtyard is wing: otherwise a row would have to move with it
  if (Math.abs(first.reduce((n, c) => { const [p, q] = across(containerRect(c), other); return n + q - p; }, 0) - (hi - lo)) > TOL_MM) return null;
  const group = [...first];
  for (const c of group) for (const o of mine) if (!group.includes(o) && sharedFace(containerRect(c), containerRect(o))) group.push(o);
  const r = unionRect(group.map(containerRect))!;
  const above = boxes(d).filter((c) => c.levelId !== d.levels[0]!.id && intersectionArea(containerRect(c), r) > 1000);
  return above.every((c) => within(containerRect(c), r)) ? { all: [...group, ...above], r } : null;
}
/** The first courtyard that is closed, a rectangle, and has a wing on two sides that can slide. */
function yardOf(d: Design): Yard | null {
  if (!d.levels[0]) return null;
  for (const y of envelope(d, d.levels[0].id).courtyards) {
    if (!y.bounds || Math.abs(size(y.bounds) - y.areaMm2) > 1e4) continue;
    for (const axis of ['x', 'y'] as const) {
      const [low, high] = [wing(d, y.bounds, axis, false), wing(d, y.bounds, axis, true)];
      if (low && high) return { r: y.bounds, axis, wings: [low, high] };
    }
  }
  return null;
}
const nameOf = (e: OutdoorEntity) => inText(OUTDOOR_DEFS[e.type].label);
const flat = (e: OutdoorEntity) => e.type === 'deck' || e.type === 'patio';

/** Doors that open into the courtyard. */
const doorsTo = (f: Facts, yard: Rect): number => f.rooms.reduce((n, r) => n + r.openings.filter((o) => o.passage && o.outside && o.beyond && r.room.levelId === f.d.levels[0]!.id && containsPt(yard, o.beyond)).length, 0);

/** The design with the low wing moved by `a` and the high one by `b` mm, along the axis; or why it cannot be. */
function slid(d: Design, f: Facts, y: Yard, a: number, b: number): { next: Design } | { why: string } {
  const yard = span(y.r, y.axis, across(y.r, y.axis)[0] + a, across(y.r, y.axis)[1] + b);
  const next = structuredClone(d) as Design;
  for (const [n, by] of [a, b].entries()) {
    if (!by) continue;
    const w = y.wings[n]!;
    const go = new Set(withContents(d, w.all.map((c) => c.id)));
    const fixed = Object.values(d.entities).find((e) => e.locked && ((e.kind === 'container' && go.has(e.id)) || (e.kind !== 'container' && e.kind !== 'join' && entityRect(d, e) && within(entityRect(d, e)!, w.r))));
    if (fixed) return { why: 'Something in the wing that would slide is locked.' };
    const rest = boxes(d).filter((c) => !go.has(c.id));
    for (const e of Object.values(d.entities)) {
      if (e.kind !== 'outdoor' || go.has(e.id) || e.type === 'stairsInterior') continue;
      const r = entityRect(d, e)!;
      if (intersectionArea(r, y.r) > 1000 && within(r, y.r, 50)) continue;
      const near = { minX: w.r.minX - 50, maxX: w.r.maxX + 50, minY: w.r.minY - 50, maxY: w.r.maxY + 50 };
      if (intersectionArea(r, near) <= 0) continue;
      // steps, a deck or a roof of the wing alone goes with it
      if (rest.some((c) => intersectionArea(r, containerRect(c)) > 1000 || sharedFace(r, containerRect(c)))) return { why: `The ${nameOf(e)} lies along the wing and along what stays.` };
      if (e.locked) return { why: `The ${nameOf(e)} at the wing is locked.` };
      go.add(e.id);
    }
    moveRecipe([...go], y.axis === 'x' ? by : 0, y.axis === 'y' ? by : 0)(next as never);
    // the wing keeps the whole of its contact with the rows it stands between
    for (const c of w.all) for (const o of rest) {
      if (o.levelId !== c.levelId) continue;
      const was = sharedFace(containerRect(c), containerRect(o))?.length ?? 0;
      if (was && (sharedFace(containerRect(next.entities[c.id] as ContainerEntity), containerRect(o))?.length ?? 0) < was - TOL_MM) return { why: 'A wing would stand past the end of the row it is joined to.' };
    }
  }
  // what stands in the courtyard: paving over its whole width follows it, all else has to be clear of the wings
  for (const e of Object.values(d.entities)) {
    if (e.kind !== 'outdoor' || e.type === 'stairsInterior' || e.levelId !== d.levels[0]!.id) continue;
    const r = entityRect(d, e)!;
    if (!within(r, y.r, 50)) continue;
    const [p, q] = across(r, y.axis);
    const [from, to] = across(y.r, y.axis);
    const [lo, hi] = across(yard, y.axis);
    const to2: [number, number] = flat(e) ? [p <= from + 50 ? lo : Math.max(p, lo), q >= to - 50 ? hi : Math.min(q, hi)] : [p, q];
    if (!flat(e)) {
      if (p < lo - TOL_MM || q > hi + TOL_MM) return { why: `The ${nameOf(e)} in the courtyard would be built over.` };
      continue;
    }
    if (to2[0] === p && to2[1] === q) continue;
    if (e.locked) return { why: `The ${nameOf(e)} in the courtyard is locked.` };
    if (to2[1] - to2[0] < SLAB_MM) return { why: `Nothing would be left of the ${nameOf(e)} in the courtyard.` };
    const o = next.entities[e.id] as OutdoorEntity;
    const wide = Math.round(to2[1] - to2[0]);
    if (y.axis === 'x') o.cx = (to2[0] + to2[1]) / 2;
    else o.cy = (to2[0] + to2[1]) / 2;
    if ((y.axis === 'x') === (e.rot % 180 === 0)) o.widthMm = wide;
    else o.depthMm = wide;
  }
  // a window or door of a row that a wing covers, if only in part: before the wing came it was clear of it
  const covered = (g: Design) => new Set(Object.values(g.entities).flatMap((e) => {
    if (e.kind !== 'opening' || !e.hostId || g.entities[e.hostId]?.kind !== 'container') return [];
    const p = openingPlacement(e, openingHost(g, e));
    if (!p) return [];
    const line = unionRect([{ minX: p.a.x, maxX: p.a.x, minY: p.a.y, maxY: p.a.y }, { minX: p.b.x, maxX: p.b.x, minY: p.b.y, maxY: p.b.y }])!;
    return boxes(g).some((c) => c.id !== e.hostId && c.levelId === e.levelId && intersectionArea({ minX: line.minX - 50, maxX: line.maxX + 50, minY: line.minY - 50, maxY: line.maxY + 50 }, containerRect(c)) > 50 * 80) ? [e.id] : [];
  }));
  const was = covered(d);
  const lost = [...covered(next)].find((id) => !was.has(id));
  if (lost) {
    const o = next.entities[lost]!;
    return { why: `A wing would cover ${o.kind === 'opening' && OPENING_DEFS[o.type].kind === 'door' ? 'a door' : 'a window'} of the row it stands against.` };
  }
  const out = follow(d, keepTags(d, f, next));
  if (doorsTo(f, y.r) && !doorsTo(designFacts(out), yard)) return { why: 'No door would lead into the courtyard any more.' };
  return { next: out };
}

/** The courtyard in several widths; null when there is none whose wings can slide. */
export function* sizingCourtyard(d: Design, wishFt: number | null = null): Generator<string, CourtyardSizes | null> {
  yield 'the courtyard';
  const y = yardOf(d);
  if (!y) return null;
  const f = designFacts(d);
  const base = findings(d);
  const [lo, hi] = across(y.r, y.axis);
  // containers are drawn to a millimetre or two of whole feet
  const nowFt = Math.abs((hi - lo) / FT - Math.round((hi - lo) / FT)) < 0.02 ? Math.round((hi - lo) / FT) : (hi - lo) / FT;
  const len = (mm: number) => formatLength(Math.round(mm), d.units);
  const footprint = envelope(d, d.levels[0]!.id).grossMm2;
  const deep = size(y.r) / (hi - lo);
  type Tried = { next: Design; moves: string[] } | { why: string };
  const kept = new Map<number, Tried>();
  const at = (ft: number): Tried => {
    const known = kept.get(ft);
    if (known) return known;
    const less = (nowFt - ft) * FT;
    let why = '';
    // one wing alone first: less is moved
    for (const part of [1, 0, 0.5, 0.25, 0.75]) {
      const [a, b] = [Math.round(less * part), Math.round(less * part) - Math.round(less)];
      const r = slid(d, f, y, a, b);
      if ('why' in r) {
        why ||= r.why;
        continue;
      }
      const worse: Finding[] = newProblems(base, findings(r.next));
      if (worse.length) {
        why ||= worse[0]!.text;
        continue;
      }
      const moves = [a, b].flatMap((by, n) => (by ? [`${y.wings[n]!.all.map((c) => c.label ?? containerLabel(c)).join(' and ')}: ${len(Math.abs(by))} ${(n === 0) === by > 0 ? 'inwards' : 'outwards'}`] : []));
      const ok = { next: r.next, moves };
      kept.set(ft, ok);
      return ok;
    }
    const none = { why };
    kept.set(ft, none);
    return none;
  };
  const row = (id: CourtyardSizeId, ft: number): CourtyardSize => {
    const widthMm = Math.round(ft * FT);
    const here = { id, label: COURTYARD_SIZES[id], widthMm, courtyardMm2: deep * widthMm, groundMm2: footprint + deep * widthMm };
    if (Math.abs(ft - nowFt) < 0.01) return { ...here, next: null, why: null, floorMm2: 0, cents: { is: 0, low: 0, high: 0 }, without: [], moves: [] };
    const t = at(ft);
    if ('why' in t) return { ...here, next: null, why: t.why, floorMm2: null, cents: null, without: [], moves: [] };
    const c = costDifference(d, t.next);
    return { ...here, next: t.next, why: null, floorMm2: c.floorMm2, cents: { is: c.cents, low: c.lowCents, high: c.highCents }, without: c.without, moves: t.moves };
  };
  const works = (ft: number) => 'next' in at(ft);
  const sizes = [row('now', nowFt)];
  const least = Math.min(LEAST_FT, Math.floor(nowFt));
  let most = Math.floor(nowFt);
  for (let ft = most + 1; ft <= most + 40; ft++) {
    const r = slid(d, f, y, (nowFt - ft) * FT, 0);
    const q = 'why' in r ? slid(d, f, y, 0, (ft - nowFt) * FT) : r;
    if ('why' in q) break;
    most = ft;
  }
  let compact: number | null = null;
  for (let ft = LEAST_FT; ft < nowFt - 0.5 && compact === null; ft++) {
    yield `a courtyard ${len(ft * FT)} wide`;
    if (works(ft)) compact = ft;
  }
  if (compact !== null) {
    sizes.push(row('compact', compact));
    const mid = Math.round((compact + nowFt) / 2);
    // the nearest to the middle, never one of the two
    for (const ft of [0, 1, -1, 2, -2, 3, -3].map((n) => mid + n)) {
      if (ft <= compact || ft >= nowFt - 0.5) continue;
      yield `a courtyard ${len(ft * FT)} wide`;
      if (!works(ft)) continue;
      sizes.push(row('balanced', ft));
      break;
    }
  }
  for (let ft = most; ft > nowFt + 0.5; ft--) {
    yield `a courtyard ${len(ft * FT)} wide`;
    if (!works(ft)) continue;
    sizes.push(row('wide', ft));
    break;
  }
  if (wishFt !== null && Number.isFinite(wishFt)) {
    const ft = Math.min(Math.max(Math.round(wishFt), least), most);
    yield `a courtyard ${len(ft * FT)} wide`;
    sizes.push(row('own', ft));
  }
  return { depthMm: Math.round(deep), leastFt: least, mostFt: most, sizes };
}
