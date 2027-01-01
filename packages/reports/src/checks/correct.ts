/**
 * Corrections (directive 2026-12-27, phases 1–3, 8, 23): for one finding, whole designs in which it is gone.
 *
 * Every proposal is made on a copy, then checked again in full: it is offered only when the finding is
 * really gone, nothing new is wrong and no clearance got worse. Locked items never move, what a person
 * placed is never deleted, and nothing is changed until the caller applies the design. Pure and
 * deterministic: the same design and preference always give the same proposals in the same order.
 */
import { roomParts } from './blocked.js';
import { closedOff } from './new-wall.js';
import { connectionsBetween, type Connections } from './connect.js';
import { SMALL_BATH, bathroomPlace } from './bathroom-place.js';
import { CLOSETS, floorLinks, floorParts, floorWalks, walkOnFloor } from './floor-parts.js';
import { newBathrooms } from './new-bathroom.js';
import { TOILET_FAR_MM, WORKTOP_MM, WORKTOP_SMALL_MM } from './livability.js';
import { arrangeBedroom, placer, resettled } from '../space/arrange.js';
import { countChanges, homeCounts, lockedChanges } from './counts.js';
import { roomsIndoors } from './plan.js';
import { wallMoves } from './move-wall.js';
import { RAMP, RUNS_MOST, floorAboveGround, longer, rampPlaces, ramps } from './ramps.js';
import { offTheWalls } from './off-walls.js';
import { closedGaps, broughtIn, closingLines, elsewhereInRoom, facingSeat, missingAppliance, twinInstead, type Way } from './missing-parts.js';
import { steelImpact } from './steel.js';
import { wallCuts } from './structure.js';
import {
  UNDER_WINDOW,
  frontSize,
  placementProblems,
  FURNITURE_DEFS,
  OPENING_DEFS,
  containerLabel,
  deviceDef,
  formatArea, formatLength,
  furnitureFront,
  accessLimits,
  withinReach,
  inFrontOf,
  openingFrame,
  resolveDoor,
  type ContainerEntity,
  type Design,
  type DeviceEntity,
  type Entity,
  type FurnitureEntity,
  type HostedOpening,
  type JoinEntity,
  type Rotation,
} from '@contain3r/model/v4';
import { clearThrough } from './accessible.js';
import { ELBOW_MM } from './body.js';
import { containerRect, containsPt, entityRect, facing, runPoint, runsClearOfPockets, expand, furnitureRect, hostSpan, intersectionArea, joinCut, openingHost, openingPlacement, unionRect, wallObstacle, type Pt, type Rect } from '@contain3r/geometry';
import { SIDES, hvacPlan, swingRect, zonesOf, placeTest, roomOf, withElectrical, withHvac, plumbingPlan } from '@contain3r/engine';
import { withContents } from '@contain3r/editor-core';
import { designFacts, noStanding, standingPlaces, type Facts, type RoomFacts } from './facts.js';
import { canCorrect, CUT_WALL, findings, fixtureLimits, type Finding, type FindingOptions } from './findings.js';

export const CORRECTION_PREFERENCES = {
  balanced: 'Balanced',
  minimal: 'Minimal changes',
  layout: 'Preserve current layout',
  cost: 'Lowest estimated cost',
  space: 'Maximum usable space',
  structure: 'Minimize structural changes',
  access: 'Maximize accessibility',
} as const;
export type CorrectionPreference = keyof typeof CORRECTION_PREFERENCES;

/** how a preference weighs one way against another; distances in mm */
interface Weights {
  /** added to a toilet's planned clearances: room for building tolerances, never part of the rule */
  marginMm: number;
  turn: number;
  /** each more item moved */
  item: number;
  /** a smaller fixture or door of another kind in place of the one drawn */
  swap: number;
  /** a steel wall cut somewhere else */
  steel: number;
  /** each awkward neighbour: right in front of another fixture, or in the way in from a door, though the limits hold */
  awkward: number;
  /** may an item go to another wall */
  otherWall: boolean;
}
const WEIGHTS: Readonly<Record<CorrectionPreference, Weights>> = {
  balanced: { marginMm: 13, turn: 600, item: 300, swap: 2500, steel: 800, awkward: 1500, otherWall: true },
  minimal: { marginMm: 0, turn: 1500, item: 1200, swap: 3000, steel: 1500, awkward: 300, otherWall: true },
  layout: { marginMm: 0, turn: 0, item: 600, swap: 2000, steel: 1500, awkward: 600, otherWall: false },
  cost: { marginMm: 0, turn: 600, item: 300, swap: 6000, steel: 4000, awkward: 1500, otherWall: true },
  space: { marginMm: 0, turn: 300, item: 100, swap: 200, steel: 800, awkward: 1500, otherWall: true },
  structure: { marginMm: 13, turn: 600, item: 300, swap: 2500, steel: 20000, awkward: 1500, otherWall: true },
  access: { marginMm: 76, turn: 300, item: 200, swap: 1000, steel: 800, awkward: 2500, otherWall: true },
};

export interface CorrectionChange {
  kind: 'move' | 'turn' | 'add' | 'replace' | 'resize' | 'remove';
  id: string;
  text: string;
}
export interface Proposal {
  /** the same proposal of the same design has the same id */
  id: string;
  label: string;
  /** the design as it would be; the one it was made from is not changed */
  next: Design;
  base: Design;
  changes: CorrectionChange[];
  /** ids of findings that are gone, the one asked about first */
  resolves: string[];
  /** findings of the same place that stay, or get better without being gone */
  leaves: string[];
  /** new measurement of what was measured */
  measured: { what: string; beforeMm: number; afterMm: number; requiredMm: number } | null;
  /** what follows from it on site or in the design */
  affects: string[];
  /** what the checks find in `next`, without the advice on its ways: to compare with, not to show as a full list */
  after: readonly Finding[];
  /** needs the owner's yes: it replaces or resizes something a person chose, or cuts steel elsewhere */
  asks: boolean;
}
export interface CorrectionResult {
  proposals: Proposal[];
  /** why there is none */
  reason: string | null;
}
/** extra room at a toilet the owner can ask for, mm; the preference has its own when nothing is chosen */
export const EXTRA_ROOM_MM = [0, 13, 25, 51, 76] as const;

export interface Miss {
  next: Design;
  label: string;
  asks: boolean;
  affects: readonly string[];
  /** what is wrong in it that was not wrong before */
  bad: readonly Finding[];
}
export interface CorrectionOptions extends FindingOptions {
  /** stop looking once a proposal does; the ones before it are given all the same */
  enough?: (p: Proposal) => boolean;
  prefer?: CorrectionPreference;
  /** no room more than there is: for runs that say yes by themselves */
  sameRooms?: boolean;
  /** room to keep beyond the planned clearances of a toilet, for building tolerances: a wish, never part of the rule */
  marginMm?: number;
  /** at most this many proposals */
  max?: number;
  /** when nothing else helps, propose moving an interior wall: for one finding a person asks about, never for many at once */
  walls?: boolean;
  /** a redesign that adds a container beside the room, because the owner asked for more floor */
  grow?: boolean;
  /** gets the designs in which the finding is gone and something else is wrong: a next correction may solve that */
  misses?: Miss[];
  /** what was found in designs already tried in this run; see `findingsOnce` */
  tried?: Map<string, readonly Finding[]>;
}

/**
 * The findings of a changed design, worked out once in a run: several findings often propose the same change, and
 * what failed is tried again after every round. Kept by content.
 */
function findingsOnce(next: Design, o: CorrectionOptions): readonly Finding[] {
  const { tried, ...rest } = o;
  delete rest.facts;
  delete rest.misses;
  if (!tried) return findings(next, { ...rest, trial: true });
  const key = JSON.stringify(next.entities);
  let out = tried.get(key);
  if (!out) tried.set(key, (out = findings(next, { ...rest, trial: true })));
  return out;
}

/* ------------------------------------------------------------------ comparing two designs */

const HARD = new Set<Finding['severity']>(['critical', 'warning', 'missing']);
/** one entry for every rule and part: “no light in A and B” is two problems */
const covers = (a: Finding, b: Finding) =>
  a.rule === b.rule && ((!!b.beds?.length && b.beds.every((id) => !!a.beds?.includes(id))) || (b.ids.every((id) => a.ids.includes(id)) && (b.ids.length > 0 || b.rooms.every((r) => a.rooms.some((x) => x.key === r.key || x.name === r.name))))); // joined to a neighbour a room gets another key

/** what a home without the system lacks anyway: once part of it is laid out, the rest is said one by one, and is not new */
const IMPLIED: Readonly<Record<string, readonly string[]>> = {
  'electrical.none': ['electrical.no-panel', 'electrical.no-outlet', 'electrical.no-light', 'electrical.no-switch', 'electrical.no-smoke-alarm', 'electrical.appliance', 'electrical.no-circuit'],
  'hvac.none': ['hvac.unserved', 'hvac.no-outdoor', 'hvac.airless', 'hvac.no-fan', 'hvac.no-hood', 'electrical.no-circuit'],
  'plumbing.no-heater': ['electrical.no-circuit'],
  // a toilet through somebody's bedroom is poor, and better than none indoors
  'rooms.no-toilet-without-going-outdoors': ['rooms.its-toilet-is-through-another-bedroom'],
};
/** What is wrong in `after` that was not wrong before, or got worse. */
export function newProblems(before: readonly Finding[], after: readonly Finding[]): Finding[] {
  const implied = new Set(before.flatMap((b) => IMPLIED[b.rule] ?? []));
  // equipment hung elsewhere by the layout is another part of the drawing with the same open question
  const asked = (xs: readonly Finding[]) => xs.filter((q) => q.rule === 'electrical.no-circuit' && q.severity === 'missing').length;
  const moved = asked(after) <= asked(before);
  return after.filter((x) => HARD.has(x.severity) && !implied.has(x.rule) && !(moved && x.rule === 'electrical.no-circuit' && x.severity === 'missing') && !before.some((b) => covers(b, x) && (!x.measured || !b.measured || x.measured.shortMm <= b.measured.shortMm + 1)));
}

/** the parts that differ, as sentences */
export function changesBetween(a: Design, b: Design, f: Facts): CorrectionChange[] {
  const out: CorrectionChange[] = [];
  const len = (mm: number) => formatLength(mm, a.units);
  const added = new Map<string, string[]>();
  const name = (e: Entity) => (e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label : e.kind === 'device' ? deviceDef(e.type).label : e.kind === 'opening' ? OPENING_DEFS[e.type].label : e.kind === 'container' ? containerLabel(e) : e.kind === 'wall' ? 'Interior wall' : e.kind === 'join' ? 'Opening between two containers' : 'Item');
  const roomOf = (id: string) => f.rooms.find((r) => r.furniture.some((x) => x.id === id) || r.openings.some((o) => o.o.id === id));
  const where = (e: Entity) => {
    const r = roomOf(e.id);
    return r ? ` in ${r.name}` : '';
  };
  const way = (dx: number, dy: number) => [Math.abs(dx) > 0.5 ? `${len(Math.abs(dx))} ${dx > 0 ? 'right' : 'left'}` : '', Math.abs(dy) > 0.5 ? `${len(Math.abs(dy))} ${dy > 0 ? 'down' : 'up'}` : ''].filter(Boolean).join(' and ');
  for (const id of Object.keys(b.entities)) {
    const [x, y] = [a.entities[id], b.entities[id]!];
    if (x === y) continue;
    if (!x) {
      const k = name(y);
      added.set(k, [...(added.get(k) ?? []), id]);
      continue;
    }
    if (x.kind === 'device' && x.auto) continue; // laid out again: said as one line
    const label = `${name(x)}${where(x)}`;
    if (x.kind !== y.kind) continue;
    if ('type' in x && 'type' in y && x.type !== y.type) out.push({ kind: 'replace', id, text: `${label}: replaced by ${name(y).toLowerCase()}` });
    if (x.kind === 'opening' && y.kind === 'opening') {
      if (x.widthMm !== y.widthMm || x.heightMm !== y.heightMm) out.push({ kind: 'resize', id, text: `${label}: ${len(x.widthMm)} × ${len(x.heightMm)} becomes ${len(y.widthMm)} × ${len(y.heightMm)}` });
      if (x.sillMm !== y.sillMm) out.push({ kind: 'move', id, text: `${label}: its bottom ${len(y.sillMm)} above the floor, was ${len(x.sillMm)}` });
      if (JSON.stringify(x.door) !== JSON.stringify(y.door)) out.push({ kind: 'turn', id, text: `${label}: opens to the other side` });
      const [p, q] = [openingPlacement(x, openingHost(a, x)), openingPlacement(y, openingHost(b, y))];
      if (p && q && Math.hypot(p.center.x - q.center.x, p.center.y - q.center.y) > 0.5) out.push({ kind: 'move', id, text: `${label}: ${way(q.center.x - p.center.x, q.center.y - p.center.y)}` });
    } else if ('cx' in x && 'cx' in y) {
      if (x.cx !== y.cx || x.cy !== y.cy) out.push({ kind: 'move', id, text: `${label}: ${way(y.cx - x.cx, y.cy - x.cy)}` });
      if (x.rot !== y.rot) out.push({ kind: 'turn', id, text: `${label}: turned ${(y.rot - x.rot + 360) % 360}°` });
    } else if (x.kind === 'wall' && y.kind === 'wall') out.push({ kind: 'move', id, text: (x.x1 - y.x1 === x.x2 - y.x2 && x.y1 - y.y1 === x.y2 - y.y2) ? `${label}: ${way(y.x1 - x.x1, y.y1 - x.y1)}` : `${label}: ${len(Math.hypot(y.x2 - y.x1, y.y2 - y.y1))} long, was ${len(Math.hypot(x.x2 - x.x1, x.y2 - x.y1))}` });
    else if (x.kind === 'join' && y.kind === 'join') out.push({ kind: 'resize', id, text: `${label}: ${y.removal ? `${len(y.removal.widthMm)} wide` : 'the whole shared wall'}, was ${x.removal ? len(x.removal.widthMm) : 'the whole shared wall'}` });
  }
  for (const [k, ids] of added) out.push({ kind: 'add', id: ids[0]!, text: ids.length > 1 ? `${ids.length} × ${k.toLowerCase()} added` : `${k} added` });
  const gone = Object.keys(a.entities).filter((id) => !b.entities[id]);
  if (gone.length) out.push({ kind: 'remove', id: gone[0]!, text: `${gone.length} device${gone.length === 1 ? '' : 's'} of the automatic layout taken away` });
  const auto = Object.keys(b.entities).filter((id) => a.entities[id] && a.entities[id] !== b.entities[id] && a.entities[id]!.kind === 'device' && (a.entities[id] as DeviceEntity).auto && JSON.stringify(a.entities[id]) !== JSON.stringify(b.entities[id])).length;
  if (auto) out.push({ kind: 'move', id: 'auto', text: `${auto} automatically placed device${auto === 1 ? '' : 's'} moved to match` });
  return out;
}

/* ------------------------------------------------------------------ one finding */

export interface Candidate {
  next: Design;
  label: string;
  /** lower is better */
  score: number;
  asks?: boolean;
  /** what is still wrong because of this very candidate, though it was wrong before; else null */
  still?: (after: readonly Finding[]) => string | null;
  /** what one candidate is enough for, such as the interior wall it moves: the first that works is offered */
  once?: string;
  /** a layout: how often parts without a good place may be left out, and which were */
  trims?: number;
  without?: string[];
  affects?: string[];
}
/** ways found, and more of them that are only looked for when those do not do; none of `more` is better than the first */
interface Solved {
  found: Candidate[];
  why?: string;
  more?: () => { found: Candidate[]; why?: string };
  /** the same items at other places, for when none of the nearest places holds without a choice of the owner's */
  again?: () => Candidate[];
  /** and when that fails too */
  last?: () => Candidate[];
  /** when the finding names more than one place: whether it still holds for the place worked on */
  stays?: Ctx['stays'];
}
interface Ctx {
  /** whether what was asked about is still so; without it, whether the finding is still there */
  stays?: (after: readonly Finding[], next: Design) => boolean;
  d: Design;
  f: Facts;
  o: CorrectionOptions;
  w: Weights;
  x: Finding;
  /** where each item can stand in its room, kept while one finding is worked on; see `posesOf` */
  spots: Map<string, { spots: Spot[]; reach: Rect | null }>;
}

const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
};
const put = (d: Design, ...es: Entity[]): Design => ({ ...d, entities: { ...d.entities, ...Object.fromEntries(es.map((e) => [e.id, e])) } });
/** a copy without one field */
function bare<T extends Entity>(e: T, field: string): T {
  const out = { ...e } as Record<string, unknown>;
  delete out[field];
  return out as T;
}
const list = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** at most this many whole designs are checked for one finding */
const TRIES = 14;
/** and this many of the same items at other places */
const AGAIN_TRIES = 18;
/** another place for the same items: at least one of them stands this much farther, or turned */
const ELSEWHERE_MM = 300;
/** out of a doorway into a room: places this far apart, and at most so many, or none beyond a bed would be tried */
const INTO_MM = 600;
const INTO_TRIES = 12;
/** and this many with a wall moved: most fail at once on the room beyond */
const WALL_TRIES = 30;
/** a room too tight for what stands in it */
const TIGHT = /^(fixture|items\.no-room|items\.through)/;

/** Designs in which a finding is gone, best first. `before` is the list `findings` gave for this design. */
export function corrections(d: Design, x: Finding, o: CorrectionOptions = {}, before?: readonly Finding[]): CorrectionResult {
  if (x.rule === CUT_WALL) return steelOptions(d, x, o, before);
  const own = WEIGHTS[o.prefer ?? 'balanced'].marginMm;
  const marginMm = Number.isFinite(o.marginMm) ? Math.min(150, Math.max(0, o.marginMm!)) : own;
  const r = correctionsWith(d, x, o, marginMm, before);
  // extra room is a wish: what fits only without it is still a correction, and it is said
  if (r.proposals.length || !marginMm || !x.rule.startsWith('fixture')) return r;
  const less = correctionsWith(d, x, o, 0, before);
  const said = `The minimum is kept, but not the ${formatLength(marginMm, d.units)} of extra room: there is no place for it here.`;
  return less.proposals.length ? { ...less, proposals: less.proposals.map((p) => ({ ...p, affects: [...p.affects, said] })) } : r;
}
/** openings tried in place of a longer one, widest first; planning values for walking and sight, not structural ones */
const OPEN_MM = [3658, 2438, 1829] as const;
const OPEN_HEAD_MM = 2134;
/**
 * Other ways to open one cut wall, with more of its steel left (sections 12.9, 12.10 and 17.9): two shorter
 * openings, or one narrower one, wherever nothing that works now stops working. Options to compare, never a
 * structural design: every opening still needs an engineer.
 */
function steelOptions(d: Design, x: Finding, o: CorrectionOptions, before?: readonly Finding[]): CorrectionResult {
  const f = o.facts ?? designFacts(d);
  const list0 = before ?? findings(d, { ...o, facts: f });
  if (!list0.some((b) => b.id === x.id)) return { proposals: [], reason: 'The design has changed: this finding is gone.' };
  const joins = x.ids.map((id) => d.entities[id]).filter((e): e is JoinEntity => e?.kind === 'join');
  if (!joins.length) return wholeStretch({ d, f, o, w: { ...WEIGHTS.balanced, marginMm: 0 }, x, spots: new Map() }, list0);
  if (joins.every((j) => j.locked || j.status === 'engineer-specified')) return { proposals: [], reason: 'What is cut out of this wall is locked or was specified by an engineer.' };
  const found: Candidate[] = [];
  const len = (mm: number) => formatLength(mm, d.units);
  const affects = ['More steel is left, which says nothing about whether it is strong enough: an engineer designs the framing of every opening.', 'The rooms on both sides are less open to each other.'];
  for (const j of joins) {
    const [a, b] = [d.entities[j.a], d.entities[j.b]];
    if (j.locked || j.status === 'engineer-specified' || a?.kind !== 'container' || b?.kind !== 'container') continue;
    const cut = joinCut(a, b, j);
    if (!cut) continue;
    const length = cut.to - cut.from;
    const start = cut.from - cut.face.from;
    const headMm = Math.min(OPEN_HEAD_MM, cut.headMm ?? OPEN_HEAD_MM);
    const opening = (at: number, widthMm: number) => ({ offsetMm: Math.round(start + at), widthMm, sillMm: 0, headMm });
    const small = OPEN_MM[2];
    let second = `${j.id}-2`;
    for (let n = 3; d.entities[second]; n++) second = `${j.id}-${n}`;
    // a post's width and more is left at the ends and between the two
    if (length >= small * 2.6)
      for (const [n, [p, q]] of ([[0.25, 0.75], [0.2, 0.7], [0.3, 0.8]] as const).entries())
        found.push({
          next: put(d, { ...j, removal: opening(length * p - small / 2, small) }, { ...j, id: second, removal: opening(length * q - small / 2, small) }),
          label: `Two openings ${len(small)} wide in place of ${len(length)}`,
          score: n,
          once: `two-${j.id}`,
          affects,
        });
    for (const [k, width] of OPEN_MM.entries()) {
      if (width > length * 0.75) continue;
      for (const [n, part] of [0.5, 0.25, 0.75].entries()) found.push({ next: put(d, { ...j, removal: opening((length - width) * part, width) }), label: `One opening ${len(width)} wide in place of ${len(length)}`, score: 10 * (k + 1) + n, once: `one-${width}-${j.id}`, affects });
    }
  }
  const was = steelImpact(d).removedMm2;
  const { work, out, worst } = judging({ d, f, o: { ...o, max: o.max ?? 4 }, x, stays: (_, next) => steelImpact(next).removedMm2 > was - 1e5 }, list0);
  work(found.sort((p, q) => p.score - q.score), TRIES);
  return { proposals: out, reason: out.length ? null : worst() ? `Every way tried would cause a problem, for example: ${worst()}` : 'What is cut out of this wall is short already.' };
}
/** the whole stretch grows by at least this much, or an opening is not worth moving */
const WHOLE_GAIN_MM = 600;
/** Doors and windows slid along their steel wall so that a longer stretch of it stays whole (section 12.10). */
function wholeStretch(c: Ctx, list0: readonly Finding[]): CorrectionResult {
  const { d, x } = c;
  const walls = (q: Design) => wallCuts(q).filter((w) => x.ids.includes(w.containerId));
  const wall = walls(d).find((w) => w.ids.length > 0 && w.ids.every((id) => x.ids.includes(id)) && x.ids.every((id) => id === w.containerId || w.ids.includes(id)));
  if (!wall) return { proposals: [], reason: 'The design has changed: check it again.' };
  const whole = (q: Design) => walls(q).find((w) => w.containerId === wall.containerId && w.side === wall.side)?.wholeMm ?? 0;
  const len = (mm: number) => formatLength(mm, d.units);
  const mine = openingsOf(c).filter((o) => o.hostId === wall.containerId);
  const found = mine.flatMap((o) => slide(c, o, true, Infinity).flatMap((q): Candidate[] => {
    const now = whole(q.next);
    const by = Math.abs((q.next.entities[o.id] as HostedOpening).offsetMm - o.offsetMm);
    if (now < wall.wholeMm + WHOLE_GAIN_MM) return [];
    return [{ ...q, label: `${q.label}: ${len(now)} of the wall stays whole in one piece, not ${len(wall.wholeMm)}`, score: by - 2 * (now - wall.wholeMm), once: `whole-${o.id}`, affects: ['The same steel is cut, at another place. A longer whole stretch says nothing about whether the wall is strong enough: an engineer designs the framing of every opening.'] }];
  }));
  const { work, out, worst } = judging({ d, f: c.f, o: { ...c.o, max: c.o.max ?? 3 }, x, stays: (_, next) => whole(next) < wall.wholeMm + WHOLE_GAIN_MM }, list0);
  work(found.sort((p, q) => p.score - q.score), TRIES);
  const locked = mine.some((o) => o.locked) ? ' What is locked was left alone.' : '';
  return { proposals: out, reason: out.length ? null : `${worst() ? `Moving a door or window for a longer whole stretch would cause a problem, for example: ${worst()}` : 'No other place for the doors and windows of this wall leaves a longer whole stretch.'} To keep more of it, make one narrower, or look in Optimize Design.${locked}` };
}
function correctionsWith(d: Design, x: Finding, o: CorrectionOptions, marginMm: number, before?: readonly Finding[]): CorrectionResult {
  const none = (reason: string): CorrectionResult => ({ proposals: [], reason });
  if (x.correction === 'engineer' || x.severity === 'professional') return none('A licensed professional has to decide this. The program does not propose a structural or system design.');
  if (x.correction === 'information') return none('The program does not know this: enter or choose it, and check again.');
  if (x.correction === 'note' || (x.severity === 'info' && !canCorrect(x.rule))) return none('Nothing to correct: this is for information.');
  const f = o.facts ?? designFacts(d);
  const list0 = before ?? findings(d, { ...o, facts: f });
  if (!list0.some((b) => b.id === x.id)) return none('The design has changed: this finding is gone.');
  const ctx: Ctx = { d, f, o, w: { ...WEIGHTS[o.prefer ?? 'balanced'], marginMm }, x, spots: new Map() };
  const solve = solvers().find(([rule]) => x.rule === rule || x.rule.startsWith(`${rule}.`))?.[1];
  if (!solve) return none(NO_SOLVER[x.rule] ?? 'The program cannot correct this by itself: it needs a change to the layout that you decide.');
  const locked = x.ids.map((id) => d.entities[id]!).filter((e) => e.locked);
  const { found, why: why0, more, again, last, stays } = solve(ctx);
  let why = why0;
  const { work, full, out, worst } = judging(stays ? { ...ctx, stays } : ctx, list0);
  const tried = work(found.sort((a, b) => a.score - b.score), TRIES);
  // what costs a search comes only when the simple ways are not enough
  if (more && !full() && tried < TRIES) {
    const rest = more();
    why ??= rest.why;
    work(rest.found.sort((a, b) => a.score - b.score), TRIES - tried);
  }
  if (again && !full() && out.every((p) => p.asks)) work(again().sort((a, b) => a.score - b.score), AGAIN_TRIES);
  if (last && !full() && out.every((p) => p.asks)) work(last().sort((a, b) => a.score - b.score), TRIES);
  const tight = x.rooms.map((r) => f.rooms.find((q) => q.room.key === r.key)).find((r) => r);
  // a smaller item is for a person to decide, and so is another place for the wall: both are shown
  if (out.every((p) => p.asks) && o.walls && TIGHT.test(x.rule) && tight) {
    const affects = ['An interior wall is built at another place: its studs, linings and doors, and the size of the room beyond.'];
    // something that stands through a container or another item is not helped by an interior wall
    if (x.rule !== 'items.through' || x.ids.some((id) => d.entities[id]?.kind === 'wall')) {
      // smaller items alone can fill the list: the wall keeps a place in it
      const beside = full() ? out.pop() : undefined;
      const n = out.length;
      work(wallMoves(d, f, tight).map((m) => ({ next: m.next, label: m.label, score: m.mm, asks: true, affects, once: m.wall })), WALL_TRIES);
      if (beside && out.length === n) out.push(beside);
    }
  }
  if (out.length) return { proposals: out, reason: null };
  if (locked.length) return none(`${locked.length === 1 ? 'An item' : `${locked.length} items`} it would have to move ${locked.length === 1 ? 'is' : 'are'} locked. Unlock ${locked.length === 1 ? 'it' : 'them'}, or change the layout yourself.`);
  return none(why ?? (worst() ? `Every correction tried would cause another problem, for example: ${worst()}` : 'No place was found where it fits with the walls, doors and windows as they are.'));
}

/**
 * Whole designs, each checked again in full: `out` gets those in which the finding is gone, nothing new is wrong and
 * nobody loses a room. `worst`: what stood in the way of the first that failed.
 */
export function judging(c0: Pick<Ctx, 'd' | 'f' | 'o' | 'x' | 'stays'>, list0: readonly Finding[]): { work(queue: Candidate[], most: number): number; full(): boolean; out: Proposal[]; worst(): string | null } {
  const { d, f, o, x } = c0;
  const stays = c0.stays ?? ((after: readonly Finding[]) => after.some((a) => covers(x, a) || a.id === x.id));
  const counts = homeCounts(f);
  const seen = new Set<string>();
  const out: Proposal[] = [];
  let worst: string | null = null;
  const full = () => out.length >= (o.max ?? 3) || (out.length > 0 && !!o.enough?.(out.at(-1)!));
  /** the first of a queue that hold, at most `most` of them tried; how many that were */
  const work = (queue: Candidate[], most: number) => {
    let tries = 0;
    for (const c of queue) {
      if (full() || tries >= most) break;
      if (seen.has(c.label) || (c.once && seen.has(c.once))) continue;
      // one already offered, with something more moved for nothing
      if (out.some((p) => changed(d, p.next).every((e) => (e.kind === 'device' && e.auto) || JSON.stringify(c.next.entities[e.id]) === JSON.stringify(e)))) continue;
      tries++;
      const next = follow(d, c.next);
      // most candidates fail on something that shows without walking through the home
      if (!c.trims && !o.tried?.has(JSON.stringify(next.entities))) {
        const seen0 = findings(next, { ...o, facts: undefined, still: true, trial: true });
        if (stays(seen0, next)) continue;
        const bad = newProblems(list0, seen0);
        if (bad.length) {
          worst ??= bad[0]!.text;
          o.misses?.push({ next, label: c.label, asks: !!c.asks, affects: c.affects ?? [], bad });
          continue;
        }
      }
      const after = findingsOnce(next, o);
      if (stays(after, next)) continue;
      const yet = c.still?.(after);
      if (yet) {
        worst ??= yet;
        continue;
      }
      const bad = newProblems(list0, after);
      const crowded = crowding(f, next);
      if (bad.length || crowded) {
        // a layout is not lost for one part that has no good place: the same without that part
        const parts = [...new Set(bad.flatMap((b) => b.ids))].map((id) => next.entities[id]).filter((e): e is DeviceEntity => e?.kind === 'device' && !!e.auto && !d.entities[e.id]);
        if (c.trims && parts.length) {
          const entities = { ...c.next.entities };
          for (const e of parts) delete entities[e.id];
          const without = [...new Set([...(c.without ?? []), ...parts.map((e) => deviceDef(e.type).label.toLowerCase())])];
          queue.push({ ...c, next: { ...c.next, entities }, label: `${c.label.split(', without')[0]}, without the ${without.join(' and the ')}`, without, trims: c.trims - 1 });
        }
        worst ??= bad[0]?.text ?? crowded!;
        if (bad.length) o.misses?.push({ next, label: c.label, asks: !!c.asks, affects: c.affects ?? [], bad });
        continue;
      }
      // nobody loses a bedroom, a bed or a bathroom without being asked
      const then = homeCounts(designFacts(next));
      const kept = lockedChanges(counts, then);
      if (kept.length) {
        worst ??= kept[0]!;
        continue;
      }
      const differ = countChanges(counts, then);
      if (differ.length && !c.asks) {
        worst ??= `the home would change: ${differ.join(' ')}`;
        continue;
      }
      seen.add(c.label);
      if (c.once) seen.add(c.once);
      const gone = list0.filter((b) => HARD.has(b.severity) && b.id !== x.id && !after.some((a) => a.id === b.id || covers(b, a)));
      const same = after.filter((a) => HARD.has(a.severity) && a.category === x.category);
      out.push({
        id: `P-${hash(`${x.id}|${c.label}|${JSON.stringify(changed(d, next))}`)}`,
        label: c.label,
        next,
        base: d,
        changes: changesBetween(d, next, f),
        resolves: [...(after.some((a) => a.id === x.id) ? [] : [x.id]), ...gone.map((g) => g.id)],
        leaves: same.map((s) => s.id),
        measured: x.measured ? { what: x.measured.what, beforeMm: x.measured.mm, afterMm: measureAgain(next, x), requiredMm: x.measured.requiredMm } : null,
        affects: [...(c.affects ?? []), ...differ, ...affected(d, next)],
        after,
        asks: !!c.asks,
      });
    }
    return tries;
  };
  return { work, full, out, worst: () => worst };
}

/** A fixture that could be stood at before and not after. */
export function crowding(before: Facts, next: Design): string | null {
  const had = new Set(before.rooms.flatMap((r) => noStanding(before, r).map((e) => e.id)));
  const f = designFacts(next);
  for (const r of f.rooms) for (const e of noStanding(f, r)) if (!had.has(e.id)) return `${r.name}: nowhere to stand at the ${FURNITURE_DEFS[e.type].label.toLowerCase()}.`;
  return null;
}

/** the entities that differ, for a stable id */
const changed = (a: Design, b: Design) => Object.values(b.entities).filter((e) => a.entities[e.id] !== e);

function measureAgain(d: Design, x: Finding): number {
  const f = designFacts(d);
  for (const r of f.rooms) for (const e of r.furniture) if (e.id === x.ids[0]) {
    const c = f.around(r, e);
    return x.rule === 'fixture.toilet-side' ? c.sideMm : c.frontMm;
  }
  return 0;
}

/** what a moved part takes with it on site (phase 23): said, and what the program places itself is laid out again */
function affected(a: Design, b: Design): string[] {
  const out = new Set<string>();
  const moved = changed(a, b).filter((e) => a.entities[e.id]);
  const wet = moved.filter((e) => e.kind === 'furniture' && FURNITURE_DEFS[e.type].category === 'bath');
  if (wet.length) out.add('The water, drain and vent runs and the holes in the floor for them are drawn again. A plumber confirms the real route.');
  if (moved.some((e) => e.kind === 'opening' && a.entities[e.hostId ?? '']?.kind === 'container')) out.add('The steel is cut at another place: the framing around the opening has to be designed for it.');
  if (moved.some((e) => e.kind === 'container')) out.add('The foundation points, shared walls and roof follow the container.');
  return [...out];
}

const HOLDS = new Set(['outletGfci', 'outletRange', 'outletAppliance', 'outletDryer', 'connection240']);
/** Lay the automatic devices out again after something they serve has moved or a wall is opened; those placed by hand stay. */
export function follow(a: Design, b: Design): Design {
  // a new door or opening takes wall away that outlets and switches stand on
  const moved = changed(a, b).some((e) => (a.entities[e.id] || e.kind === 'opening' || e.kind === 'join') && e.kind !== 'device');
  if (!moved) return b;
  const auto = Object.values(a.entities).filter((e): e is DeviceEntity => e.kind === 'device' && !!e.auto);
  let next = b;
  if (auto.some((e) => deviceDef(e.type).group !== 'hvac' && (HOLDS.has(e.type) || e.circuit))) next = laidOut(next, false);
  if (auto.some((e) => deviceDef(e.type).group === 'hvac')) next = laidOut(next, true);
  return next === b ? b : keptOverhead(a, next, auto);
}
/** the layout as the engine makes it for a design, for the things at the ceiling */
const plainLayouts = new WeakMap<Design, Design>();
/**
 * A fan, grille or light at the ceiling that a correction has moved stays there when the layout is made anew: where the
 * engine would put it in the same place as before, nothing about it has changed, and its first place was the problem.
 */
function keptOverhead(a: Design, next: Design, auto: readonly DeviceEntity[]): Design {
  const above = auto.filter((e) => deviceDef(e.type).mount === 'ceiling');
  if (!above.length) return next;
  let plain = plainLayouts.get(a);
  if (!plain) {
    plain = a;
    if (above.some((e) => deviceDef(e.type).group !== 'hvac')) plain = laidOut(plain, false);
    if (above.some((e) => deviceDef(e.type).group === 'hvac')) plain = laidOut(plain, true);
    plainLayouts.set(a, plain);
  }
  const at = (e: Entity | undefined) => (e?.kind === 'device' ? `${e.type}|${e.levelId}|${e.cx}|${e.cy}|${e.rot}` : '');
  const back = above.filter((e) => at(plain.entities[e.id]) && at(plain.entities[e.id]) !== at(e) && at(next.entities[e.id]) === at(plain.entities[e.id]));
  return back.length ? put(next, ...back.map((e) => ({ ...(next.entities[e.id] as DeviceEntity), cx: e.cx, cy: e.cy, rot: e.rot }))) : next;
}
/** The engine's layout; locked devices count as placed by hand, so they stay where they are. */
function laidOut(d: Design, hvac: boolean): Design {
  const locked = Object.values(d.entities).filter((e): e is DeviceEntity => e.kind === 'device' && !!e.auto && !!e.locked);
  const mine = put(d, ...locked.map((e) => bare(e, 'auto')));
  const out = hvac ? withHvac(mine) : withElectrical(mine);
  const entities = { ...out.entities };
  for (const e of locked) entities[e.id] = e;
  // what comes out the same keeps its identity, so “nothing changed” can be seen
  for (const id in entities) if (d.entities[id] && JSON.stringify(d.entities[id]) === JSON.stringify(entities[id])) entities[id] = d.entities[id]!;
  return { ...out, entities };
}

/* ------------------------------------------------------------------ moving items in a room */

interface Pose {
  cx: number;
  cy: number;
  rot: Rotation;
  type: FurnitureEntity['type'];
  cost: number;
  rect: Rect;
  /** floor to keep free: a toilet's planned clearances */
  zones: Rect[];
  /** places to stand at it, one of which has to stay free */
  stand: Rect[];
  /** more room in front, better left free */
  easy: Rect[];
}
const TURNS: readonly Rotation[] = [0, 90, 180, 270];
const overlap = (a: Rect, b: Rect) => a.minX < b.maxX - 0.5 && b.minX < a.maxX - 0.5 && a.minY < b.maxY - 0.5 && b.minY < a.maxY - 0.5;
const same = (a: Rect, b: Rect) => a.minX === b.minX && a.minY === b.minY && a.maxX === b.maxX && a.maxY === b.maxY;
const area = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const shut = (stand: readonly Rect[], r: Rect) => stand.length > 0 && stand.every((q) => overlap(q, r));
const hit = (a: Pose, b: Pose) => overlap(a.rect, b.rect) || a.zones.some((z) => overlap(z, b.rect)) || b.zones.some((z) => overlap(z, a.rect)) || shut(a.stand, b.rect) || shut(b.stand, a.rect);
/** stands with its back to a wall when that is at most this far away */
const BACKED_MM = 200;
/** what is put against a wall stands this far from it, clear of its lining */
const WALL_GAP_MM = 50;
/** comfortable room in front of a fixture, and inside a door: only used to rank places, never a limit */
const EASY_MM = 900;
const DOOR_EASY_MM = 1000;
const awkward = (a: Pose, b: Pose) => Number(a.easy.length > 0 && a.easy.every((q) => overlap(q, b.rect))) + Number(b.easy.length > 0 && b.easy.every((q) => overlap(q, a.rect)));
const STEP = 25;
const POSES = 800;

/** smaller fixtures that do the same, for when moving alone is not enough: the owner has to agree */
export const SMALLER: Readonly<Partial<Record<FurnitureEntity['type'], FurnitureEntity['type'][]>>> = {
  vanityDouble: ['vanity', 'vanitySmall'],
  vanity: ['vanitySmall', 'vanityWall'],
  vanitySmall: ['vanityWall'],
  showerExtraLarge: ['showerLarge', 'showerWalkIn', 'showerMedium', 'shower'],
  showerLarge: ['showerWalkIn', 'shower'],
  showerWalkIn: ['shower'],
  showerMedium: ['shower'],
  bathtub: ['shower'],
  bathtubShower: ['shower'],
  // for as many people
  bedKing: ['bedQueen', 'bedFull'],
  bedQueen: ['bedFull'],
  // one place less to sit
  sofa: ['loveseat'],
};

/** all the floor that any of the places asks about */
function reachOf(spots: readonly Spot[]): Rect | null {
  if (!spots.length) return null;
  const out = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (q: Rect) => {
    out.minX = Math.min(out.minX, q.minX);
    out.minY = Math.min(out.minY, q.minY);
    out.maxX = Math.max(out.maxX, q.maxX);
    out.maxY = Math.max(out.maxY, q.maxY);
  };
  for (const p of spots) {
    add(p.rect);
    p.zones.forEach(add);
    p.stand.forEach(add);
    p.easy.forEach(add);
  }
  return out;
}

/** Every place in a room where an item may stand, the nearest to where it stands first. */
function posesOf(c: Ctx, r: RoomFacts, e: FurnitureEntity, type: FurnitureEntity['type'], solid: readonly Rect[], loose: readonly Rect[], openings: readonly HostedOpening[], others: readonly (readonly Rect[])[], easy: readonly (readonly Rect[])[], ways: readonly Rect[], adrift = false): Pose[] {
  const key = `${r.room.key}|${e.id}|${type}${adrift ? '|adrift' : ''}`;
  let had = c.spots.get(key);
  if (!had) {
    const spots = spotsOf(c, r, e, type, solid, openings, ways, adrift);
    c.spots.set(key, (had = { spots, reach: reachOf(spots) }));
  }
  const { spots, reach } = had;
  // most of what stands on the floor is in other rooms
  const about = reach ? loose.filter((x) => overlap(x, reach)) : [];
  const free = (q: Rect) => {
    for (const x of about) if (overlap(x, q)) return false;
    return true;
  };
  const near = spots.flatMap((p): Pose[] => {
    if (!free(p.rect) || !p.zones.every(free)) return [];
    // somewhere to stand at it, and the places to stand at what stays where it is
    const stand = p.stand.filter(free);
    if (!stand.length && p.stands && !p.here) return [];
    if (others.some((q) => shut(q, p.rect))) return [];
    const bad = p.inWays + easy.filter((q) => shut(q, p.rect)).length + Number(p.easy.length > 0 && p.easy.every((q, i) => p.easyShut[i] || !free(q)));
    return [{ cx: p.cx, cy: p.cy, rot: p.rot, type, cost: p.cost + (type === e.type ? 0 : c.w.swap) + bad * c.w.awkward, rect: p.rect, zones: p.zones, stand, easy: p.easy }];
  }).sort((p, q) => p.cost - q.cost || p.cx - q.cx || p.cy - q.cy || p.rot - q.rot);
  if (near.length <= POSES) return near;
  // the nearest, and a spread of the rest, so every wall stays possible
  const n = POSES / 2;
  return [...near.slice(0, n), ...near.slice(n).filter((_, i) => i % Math.ceil((near.length - n) / n) === 0)];
}
/** A place that walls, doors, stairs and the floor allow, whatever else stands in the room. */
interface Spot {
  cx: number;
  cy: number;
  rot: Rotation;
  /** the way to it alone */
  cost: number;
  rect: Rect;
  zones: Rect[];
  stand: Rect[];
  easy: Rect[];
  /** of `easy`: not free, whatever else stands there */
  easyShut: boolean[];
  /** one has to stand at it somewhere */
  stands: boolean;
  /** where it stands now */
  here: boolean;
  /** how many ways in it stands on */
  inWays: number;
}
/** The same for every set of neighbours tried for one finding, so it is worked out once for each item. */
/** `adrift`: where it stands now, as in a doorway, says nothing about where it belongs: anywhere on the floor, and wholly on it */
function spotsOf(c: Ctx, r: RoomFacts, e: FurnitureEntity, type: FurnitureEntity['type'], fixed: readonly Rect[], openings: readonly HostedOpening[], ways: readonly Rect[], adrift = false): Spot[] {
  const floor = r.finished?.rects ?? r.room.rects;
  // another product may have its front on another side of its drawing: turned so that it looks where this one does
  const looks = furnitureFront(e.type, e.rot);
  const was = type === e.type ? e.rot : TURNS.find((q) => furnitureFront(type, q).x === looks.x && furnitureFront(type, q).y === looks.y)!;
  if (!floor.length) return [];
  const lim = fixtureLimits(c.o);
  const [sideMm, frontMm] = [lim.sideMm + c.w.marginMm, lim.frontMm + c.w.marginMm];
  const b = unionRect(floor)!;
  const now = furnitureRect(e);
  // finishes assumed later than the item was placed may already cover a sliver of it: no worse than that
  const lost = (q: Rect) => {
    let on = 0;
    for (const p of floor) on += intersectionArea(p, q);
    return area(q) - on;
  };
  const spare = adrift ? 1 : Math.max(1, lost(now));
  const back = (q: Rect, rot: Rotation): number => {
    const f = furnitureFront(type, rot);
    // from the item's back to the nearest wall or edge of the floor behind it
    const [bx, by] = [f.x > 0 ? q.minX : f.x < 0 ? q.maxX : (q.minX + q.maxX) / 2, f.y > 0 ? q.minY : f.y < 0 ? q.maxY : (q.minY + q.maxY) / 2];
    for (let s = 0; s <= BACKED_MM; s += 5) {
      const p = { x: bx - f.x * (s + 1), y: by - f.y * (s + 1) };
      if (!floor.some((k) => p.x > k.minX && p.x < k.maxX && p.y > k.minY && p.y < k.maxY)) return s;
    }
    return Infinity;
  };
  // what is said of it is that no wall is behind it: to one, and not where it stands
  const toWall = c.x.rule === 'livable.backs' && c.x.ids.includes(e.id);
  const gap = adrift ? Infinity : toWall ? WALL_GAP_MM : back(now, was);
  const out: Spot[] = [];
  // where one stands at it moves along with it: worked out once for each way it is turned, at the origin
  const placesAt = new Map<string, readonly Rect[]>();
  const places = (rot: Rotation, cx: number, cy: number, deep?: number): Rect[] => {
    const k = `${rot}|${deep ?? ''}`;
    let q = placesAt.get(k);
    if (!q) placesAt.set(k, (q = standingPlaces({ type, cx: 0, cy: 0, rot }, deep)));
    return q.map((z) => ({ minX: z.minX + cx, maxX: z.maxX + cx, minY: z.minY + cy, maxY: z.maxY + cy }));
  };
  // the ground an opening keeps clear, with room to spare: an item clear of it cannot stand in front of it
  const doors = openings.map((o) => {
    const p = openingFrame(c.d, o);
    const m = o.widthMm / 2 + 1000;
    return { o, near: p ? { minX: p.cx - m, maxX: p.cx + m, minY: p.cy - m, maxY: p.cy + m } : null };
  });
  /** what a place came to: null when it is none. A room of many pieces asks for the same places again and again */
  const known = new Map<number, Spot | null>();
  const at = (cx: number, cy: number, rot: Rotation, cost: number) => {
    // half millimetres, as `round` leaves them, within two kilometres of the origin
    const key = ((cx * 2 + 4194304) * 8388608 + (cy * 2 + 4194304)) * 4 + rot / 90;
    let k = Number.isSafeInteger(key) ? known.get(key) : undefined;
    if (k === undefined) {
      k = placeAt(cx, cy, rot);
      if (Number.isSafeInteger(key)) known.set(key, k);
    }
    if (k) out.push({ ...k, cost });
  };
  const placeAt = (cx: number, cy: number, rot: Rotation): Spot | null => {
    const p = { ...e, type, cx, cy, rot };
    const rect = furnitureRect(p);
    if (fixed.some((q) => overlap(q, rect)) || lost(rect) > spare) return null;
    const zones = zonesOf(p, sideMm, frontMm);
    // the clearances of a toilet are measured to the finishes and walls as well
    if (zones.some((z) => lost(z) > 1 || fixed.some((q) => overlap(q, z)))) return null;
    const standing = places(rot, cx, cy);
    const stand = standing.filter((q) => lost(q) < 1000 && !fixed.some((x) => overlap(x, q)));
    const here = cx === e.cx && cy === e.cy && rot === was;
    if (!stand.length && standing.length && !here) return null;
    if (doors.some((q) => q.near && overlap(q.near, rect) && inFrontOf(c.d, q.o, [p], 0, true).length)) return null;
    const roomy = e.type === 'toilet' ? zonesOf(p, sideMm, EASY_MM).slice(1) : places(rot, cx, cy, EASY_MM);
    return { cx, cy, rot, cost: 0, rect, zones, stand, easy: roomy, easyShut: roomy.map((q) => fixed.some((x) => overlap(x, q))), stands: standing.length > 0, here, inWays: ways.filter((q) => overlap(q, rect)).length };
  };
  const stay = type === e.type;
  if (stay && !toWall) at(e.cx, e.cy, e.rot, 0);
  if (Number.isFinite(gap)) {
    // along walls: its back stays as far from the wall as it is now
    for (const rot of TURNS) {
      if (rot !== was && !c.w.otherWall) continue;
      const f = furnitureFront(type, rot);
      const { acrossMm, deepMm } = frontSize(type);
      const [w, dp] = f.x ? [deepMm, acrossMm] : [acrossMm, deepMm];
      for (const k of floor) {
        const ax = f.x ? (f.x > 0 ? k.minX + w / 2 : k.maxX - w / 2) : 0;
        const ay = f.y ? (f.y > 0 ? k.minY + dp / 2 : k.maxY - dp / 2) : 0;
        const [lo, hi, home] = f.x ? [b.minY + dp / 2, b.maxY - dp / 2, e.cy] : [b.minX + w / 2, b.maxX - w / 2, e.cx];
        const line = (t: number) => {
          const [cx, cy] = f.x ? [ax, t] : [t, ay];
          const [px, py] = [cx + f.x * Math.max(0, gap), cy + f.y * Math.max(0, gap)];
          const same = rot === was && Math.abs(f.x ? px - e.cx : py - e.cy) < BACKED_MM;
          if (!same && !c.w.otherWall) return;
          // where two parts of a room meet there is an edge in the drawing and no wall
          const behind = { x: cx - f.x * (w / 2 + 25), y: cy - f.y * (dp / 2 + 25) };
          if (!same && floor.some((q) => containsPt(q, behind))) return;
          at(round(same && f.x ? e.cx : px), round(same && f.y ? e.cy : py), rot, Math.hypot(px - e.cx, py - e.cy) + (rot === was ? 0 : c.w.turn));
        };
        // the ends exactly, and steps from where it stands
        for (const t of [lo, hi]) line(t);
        for (let s = 0; s <= hi - lo + STEP; s += STEP) for (const t of s ? [home + s, home - s] : [home]) if (t >= lo && t <= hi) line(t);
      }
    }
  } else {
    // out in the room: a coarser net around it
    const reach = Math.min(3000, Math.max(b.maxX - b.minX, b.maxY - b.minY));
    const net = 100;
    // with its middle outside the room, half of an item is outside: too much, unless it already is
    const inside = area(now) / 2 > spare + 1;
    for (let i = -reach; i <= reach; i += net) {
      const cx = round(e.cx + i);
      if (inside && (cx < b.minX || cx > b.maxX)) continue;
      for (let j = -reach; j <= reach; j += net) {
        const cy = round(e.cy + j);
        if (inside && (cy < b.minY || cy > b.maxY)) continue;
        for (const rot of c.w.otherWall ? TURNS : [was]) at(cx, cy, rot, Math.hypot(i, j) + (rot === was ? 0 : c.w.turn));
      }
    }
  }
  const seen = new Set<string>();
  return out.sort((p, q) => p.cost - q.cost || p.cx - q.cx || p.cy - q.cy || p.rot - q.rot).filter((p) => {
    const k = `${p.cx},${p.cy},${p.rot}`;
    return !seen.has(k) && !!seen.add(k);
  });
}
const round = (v: number) => Math.round(v * 2) / 2;

/** Stand a set of items in a room so that they clear each other, moving them as little as possible, and not as in `not`. */
function arrange(c: Ctx, r: RoomFacts, items: readonly { e: FurnitureEntity; type: FurnitureEntity['type'] }[], not: readonly (readonly Pose[])[] = [], elsewhereMm = ELSEWHERE_MM, adrift = false): { poses: Pose[]; cost: number } | null {
  const ids = new Set(items.map((i) => i.e.id));
  const L = r.room.levelId;
  const es = Object.values(c.d.entities);
  const solid: Rect[] = [
    ...es.flatMap((x) => (x.kind === 'wall' && x.levelId === L ? [wallObstacle(x, 0)] : [])),
    ...es.flatMap((x) => (x.kind === 'outdoor' && x.type === 'stairsInterior' && (x.levelId === L || c.d.levels[c.d.levels.findIndex((l) => l.id === L) - 1]?.id === x.levelId) ? [entityRect(c.d, x)!] : [])),
  ];
  const loose = es.flatMap((x) => (x.kind === 'furniture' && x.levelId === L && !ids.has(x.id) ? [furnitureRect(x)] : []));
  const fixed = [...solid, ...loose];
  // the clearances of toilets that stay
  const zones = r.furniture.filter((x) => x.type === 'toilet' && !ids.has(x.id)).flatMap((x) => {
    const lim = fixtureLimits(c.o);
    return zonesOf(x, lim.sideMm, lim.frontMm);
  });
  const openings = r.openings.flatMap((o) => (o.o.hostId !== null ? [o.o as HostedOpening] : []));
  const swings = r.openings.flatMap((o) => swingRect(c.d, o.o as HostedOpening) ?? []);
  const kept = r.furniture.filter((x) => !ids.has(x.id));
  const without = new Set(noStanding(c.f, r).map((e) => e.id));
  const stands = kept.filter((x) => !without.has(x.id)).map((x) => standingPlaces(x).filter((q) => !fixed.some((s) => overlap(s, q) && !same(s, furnitureRect(x))))).filter((q) => q.length);
  const easy = kept.map((x) => (x.type === 'toilet' ? zonesOf(x, 0, EASY_MM).slice(1) : standingPlaces(x, EASY_MM))).filter((q) => q.length);
  const ways = r.openings.filter((o) => o.passage && o.o.type !== 'cutout').flatMap((o) => {
    const p = o.o.hostId === null ? null : openingPlacement(o.o, openingHost(c.d, o.o));
    if (!p) return [];
    const [dx, dy] = [Math.abs(p.normal.x) * DOOR_EASY_MM, Math.abs(p.normal.y) * DOOR_EASY_MM];
    return [{ minX: Math.min(p.a.x, p.b.x) - dx, maxX: Math.max(p.a.x, p.b.x) + dx, minY: Math.min(p.a.y, p.b.y) - dy, maxY: Math.max(p.a.y, p.b.y) + dy }];
  });
  const poses = items.map((i) => posesOf(c, r, i.e, i.type, [...solid, ...swings], [...loose, ...(i.e.type === 'toilet' ? [] : zones)], openings, stands, easy, ways, adrift));
  if (poses.some((p) => !p.length)) return null;
  const order = items.map((_, i) => i).sort((a, b) => poses[a]!.length - poses[b]!.length);
  let best: { poses: Pose[]; cost: number } | null = null;
  let left = 1_500_000;
  const pick: Pose[] = new Array<Pose>(items.length);
  const lows = order.map((_, k) => order.slice(k).reduce((s, i) => s + poses[i]![0]!.cost, 0));
  const go = (k: number, cost: number) => {
    if (k === order.length) {
      if (not.some((n) => n.every((p, i) => p.rot === pick[i]!.rot && Math.hypot(p.cx - pick[i]!.cx, p.cy - pick[i]!.cy) < elsewhereMm))) return;
      if (!best || cost < best.cost - 1e-6) best = { poses: [...pick], cost };
      return;
    }
    const i = order[k]!;
    for (const p of poses[i]!) {
      if (--left < 0) return;
      const e = items[i]!.e;
      const least = cost + p.cost + (p.cx === e.cx && p.cy === e.cy && p.rot === e.rot && p.type === e.type ? 0 : c.w.item);
      if (best && cost + p.cost + (lows[k + 1] ?? 0) >= best.cost - 1e-6) return;
      let ok = true;
      for (let q = 0; q < k && ok; q++) ok = !hit(pick[order[q]!]!, p);
      if (!ok) continue;
      let more = least;
      for (let q = 0; q < k; q++) more += awkward(pick[order[q]!]!, p) * c.w.awkward;
      if (best && more + (lows[k + 1] ?? 0) >= best.cost - 1e-6) continue;
      pick[i] = p;
      go(k + 1, more);
    }
  };
  go(0, 0);
  return best;
}

const dist = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));

/** Move the items of a finding, then their neighbours as well, then swap in smaller fixtures. */
/** In the finished wall of a container: out to its face, with all that stand in the walls; else moved like any other item. */
function outOfTheWall(c: Ctx): Solved {
  if (!c.x.ids.some((id) => c.d.entities[id]?.kind === 'container' || c.d.entities[id]?.kind === 'opening')) return moveItems(c);
  const out: Candidate[] = [];
  const later: Candidate[] = [];
  const room = c.f.rooms.find((r) => r.furniture.some((e) => c.x.ids.includes(e.id)));
  // everywhere at once; else the room; else the item alone
  for (const [k, only] of [undefined, new Set(room?.furniture.map((e) => e.id)), new Set(c.x.ids)].entries()) {
    const o = offTheWalls(c.d, only);
    if (!o || !o.moved.some((e) => c.x.ids.includes(e.id))) continue;
    const what = o.moved.length === 1 ? `the ${FURNITURE_DEFS[o.moved[0]!.type].label.toLowerCase()}` : `${o.moved.length} items`;
    const label = `Move ${what}${k === 1 && room ? ` in ${room.name}` : ''} out to the finished walls, ${formatLength(o.mostMm, c.d.units)} at most`;
    out.push({ next: o.next, label, score: k });
    // moved out, an item may reach past the edge of a window: the window goes along
    if (k !== 2) continue;
    const had = new Set(placementProblems(c.d).map((p) => `${p.openingId}|${p.furnitureId}`));
    const w = placementProblems(o.next).find((p) => p.kind === 'window' && !had.has(`${p.openingId}|${p.furnitureId}`));
    if (w) for (const q of slide({ ...c, d: o.next, spots: new Map() }, o.next.entities[w.openingId] as HostedOpening, true)) later.push({ ...q, label: `${label}, and ${q.label[0]!.toLowerCase()}${q.label.slice(1)}` });
  }
  return { found: out, more: () => { const items = moveItems(c); return { ...items, found: [...later, ...items.found] }; } };
}
function moveItems(c: Ctx): Solved {
  const found: Candidate[] = [];
  /** sets without a smaller fixture in them, and the arrangement each was given */
  const sets: { r: RoomFacts; set: readonly { e: FurnitureEntity; type: FurnitureEntity['type'] }[]; poses: Pose[] }[] = [];
  const items = c.x.ids.map((id) => c.d.entities[id]!).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  const free = items.filter((e) => !e.locked);
  if (!free.length) return { found, ...(items.length ? { why: 'The items it is about are locked. Unlock them, or change the layout yourself.' } : {}) };
  const roomOf = (e: FurnitureEntity) => c.f.rooms.find((r) => r.furniture.some((x) => x.id === e.id));
  const name = (t: FurnitureEntity['type']) => FURNITURE_DEFS[t].label.toLowerCase();
  const tried = new Set<string>();
  const attempt = (r: RoomFacts, set: readonly { e: FurnitureEntity; type: FurnitureEntity['type'] }[]) => {
    const key = set.map((s) => `${s.e.id}:${s.type}`).sort().join('|');
    if (tried.has(key)) return;
    tried.add(key);
    const a = arrange(c, r, set);
    if (!a) return;
    if (set.every((s) => s.type === s.e.type)) sets.push({ r, set, poses: a.poses });
    offer(set, a, found);
  };
  const offer = (set: readonly { e: FurnitureEntity; type: FurnitureEntity['type'] }[], a: { poses: Pose[]; cost: number }, to: Candidate[]) => {
    const next: FurnitureEntity[] = set.flatMap((s, i) => {
      const p = a.poses[i]!;
      return p.cx === s.e.cx && p.cy === s.e.cy && p.rot === s.e.rot && p.type === s.e.type ? [] : [{ ...s.e, cx: p.cx, cy: p.cy, rot: p.rot, type: p.type }];
    });
    if (!next.length) return;
    const swaps = next.filter((n) => n.type !== (c.d.entities[n.id] as FurnitureEntity).type);
    const moves = next.filter((n) => !swaps.includes(n));
    const label = [moves.length ? `Move the ${list(moves.map((n) => name(n.type)))}` : '', swaps.length ? `${moves.length ? 'use' : 'Use'} a ${list(swaps.map((n) => name(n.type)))} instead of the ${list(swaps.map((n) => name((c.d.entities[n.id] as FurnitureEntity).type)))}` : ''].filter(Boolean).join(' and ');
    to.push({ next: put(c.d, ...next), label, score: a.cost, asks: swaps.length > 0 });
  };
  for (const e of free) {
    const r = roomOf(e);
    if (!r) continue;
    const near = r.furniture.filter((x) => x.id !== e.id && !x.locked).map((x) => ({ x, at: dist(furnitureRect(x), furnitureRect(e)) })).filter((q) => q.at < 1500).sort((p, q) => p.at - q.at || p.x.id.localeCompare(q.x.id)).map((q) => q.x);
    const same = (xs: readonly FurnitureEntity[]) => xs.map((x) => ({ e: x, type: x.type }));
    attempt(r, same([e]));
    for (const x of near.slice(0, 4)) attempt(r, same([e, x]));
    if (near.length > 1) attempt(r, same([e, ...near.slice(0, 2)]));
    if (near.length > 2) attempt(r, same([e, ...near.slice(0, 3)]));
    // advice about where it stands is no reason for a smaller one
    if (c.x.rule === 'livable.backs') continue;
    // a smaller fixture of the same use; a second shower is no use to a room that has one
    for (const x of [e, ...near.slice(0, 3)]) for (const t of SMALLER[x.type] ?? []) if (!(/^bathtub/.test(x.type) && /^shower/.test(t) && r.furniture.some((q) => /^shower/.test(q.type)))) attempt(r, [...(x === e ? [] : [{ e, type: e.type }]), { e: x, type: t }, ...near.filter((n) => n !== x).slice(0, 1).map((n) => ({ e: n, type: n.type }))]);
    // what belongs where people sit, and stands in a room of its own use: into that room
    if (SITTING.test(e.type) && !['living', 'kitchen', 'theater'].includes(r.kind))
      for (const q of c.f.rooms.filter((x) => x.room.levelId === r.room.levelId && ['living', 'kitchen', 'theater'].includes(x.kind))) {
        const a = arrange(c, q, [{ e, type: e.type }]);
        const p = a?.poses[0];
        if (p) found.push({ next: put(c.d, { ...e, cx: p.cx, cy: p.cy, rot: p.rot }), label: `Move the ${name(e.type)} to ${q.name}`, score: OTHER_ROOM + a.cost });
      }
  }
  const again = () => {
    const out: Candidate[] = [];
    for (const { r, set, poses } of sets) {
      const not = [poses];
      for (let n = 0; n < 2; n++) {
        const a = arrange(c, r, set, not);
        if (!a) break;
        not.push(a.poses);
        offer(set, a, out);
      }
    }
    return out;
  };
  return { found, again };
}
/**
 * Pipes of the floor above that run where they cannot: the bathroom or kitchen they come from with its fixtures along
 * the opposite wall, so that they go down on the other side.
 */
function otherWall(c: Ctx): Solved {
  const levelId = c.d.levels[c.d.levels.findIndex((l) => l.id === c.x.levelId) + 1]?.id;
  if (!levelId) return { found: [] };
  const wet = new Set(plumbingPlan(c.d).fixtures.filter((q) => q.levelId === levelId && q.drainIn > 0).map((q) => q.id));
  const rooms = c.f.rooms.filter((r) => r.room.levelId === levelId && r.furniture.some((e) => wet.has(e.id)));
  const found: Candidate[] = [];
  let locked = false;
  for (const r of rooms) {
    // a kitchen in a large room keeps its other furniture; a bathroom is turned whole
    const items = r.furniture.filter((e) => r.kind === 'bathroom' || wet.has(e.id) || KITCHEN_RUN.test(e.type));
    if (items.some((e) => e.locked)) { locked = true; continue; }
    const b = r.room.bounds;
    for (const [x, y] of [[true, false], [false, true], [true, true]] as const) {
      const turned = items.map((e): FurnitureEntity => ({ ...e, cx: x ? b.minX + b.maxX - e.cx : e.cx, cy: y ? b.minY + b.maxY - e.cy : e.cy, rot: ((e.rot % 180 === 0 ? y : x) ? (e.rot + 180) % 360 : e.rot) as FurnitureEntity['rot'] }));
      found.push({ next: put(c.d, ...turned), label: `Put the fixtures of ${r.name} along the opposite wall${x && y ? 's' : ''}`, score: 1e4 + items.length * 100 + (x && y ? 50 : 0), asks: true });
    }
  }
  return { found, ...(locked && !found.length ? { why: 'The fixtures upstairs are locked. Unlock them, or change the layout yourself.' } : {}) };
}
const KITCHEN_RUN = /^(counter|sink|stove|fridge|dishwasher|pantry)/;
const SITTING = /^(sofa|loveseat|armchair|recliner|coffeeTable|tvStand)/i;
/** tried after every way to keep it in its room */
const OTHER_ROOM = 1e5;

/** how far something is moved aside to let people past, mm */
const ASIDE_MM = 3000;
const ASIDE_STEP_MM = 100;
/** walks tried for one finding */
const WALKS = 40;
/** the item covers part of the opening itself, in the thickness of the wall */
function inDoorway(d: Design, o: RoomFacts['openings'][number]['o'], e: FurnitureEntity): boolean {
  const p = o.hostId === null ? null : openingPlacement(o, openingHost(d, o));
  if (!p) return false;
  const line = { minX: Math.min(p.a.x, p.b.x) - 1, maxX: Math.max(p.a.x, p.b.x) + 1, minY: Math.min(p.a.y, p.b.y) - 1, maxY: Math.max(p.a.y, p.b.y) + 1 };
  return overlap(furnitureRect(e), line);
}
/** Move what stands in the way aside, a table with its chairs, the least that opens it. */
function clearWay(c: Ctx): Solved {
  const found: Candidate[] = [];
  const blockers = c.x.ids.map((id) => c.d.entities[id]!).filter((e): e is FurnitureEntity => e.kind === 'furniture');
  if (!blockers.length) return { found, why: 'No single item is in the way: the door, a wall or the room itself has to change.' };
  if (blockers.every((e) => e.locked)) return { found, why: 'The items it is about are locked. Unlock them, or change the layout yourself.' };
  const blocked = c.f.rooms.find((r) => r.room.key === c.x.rooms[0]?.key);
  if (!blocked) return { found };
  const es = Object.values(c.d.entities);
  const tries: { set: FurnitureEntity[]; mm: number; swap?: string }[] = [];
  const seen = new Set<string>();
  for (const e of blockers) {
    const r = c.f.rooms.find((q) => q.furniture.some((x) => x.id === e.id));
    if (!r) continue;
    const table = /^dining(Table|Chair)/.test(e.type) ? r.furniture.filter((x) => x.type.startsWith('diningTable')).sort((a, b) => dist(furnitureRect(a), furnitureRect(e)) - dist(furnitureRect(b), furnitureRect(e)))[0] : undefined;
    const set = table ? [table, ...r.furniture.filter((x) => x.type === 'diningChair' && dist(furnitureRect(x), furnitureRect(table)) < 600)] : [e];
    const key = set.map((x) => x.id).sort().join();
    if (seen.has(key) || set.some((x) => x.locked)) continue;
    seen.add(key);
    const ids = new Set(set.map((x) => x.id));
    const floor = r.finished?.rects ?? r.room.rects;
    const lost = (q: Rect) => area(q) - floor.reduce((s, p) => s + intersectionArea(p, q), 0);
    const spare = Math.max(1, ...set.map((x) => lost(furnitureRect(x))));
    const fixed = es.flatMap((x) => (x.levelId !== e.levelId || ids.has(x.id) ? [] : x.kind === 'wall' ? [wallObstacle(x, 0)] : x.kind === 'furniture' ? [furnitureRect(x)] : x.kind === 'outdoor' && x.type === 'stairsInterior' ? [entityRect(c.d, x)!] : []));
    const openings = r.openings.flatMap((o) => (o.o.hostId !== null ? [o.o as HostedOpening] : []));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      for (let mm = ASIDE_STEP_MM; mm <= ASIDE_MM; mm += ASIDE_STEP_MM) {
        const moved = set.map((x) => ({ ...x, cx: Math.round(x.cx + dx * mm), cy: Math.round(x.cy + dy * mm) }));
        const rects = moved.map((x) => furnitureRect(x));
        if (rects.some((q) => lost(q) > spare || fixed.some((s) => overlap(s, q)))) continue;
        if (openings.some((o) => inFrontOf(c.d, o, moved, 0, true).length)) continue;
        tries.push({ set: moved, mm });
      }
  }
  const was = roomParts(c.d, blocked);
  let left = WALKS;
  for (const t of tries.sort((a, b) => a.mm - b.mm)) {
    if (found.length >= 4 || --left < 0) break;
    const next = put(c.d, ...t.set);
    const n = roomParts(next, blocked);
    if (n === 0 || (was > 0 && n >= was)) continue;
    const names = [...new Set(t.set.map((x) => FURNITURE_DEFS[x.type].label.toLowerCase()))];
    found.push({ next, label: `Move the ${t.set.length > 1 ? `${names[0]} and its chairs` : names[0]} ${formatLength(t.mm, c.d.units)} aside`, score: t.mm + (t.set.length - 1) * 50 });
  }
  // it stands in the doorway itself, and beside it there is no room, as in a hall: into a room the doorway joins
  const into = (most: number, adrift: boolean) => blockers.filter((e) => !e.locked).flatMap((e) => c.f.rooms.filter((r) => r.openings.some((o) => o.passage && !o.outside && inDoorway(c.d, o.o, e))).flatMap((r) => {
    const not: Pose[][] = [];
    while (not.length < most) {
      const a = arrange(c, r, [{ e, type: e.type }], not, INTO_MM, adrift);
      if (!a) break;
      not.push(a.poses);
    }
    return not.flatMap(([p]): Candidate[] => (p!.cx === e.cx && p!.cy === e.cy ? [] : [{ next: put(c.d, { ...e, cx: p!.cx, cy: p!.cy, rot: p!.rot }), label: `Move the ${FURNITURE_DEFS[e.type].label.toLowerCase()} out of the doorway, into ${r.name}`, score: OTHER_ROOM + Math.hypot(p!.cx - e.cx, p!.cy - e.cy) }]));
  }));
  found.push(...into(1, false));
  // moved out of one way it must not stand in another: what is out of reach with it, and would not be without it
  let without: Set<string> | null = null;
  const still = (after: readonly Finding[]) => {
    const shut = after.filter((a) => a.rule === 'access.item');
    if (!shut.length) return null;
    const ids = new Set(blockers.map((e) => e.id));
    without ??= new Set(findings({ ...c.d, entities: Object.fromEntries(Object.entries(c.d.entities).filter(([id]) => !ids.has(id))) }, { ...c.o, facts: undefined, trial: true }).filter((a) => a.rule === 'access.item').flatMap((a) => a.ids));
    return shut.find((a) => a.ids.some((id) => !ids.has(id) && !without!.has(id)))?.text ?? null;
  };
  // with no better place, the way in alone is worth it
  return { found: found.map((q) => ({ ...q, still })), again: () => into(INTO_TRIES, true).map((q) => ({ ...q, still })), last: () => found };
}

/**
 * A doorway where furniture stands now, and that room's furniture stood another way so that the doorway is free.
 * The same things in the same room; nothing locked is moved.
 */
function throughFurniture(c: Ctx, from: readonly RoomFacts[], to: readonly RoomFacts[], blocked: Connections['blocked']): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const b of blocked.slice(0, 4)) {
    const at = b.between.filter((r) => b.items.some((e) => r.furniture.some((x) => x.id === e.id)));
    const key = at.map((r) => r.room.key).join();
    if (at.length !== 1 || seen.has(key) || at[0]!.furniture.some((e) => e.locked)) continue;
    seen.add(key);
    const room = at[0]!;
    const other = b.between.find((r) => r !== room)!;
    const ids = new Set(room.furniture.map((e) => e.id));
    // where a doorway could go if the room were empty
    const empty: Design = { ...c.d, entities: Object.fromEntries(Object.entries(c.d.entities).filter(([id]) => !ids.has(id))) };
    // it is still the room it was, though nothing stands in it now
    const bare = designFacts(empty);
    const g: Facts = { ...bare, rooms: bare.rooms.map((r) => (r.room.key === room.room.key ? { ...r, kind: room.kind, name: room.name } : r)) };
    const same = (rs: readonly RoomFacts[]) => g.rooms.filter((r) => rs.some((q) => q.room.key === r.room.key));
    const ways = connectionsBetween(g, same(from), same(to)).ways.filter((w) => [room, other].every((r) => w.between.some((q) => q.room.key === r.room.key)));
    for (const [i, w] of ways.slice(0, 6).entries()) {
      const next: Design = { ...w.next, entities: { ...w.next.entities, ...Object.fromEntries(room.furniture.map((e) => [e.id, e])) } };
      const f = designFacts(next);
      const r = f.rooms.find((q) => q.furniture.some((e) => ids.has(e.id)));
      if (!r) continue;
      const free = (items: readonly FurnitureEntity[]) => !items.some((e) => overlap(furnitureRect(e), w.free));
      const sets = [...arrangeBedroom(next, f, r, null, 12).map((a) => a.items), ...[resettled(next, r, new Set(b.items.map((e) => e.id)))].flatMap((x) => (x ? [x] : []))].filter(free);
      for (const items of sets.slice(0, 2)) {
        const moved = items.filter((e) => { const was = c.d.entities[e.id] as FurnitureEntity; return was.cx !== e.cx || was.cy !== e.cy || was.rot !== e.rot; });
        out.push({
          next: put(next, ...items),
          label: `Stand the furniture of ${room.name} another way and ${w.door ? `put a door${w.steel ? ' through the steel' : ''}` : `open a ${formatLength(914, c.d.units)} doorway`} between ${room.name} and ${other.name}`,
          score: (w.private ? 5000 : 0) + (w.steel ? c.w.steel : 0) + 1000 + i * 10 + moved.length,
          asks: true,
          affects: [
            ...(w.steel ? ['It cuts the steel side walls of both containers. It stays marked as preliminary until a structural engineer has designed the frame around it.'] : []),
            ...(w.private ? [`People would walk through ${w.between.filter((q) => q.kind === 'bedroom' || q.kind === 'bathroom').map((q) => q.name).join(' and ')} to get there.`] : []),
          ],
        });
      }
    }
  }
  return out.slice(0, 10);
}

/** One more shower room in a free corner, for the bedrooms of a floor that have no toilet near. Always the owner's choice. */
function anotherBath(c: Ctx, rooms: readonly RoomFacts[], farMm: number): Candidate[] {
  if (c.o.sameRooms || !rooms.length || rooms.some((r) => r.room.levelId !== rooms[0]!.room.levelId)) return [];
  return newBathrooms(c.d, c.f, rooms, farMm, fixtureLimits(c.o)).map((b): Candidate => {
    // with the light, the fan and the outlet of a bathroom, when the home has them laid out
    const auto = Object.values(c.d.entities).some((e) => e.kind === 'device' && e.auto && (HOLDS.has(e.type) || e.circuit));
    return {
      next: auto ? laidOut(b.next, false) : b.next,
      label: `Build a shower room in the ${b.place.corner} of ${b.from.name}`,
      score: 8000 + b.score,
      asks: true,
      affects: [
        `${b.from.name} gets smaller by about ${formatArea((b.place.rect.maxX - b.place.rect.minX) * (b.place.rect.maxY - b.place.rect.minY), c.d.units)}.`,
        `Water, a drain and an exhaust fan have to get there${b.place.toPipesMm === null ? '' : `: the nearest drain is about ${formatLength(Math.round(b.place.toPipesMm / 304.8) * 304.8, c.d.units)} away`}. A plumber confirms the route.`,
        'The walls are inner partitions: no steel is cut and they carry nothing.',
      ],
    };
  });
}
/** A home where a bedroom is far on foot from any toilet. */
function nearerToilet(c: Ctx): { found: Candidate[]; why?: string } {
  const mine = c.f.rooms.filter((r) => c.x.rooms.some((q) => q.key === r.room.key));
  const floors = c.d.levels.map((l) => mine.filter((r) => r.room.levelId === l.id)).filter((x) => x.length);
  if (floors.length > 1) return { found: [], why: `Bedrooms on ${floors.length} floors are far from a toilet, and one more bathroom is not enough for all of them. Where they go is yours to decide.` };
  const found = anotherBath(c, floors[0] ?? [], TOILET_FAR_MM);
  return { found, ...(found.length ? {} : { why: `No free corner has room for a shower room with a shower, a toilet and a basin. Furniture would have to move, or a room give up floor.` }) };
}

/** A design with a part added, its outlets and lights laid out again when the program laid them out before. */
export const withServices = (d: Design, next: Design): Design => (Object.values(d.entities).some((e) => e.kind === 'device' && e.auto && (HOLDS.has(e.type) || e.circuit)) ? laidOut(next, false) : next);

/** A floor in parts joined by one more container on the roof of one below. Always the owner's choice. */
function joinedFloor(c: Ctx): { found: Candidate[]; why?: string } {
  const none = 'No container below lies free between the parts, with a wall of a common room at both its ends. A bridge without a container under it is for an engineer to design; upper containers would have to move for any other way.';
  if (c.o.sameRooms) return { found: [], why: none };
  const levels = new Set(c.f.rooms.filter((r) => c.x.rooms.some((q) => q.key === r.room.key)).map((r) => r.room.levelId));
  const parts = floorParts(c.f).filter((x) => levels.has(x.levelId));
  const feet = (mm: number) => formatLength(Math.round(mm / 304.8) * 304.8, c.d.units);
  const stays = 'Both stairs stay: whether one of them could go is a question of the ways out in a fire, for the building department.';
  const outdoors = parts.flatMap((x) => floorWalks(c.d, c.f, x).map((w, i): Candidate => {
    const at = containerRect(w.on);
    return {
      next: withServices(c.d, w.next),
      label: `Join the parts of the ${c.f.levelName(x.levelId)} floor with a covered deck${w.on.label ? ` on top of ${w.on.label}` : ''}`,
      score: 9500 + i,
      asks: true,
      affects: [
        ...(w.walkMm === null || x.walkMm === null ? [] : [`From the head of one stair to that of the other it is a walk of about ${feet(w.walkMm)} on that floor, ${feet(w.outdoorsMm)} of it outdoors, instead of ${feet(x.walkMm)} over the floor below.`]),
        `A deck and a roof over it, about ${formatArea((at.maxX - at.minX) * (at.maxY - at.minY), c.d.units)} each, with guards and two outside doors. No further container and no more indoor floor.`,
        'The way is outdoors: wind, rain, snow and cold are felt on it, and both doors have to be locked at night.',
        'The deck stands on the roof of the container below. A structural engineer designs how it is carried at the frame, and the cuts for the doors; the roof below has to stay tight and drained.',
        stays,
      ],
    };
  }));
  const found = [...parts.flatMap((x) => floorLinks(c.d, c.f, x).map((l, i): Candidate => {
    const at = containerRect(l.on);
    const walk = walkOnFloor(designFacts(l.next), x);
    return {
      next: withServices(c.d, l.next),
      label: `Join the parts of the ${c.f.levelName(x.levelId)} floor with one more container${l.on.label ? ` on top of ${l.on.label}` : ''}`,
      score: 9000 + i,
      asks: true,
      affects: [
        ...(walk === null || x.walkMm === null ? [] : [`From the head of one stair to that of the other it is a walk of about ${feet(walk)} on that floor, instead of ${feet(x.walkMm)} over the floor below.`]),
        `One more container, about ${formatArea((at.maxX - at.minX) * (at.maxY - at.minY), c.d.units)} outside, with its delivery, crane lift, insulation and finishes.`,
        `Two openings through steel, the narrower one ${formatLength(l.wideMm, c.d.units)} wide. They stay marked as preliminary until a structural engineer has designed them, and what the container below and the foundation carry.`,
        `${CLOSETS} closets along its outer side, for linen, coats and cleaning things; the rest is hall. Take them out if you want it for something else.`,
        'It closes part of the view over the roof below, and takes that roof away as a terrace.',
        stays,
      ],
    };
  })), ...outdoors];
  return { found, ...(found.length ? {} : { why: none }) };
}

/** A door or an opening that joins the rooms a finding is about with the rest of the home. Always the owner's choice. */
function connect(c: Ctx): { found: Candidate[]; why?: string } {
  const keys = new Set(c.x.rooms.map((r) => r.key));
  const mine = c.f.rooms.filter((r) => keys.has(r.room.key));
  const groups = roomsIndoors(c.f);
  const own = groups.filter((g) => g.some((r) => mine.includes(r))).flat();
  const from = own.length ? own : mine;
  const rest = c.f.rooms.filter((r) => !from.includes(r));
  // where there is a toilet, when it is a toilet that is missed
  const to = c.x.rule.startsWith('rooms.') ? groups.filter((g) => !g.some((r) => from.includes(r)) && g.some((r) => r.furniture.some((e) => e.type === 'toilet'))).flat() : rest;
  const { ways, blocked } = connectionsBetween(c.f, from, to);
  const found = ways.slice(0, 10).map((w, i): Candidate => {
    const [a, b] = w.between.map((r) => r.name);
    return {
      next: w.next,
      label: `${w.door ? `Put a door${w.steel ? ' through the steel' : ''}` : `Open a ${formatLength(914, c.d.units)} doorway`} between ${a} and ${b}`,
      score: (w.private ? 5000 : 0) + (w.steel ? c.w.steel : 0) + i,
      asks: true,
      affects: [
        ...(w.steel ? ['It cuts the steel side walls of both containers. It stays marked as preliminary until a structural engineer has designed the frame around it.'] : []),
        ...(w.private ? [`People would walk through ${w.between.filter((r) => r.kind === 'bedroom' || r.kind === 'bathroom').map((r) => r.name).join(' and ')} to get there.`] : []),
      ],
    };
  });
  const [b] = blocked;
  /** what is left to the owner, with a place for another shower room when a toilet is missed and one fits */
  const other = () => {
    const p = c.x.rule.startsWith('rooms.') ? bathroomPlace(c.d, c.f, mine, 30_000) : null;
    if (!p) return 'A corridor, another place for a container, smaller furniture, or a second bathroom would be needed: that is yours to decide.';
    const len = (mm: number) => formatLength(mm, c.d.units);
    return `A second bathroom would do: as drawn, a shower room of ${len(SMALL_BATH.shortMm)} by ${len(SMALL_BATH.longMm)} fits in the ${p.corner} of ${p.room.name}. That is yours to decide.`;
  };
  if (!found.length) found.push(...throughFurniture(c, from, to, blocked));
  // a room more only where no way to the one that is there can be made
  if (!found.length && c.x.rule.startsWith('rooms.')) found.push(...anotherBath(c, mine, 30_000));
  // the furniture was stood another way for it above: when that gave nothing, moving it by hand gives nothing either
  if (!found.length && b) return { found, why: `${b.between[0].name} and ${b.between[1].name} share a wall where a doorway could go, but the ${list([...new Set(b.items.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase()))])} ${b.items.length > 1 ? 'stand' : 'stands'} there, and no other way to stand the furniture of that room leaves space to walk through. ${other()}` };
  return { found, ...(found.length ? {} : { why: `The rooms do not share a wall with free floor on both sides. ${other()}` }) };
}

/* ------------------------------------------------------------------ doors and windows */

/** Slide an opening along its wall, the least first; a steel wall is then cut elsewhere. */
function slide(c: Ctx, o: HostedOpening, clear: boolean, most = 5): Candidate[] {
  if (o.locked) return [];
  const host = c.d.entities[o.hostId];
  if (host?.kind !== 'container' && host?.kind !== 'wall') return [];
  const [lo, hi] = hostSpan(host, o.side);
  const mates = Object.values(c.d.entities).filter((x): x is HostedOpening => x.kind === 'opening' && x.hostId === o.hostId && x.id !== o.id && (host.kind === 'wall' || x.side === o.side));
  const furniture = Object.values(c.d.entities).filter((x): x is FurnitureEntity => x.kind === 'furniture' && x.levelId === o.levelId);
  const stoves = furniture.filter((x) => x.type === 'stove');
  const joined = Object.values(c.d.entities).filter((x) => x.kind === 'container' && x.id !== o.hostId && x.levelId === o.levelId) as ContainerEntity[];
  const out: Candidate[] = [];
  const what = OPENING_DEFS[o.type].label.toLowerCase();
  const steel = host.kind === 'container';
  const crossWalls = Object.values(c.d.entities).flatMap((x) => (x.kind === 'wall' && x.levelId === o.levelId && x.id !== o.hostId ? [expand(wallObstacle(x, 0), 20)] : []));
  const was = openingPlacement(o, host);
  for (let s = 0; s <= hi - lo && out.length < most; s += 20)
    for (const k of s ? [s, -s] : [0]) {
      const at = Math.round(o.offsetMm + k);
      const [a, b] = [at - o.widthMm / 2, at + o.widthMm / 2];
      if (a < lo - 1 || b > hi + 1) continue;
      if (mates.some((m) => Math.abs(m.offsetMm - at) < (m.widthMm + o.widthMm) / 2 + 100)) continue;
      const moved = { ...o, offsetMm: at };
      if (clear && inFrontOf(c.d, moved, furniture, 0, true).some((p) => p.kind === 'door' || !UNDER_WINDOW.has((c.d.entities[p.furnitureId] as FurnitureEntity).type))) continue;
      // a window that reaches over a stove leaves no wall for its hood; a little beside it as well
      if (clear && stoves.length && inFrontOf(c.d, { ...moved, widthMm: o.widthMm + 100 }, stoves, 0, true).length) continue;
      const p = openingPlacement(moved, host);
      if (!p) continue;
      // not across an inner wall, and in the same room
      const span = expand({ minX: Math.min(p.a.x, p.b.x), maxX: Math.max(p.a.x, p.b.x), minY: Math.min(p.a.y, p.b.y), maxY: Math.max(p.a.y, p.b.y) }, 120);
      if (steel && crossWalls.some((w) => overlap(w, span))) continue;
      if (steel && joined.some((j) => overlap(expand(containerRect(j), -5), { minX: Math.min(p.a.x, p.b.x) + p.normal.x * 60 - 1, maxX: Math.max(p.a.x, p.b.x) + p.normal.x * 60 + 1, minY: Math.min(p.a.y, p.b.y) + p.normal.y * 60 - 1, maxY: Math.max(p.a.y, p.b.y) + p.normal.y * 60 + 1 }))) continue;
      if (was && steel && !sameRoom(c, o, was.center, p.center, p.normal)) continue;
      out.push({ next: put(c.d, moved), label: `Slide the ${what} ${formatLength(Math.abs(k), c.d.units)} along its wall`, score: Math.abs(k) + (steel ? c.w.steel : 0) });
      s += 180;
      break;
    }
  return out;
}
/** The last way for an opening in steel that is gone: take it out as well. The check then says whether a room needed it. */
function takenOut(c: Ctx, o: HostedOpening): Candidate[] {
  if (o.locked) return [];
  const entities = { ...c.d.entities };
  delete entities[o.id];
  return [{ next: { ...c.d, entities }, label: `Take the ${OPENING_DEFS[o.type].label.toLowerCase()} out: the steel it was in is removed`, score: 1e6, affects: ['Nothing takes its place. A window or door elsewhere is yours to add.'] }];
}
/** Of two openings in one place of a shared wall, one goes: the plain cut-out; between two doors or windows the owner says. */
function onceOnly(c: Ctx): { found: Candidate[] } {
  const two = openingsOf(c);
  return {
    found: two.flatMap((o) => {
      const stays = two.find((q) => q.id !== o.id);
      if (o.locked || !stays) return [];
      const entities = { ...c.d.entities };
      delete entities[o.id];
      const [gone, left] = [o, stays].map((q) => OPENING_DEFS[q.type].label.toLowerCase());
      const plain = o.type === 'cutout';
      return [{ next: { ...c.d, entities }, label: `Take the ${gone} out: the ${left} in the same place goes through both walls`, score: plain ? 0 : c.w.swap, asks: !plain && stays.type !== o.type }];
    }),
  };
}
/** a point just inside both places lies in one room */
function sameRoom(c: Ctx, o: HostedOpening, a: Pt, b: Pt, n: Pt): boolean {
  const inn = (p: Pt) => c.f.rooms.find((r) => r.room.levelId === o.levelId && r.room.rects.some((q) => p.x - n.x * 350 > q.minX && p.x - n.x * 350 < q.maxX && p.y - n.y * 350 > q.minY && p.y - n.y * 350 < q.maxY));
  return inn(a) === inn(b);
}
const openingsOf = (c: Ctx) => c.x.ids.map((id) => c.d.entities[id]!).filter((e): e is HostedOpening => e.kind === 'opening' && e.hostId !== null);

function beforeOpening(c: Ctx): { found: Candidate[]; why?: string } {
  const items = moveItems(c);
  const o = openingsOf(c)[0];
  return { found: [...items.found, ...(o ? slide(c, o, true) : [])], ...(items.why ? { why: items.why } : {}) };
}

function tooHigh(c: Ctx): { found: Candidate[] } {
  const found: Candidate[] = [];
  for (const o of openingsOf(c)) {
    if (o.locked) continue;
    const host = c.d.entities[o.hostId]!;
    const H = Math.min(...c.f.rooms.filter((r) => r.openings.some((x) => x.o.id === o.id) || (host.kind === 'container' && r.room.containerIds.includes(host.id))).map((r) => r.ceilingMm));
    if (!Number.isFinite(H)) continue;
    const what = OPENING_DEFS[o.type].label.toLowerCase();
    const sill = Math.floor(H - o.heightMm - 60);
    if (OPENING_DEFS[o.type].kind === 'window' && sill >= 300) found.push({ next: put(c.d, { ...o, sillMm: sill }), label: `Lower the ${what}`, score: o.sillMm - sill });
    const h = Math.floor(H - o.sillMm - 60);
    if (h >= 300 && (OPENING_DEFS[o.type].kind === 'window' || h >= 2000)) found.push({ next: put(c.d, { ...o, heightMm: h }), label: `Use a lower ${what}`, score: c.w.swap + o.heightMm - h, asks: true });
  }
  return { found };
}

/** A door that slides into a wall with something in it, changed to one that does not. */
function otherDoor(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  for (const o of openingsOf(c)) {
    if (o.locked || resolveDoor(o)?.operation !== 'pocket') continue;
    const flipped = { ...o, door: { ...o.door, hinge: resolveDoor(o)!.hinge === 'end' ? ('start' as const) : ('end' as const) } };
    found.push({ next: put(c.d, flipped), label: 'Slide the pocket door into the wall on its other side', score: 100 });
    for (const [type, words] of [['barnDoor', 'barn door'], ['door', 'hinged door']] as const) {
      if (!OPENING_DEFS[type]) continue;
      found.push({ next: put(c.d, { ...bare(o, 'door'), type }), label: `Use a ${words} instead of the pocket door`, score: c.w.swap + (type === 'door' ? 200 : 0), asks: true, affects: ['Another kind of door is bought: its price and hardware differ.'] });
    }
  }
  const items = moveItems(c);
  return { found: [...found, ...items.found] };
}

/** A door that swings over the landing of a stair: hung on its other side, farther along, or one that slides. */
function offTheStairs(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  for (const o of openingsOf(c)) {
    if (o.locked) continue;
    const door = resolveDoor(o);
    if (door?.operation === 'swing') found.push({ next: put(c.d, { ...o, door: { ...o.door, hinge: door.hinge === 'end' ? ('start' as const) : ('end' as const) } }), label: 'Hang the door on its other side', score: 50 });
    found.push(...slide(c, o, true));
    if (c.d.entities[o.hostId]?.kind === 'wall')
      for (const [type, words] of [['pocketDoor', 'pocket door'], ['barnDoor', 'barn door']] as const)
        found.push({ next: put(c.d, { ...bare(o, 'door'), type }), label: `Use a ${words} instead of the hinged door`, score: c.w.swap + (type === 'barnDoor' ? 200 : 0), asks: true, affects: ['Another kind of door is bought: its price and hardware differ.'] });
  }
  return found.length ? { found } : { found, why: 'The door is locked in its place.' };
}

/* ------------------------------------------------------------------ containers */

function apart(c: Ctx): { found: Candidate[]; why?: string } {
  const [a, b] = c.x.ids.map((id) => c.d.entities[id]!).filter((e): e is ContainerEntity => e.kind === 'container');
  if (!a || !b) return { found: [] };
  const found: Candidate[] = [];
  const joined = new Set(Object.values(c.d.entities).flatMap((e) => (e.kind === 'join' ? [e.a, e.b] : [])));
  for (const [m, s] of [[b, a], [a, b]] as const) {
    if (m.locked) continue;
    const [r, q] = [containerRect(m), containerRect(s)];
    for (const [dx, dy] of [[q.maxX - r.minX, 0], [q.minX - r.maxX, 0], [0, q.maxY - r.minY], [0, q.minY - r.maxY]] as const) {
      const ids = withContents(c.d, [m.id]);
      const es = ids.map((id) => c.d.entities[id]!).filter((e) => !e.locked).map((e): Entity => (e.kind === 'wall' ? { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy } : 'cx' in e ? ({ ...e, cx: e.cx + dx, cy: e.cy + dy } as Entity) : e));
      found.push({ next: put(c.d, ...es), label: `Move ${containerLabel(m)} ${formatLength(Math.abs(dx + dy), c.d.units)} ${dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'}, with everything in it`, score: Math.abs(dx + dy) + (joined.has(m.id) ? 5000 : 0) });
    }
  }
  return { found, ...(a.locked && b.locked ? { why: 'Both containers are locked. Unlock one of them.' } : {}) };
}

/* ------------------------------------------------------------------ systems */

const layout = (hvac: boolean) => (c: Ctx): { found: Candidate[] } => ({ found: [{ next: laidOut(c.d, hvac), label: hvac ? 'Lay out heating, cooling and exhaust air' : 'Lay out the electrical devices', score: 0, trims: 3, affects: [hvac ? 'Sizes stay open: a contractor calculates them.' : 'Placed by planning habit: an electrician confirms places, circuits and sizes.'] }] });

/** the kind of device each electrical finding is short of */
const LACKS: Readonly<Record<string, (e: DeviceEntity) => boolean>> = {
  'electrical.no-panel': (e) => e.type === 'panel',
  'electrical.no-outlet': (e) => deviceDef(e.type).group === 'outlet' && e.type !== 'network',
  'electrical.no-light': (e) => deviceDef(e.type).group === 'light',
  'electrical.no-switch': (e) => deviceDef(e.type).group === 'switch',
  'electrical.no-smoke-alarm': (e) => e.type === 'smokeAlarm',
  'electrical.appliance': (e) => (deviceDef(e.type).group === 'outlet' && e.type !== 'network') || e.type === 'connection240',
};
/** the same for heating, cooling and ventilation; bathroom fans come with the electrical layout */
const LACKS_AIR: Readonly<Record<string, (e: DeviceEntity) => boolean>> = {
  'hvac.unserved': (e) => e.type === 'miniSplit' || e.type === 'supplyGrille',
  'hvac.no-outdoor': (e) => e.type === 'heatPump',
  'hvac.no-hood': (e) => e.type === 'rangeHood',
  'hvac.airless': (e) => e.type === 'exhaustFan',
  'hvac.no-fan': (e) => e.type === 'exhaustFan',
  'plumbing.no-heater': (e) => e.type === 'tanklessHeater',
};
/** Only the devices a finding is short of, from the full layout; everything already there stays as it is. */
function missingDevices(c: Ctx): Candidate[] {
  const air = LACKS_AIR[c.x.rule];
  const lacks = LACKS[c.x.rule] ?? air;
  if (!lacks) return [];
  // a fan alone, where nothing electrical is laid out yet, would only hide that everything else is missing
  if (/airless|no-fan/.test(c.x.rule) && !Object.values(c.d.entities).some((e) => e.kind === 'device' && deviceDef(e.type).group !== 'hvac')) return [];
  const full = laidOut(c.d, !!air && !/airless|no-fan/.test(c.x.rule));
  const rooms = c.f.rooms.filter((r) => c.x.rooms.some((x) => x.key === r.room.key)).map((r) => r.room);
  const reach = c.x.ids.flatMap((id) => { const e = c.d.entities[id]; return e?.kind === 'furniture' ? [{ levelId: e.levelId, r: expand(furnitureRect(e), 1200) }] : []; });
  const add = Object.values(full.entities).filter((e): e is DeviceEntity => {
    if (e.kind !== 'device' || !lacks(e) || c.d.entities[e.id]) return false;
    if (reach.length) return reach.some((q) => q.levelId === e.levelId && containsPt(q.r, { x: e.cx, y: e.cy }));
    if (!rooms.length) return true;
    const f = deviceDef(e.type).mount === 'wall' ? facing(e.rot) : { x: 0, y: 0 };
    return rooms.includes(roomOf(c.f.rooms.map((r) => r.room), e.levelId, { x: e.cx + f.x * 150, y: e.cy + f.y * 150 })!);
  });
  if (!add.length) return [];
  const n = add.length;
  return [{ next: put(c.d, ...add), label: `Add the ${n === 1 ? deviceDef(add[0]!.type).label.toLowerCase() : `${n} missing devices`}`, score: 0, affects: [c.x.rule === 'plumbing.no-heater' ? 'Electric or gas is not decided, so its circuit or gas pipe, its vent and its size stay open.' : air ? 'Sizes stay open: a contractor calculates them.' : 'Placed by planning habit: an electrician confirms places, circuits and sizes.'] }];
}
/** A device in a door, behind a cupboard or off its wall: along the walls near it to where it can be used. */
function moveDevice(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  for (const id of c.x.ids) {
    const e = c.d.entities[id];
    if (e?.kind !== 'device' || e.locked || deviceDef(e.type).mount !== 'wall') continue;
    const test = placeTest(c.d, e.levelId);
    const room = c.f.rooms.find((r) => r.devices.includes(e));
    const others = Object.values(c.d.entities).filter((o): o is DeviceEntity => o.kind === 'device' && o.id !== id && o.levelId === e.levelId && deviceDef(o.type).mount === 'wall');
    const rooms = c.f.rooms.map((r) => r.room);
    const spots = runsClearOfPockets(c.d, e.levelId).flatMap((w) => {
      const half = deviceDef(e.type).size[0] / 2;
      const out: { next: DeviceEntity; far: number }[] = [];
      for (let t = w.from + half + 20; t <= w.to - half - 20; t += 50) {
        const p = runPoint(w, t);
        const next: DeviceEntity = { ...e, cx: Math.round(p.x), cy: Math.round(p.y), rot: w.rot };
        const far = Math.hypot(next.cx - e.cx, next.cy - e.cy);
        const f = facing(w.rot);
        if (far > 2500 || (room && roomOf(rooms, e.levelId, { x: p.x + f.x * 150, y: p.y + f.y * 150 }) !== room.room)) continue;
        if (test(next) || others.some((o) => Math.hypot(o.cx - next.cx, o.cy - next.cy) < 100)) continue;
        out.push({ next, far: far + (w.rot === e.rot ? 0 : 500) });
      }
      return out;
    });
    const best = spots.sort((a, b) => a.far - b.far)[0];
    // what a person placed is moved only when they say so
    if (best) found.push({ next: put(c.d, best.next), label: `Move the ${deviceDef(e.type).label.toLowerCase()} ${formatLength(Math.hypot(best.next.cx - e.cx, best.next.cy - e.cy), c.d.units)}`, score: 0, asks: !e.auto });
  }
  return { found, why: 'No free piece of wall was found near it in the same room. Move it yourself, or lay out electrical again.' };
}
/** What hangs from a ceiling or has a duct, at other places of its room: its run is drawn anew from there, and the check says which place helps. */
function elsewhere(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  for (const id of c.x.ids) {
    const e = c.d.entities[id];
    if (e?.kind !== 'device' || e.locked) continue;
    const def = deviceDef(e.type);
    const room = c.f.rooms.find((r) => r.devices.includes(e));
    // the same place, and out through another wall
    if (c.x.rule !== 'trades.ceiling-fixture-and-beam-line') {
      const run = (d: Design) => { const h = hvacPlan(d); const u = h.units.find((q) => q.id === id); return u && { at: h.ends.find((q) => q.mark === u.mark), mm: h.runs.filter((r) => r.from === u.mark && r.system !== 'lineset').reduce((s, r) => s + r.lengthMm, 0) }; };
      const now = run(c.d);
      for (const outRot of TURNS) {
        const next = put(c.d, { ...e, outRot });
        const q = run(next);
        if (!q?.at || !now?.at || q.at.side !== SIDES[outRot] || q.at.side === now.at.side) continue;
        found.push({ next, label: `Lead it out through the ${q.at.side.toLowerCase()} wall, about ${formatLength(q.mm, c.d.units)} of duct instead of ${formatLength(now.mm, c.d.units)}`, score: q.mm, asks: true, affects: ['A longer duct carries less air: the maker says how long it may be.'] });
      }
    }
    if (def.mount !== 'ceiling' || !room) continue;
    const test = placeTest(c.d, e.levelId);
    const others = room.devices.filter((o) => o !== e && deviceDef(o.type).mount === 'ceiling');
    const b = room.room.bounds;
    const spots: { next: DeviceEntity; far: number }[] = [];
    for (let x = b.minX + 300; x <= b.maxX - 300; x += 200)
      for (let y = b.minY + 300; y <= b.maxY - 300; y += 200) {
        const next: DeviceEntity = { ...e, cx: Math.round(x), cy: Math.round(y) };
        if (!room.room.rects.some((r) => containsPt(expand(r, -200), { x, y })) || test(next) || others.some((o) => Math.hypot(o.cx - x, o.cy - y) < 400)) continue;
        spots.push({ next, far: Math.hypot(x - e.cx, y - e.cy) });
      }
    // near ones first, and none beside another that was tried
    const kept: typeof spots = [];
    for (const s of spots.sort((p, q) => p.far - q.far)) if (kept.length < 10 && kept.every((k) => Math.hypot(k.next.cx - s.next.cx, k.next.cy - s.next.cy) > 700)) kept.push(s);
    for (const s of kept) found.push({ next: put(c.d, s.next), label: `Move the ${def.label.toLowerCase()} ${formatLength(s.far, c.d.units)} within ${room.name}`, score: s.far, asks: !e.auto });
  }
  const onWall = moveDevice(c);
  return { found: [...found, ...onWall.found], why: 'No other place in the same room avoids it. The run drawn is a scheme: the trades settle where it really goes.' };
}
/** first the least that helps, then the whole layout again */
/** to a free piece of wall nearby; what the program placed itself is laid out again where there is none */
function moveOrLayOut(c: Ctx): Solved {
  const { found, why } = moveDevice(c);
  const auto = c.x.ids.some((id) => { const e = c.d.entities[id]; return e?.kind === 'device' && e.auto && !e.locked; });
  return { found, ...(why ? { why } : {}), ...(auto ? { last: () => layout(false)(c).found } : {}) };
}
const least = (...full: boolean[]) => (c: Ctx): { found: Candidate[] } => ({ found: [...missingDevices(c), ...full.flatMap((h) => layout(h)(c).found.map((x) => ({ ...x, score: 100 })))] });

/** made when asked for, so a page that only reads names from here does not carry the engine */
/** A wider door in the same wall: as wide as is asked for, moved along the wall if it has to be. The owner decides, as it is another door to buy. */
function widerDoor(c: Ctx): { found: Candidate[]; why?: string } {
  const need = Math.max(c.d.access ? accessLimits(c.d.access).doorMm : 0, c.d.body?.shoulderMm ? c.d.body.shoulderMm + ELBOW_MM : 0);
  if (!need) return { found: [] };
  return {
    found: openingsOf(c).flatMap((o) => {
      for (const inch of [32, 34, 36, 38, 40, 42, 48, 60, 64, 72, 80, 96]) {
        const widthMm = Math.ceil(inch * 25.4);
        if (widthMm <= o.widthMm || clearThrough(o.type, widthMm) + 0.5 < need) continue;
        const wide = { ...o, widthMm };
        const what = `Use a ${formatLength(widthMm, c.d.units)} ${OPENING_DEFS[o.type].label.toLowerCase()}`;
        return slide({ ...c, d: put(c.d, wide), spots: new Map() }, wide, true).map((q) => ({ ...q, label: q.score < 1 || /^Slide the .* 0/.test(q.label) ? what : `${what}, and ${q.label[0]!.toLowerCase()}${q.label.slice(1)}`, asks: true }));
      }
      return [];
    }),
  };
}
/** A ramp with a level landing up to an outside door. The owner decides: it is a structure of its own, and not in the estimate. */
function addRamp(c: Ctx): { found: Candidate[]; why?: string } {
  const rise = floorAboveGround(c.d);
  if (rise === null) return { found: [], why: 'Enter the elevations of the finished floor and of the ground under Building site first: they say how long a ramp has to be.' };
  if (rise > RUNS_MOST * RAMP.riseMm) return { found: [], why: `The floor is more than ${formatLength(RUNS_MOST * RAMP.riseMm, c.d.units)} above the ground: that takes a ramp of three runs or more, which is for a designer.` };
  if (ramps(c.d, c.f).length) return { found: [] };
  const say = (mm: number) => formatLength(mm, c.d.units);
  const found = rampPlaces(c.d, c.f).map((p): Candidate => {
    const [a, b] = p.runs;
    const how = !b ? `a ramp ${say(a!.depthMm)} long` : `a ramp of two runs, ${say(b.depthMm)} and ${say(a!.depthMm)} long, ${a!.rot === b.rot ? 'one after the other,' : (a!.rot + 180) % 360 === b.rot ? 'side by side,' : 'with a turn,'}`;
    return {
      next: put(c.d, ...p.runs, ...p.landings),
      label: `Put ${how} up to ${p.newLanding ? 'a new landing before' : 'the deck or porch before'} the ${OPENING_DEFS[p.door.o.type].label.toLowerCase()}${roomBehind(c, p.door.o.id)}`,
      score: p.score,
      asks: true,
      affects: ['The ramp is not in the material list or the estimate; a new landing counts as a deck.', 'Its structure, handrails and surface are for its designer.'],
    };
  });
  return { found, ...(found.length ? {} : { why: 'No outside door has room before it for a landing, a ramp of the length needed in one or two runs, and level ground at its foot. Move what stands there, or have it designed.' }) };
}
const roomBehind = (c: Ctx, id: string) => { const r = c.f.rooms.find((q) => q.openings.some((o) => o.o.id === id)); return r ? ` of ${r.name}` : ''; };
function longerRamp(c: Ctx): { found: Candidate[]; why?: string } {
  const rise = floorAboveGround(c.d);
  const found = rise === null ? [] : ramps(c.d, c.f).flatMap((r): Candidate[] => {
    const next = c.x.ids.includes(r.runs.at(-1)!.e.id) && !r.runs.at(-1)!.e.locked ? longer(c.d, r, rise) : null;
    return next ? [{ next: put(c.d, next), label: `Make ${r.runs.length > 1 ? 'the lowest run of the ramp' : 'the ramp'} ${formatLength(next.depthMm, c.d.units)} long, its top where it is`, score: next.depthMm - r.runs.at(-1)!.e.depthMm, asks: true }] : [];
  });
  return { found, ...(found.length ? {} : { why: 'Something stands where the longer ramp would go, or it would rise too far in one run.' }) };
}
/** Switches and outlets at a height within reach. */
function lowered(c: Ctx): { found: Candidate[]; why?: string } {
  const es = c.x.ids.map((id) => c.d.entities[id]).filter((e): e is DeviceEntity => e?.kind === 'device' && !e.locked);
  if (!es.length) return { found: [] };
  return { found: [{ next: put(c.d, ...es.map((e) => withinReach(c.d.access, e))), label: `Set ${es.length === 1 ? `the ${deviceDef(es[0]!.type).label.toLowerCase()}` : `${es.length} outlets and switches`} at a height within reach`, score: 0 }] };
}

const solvers = (): readonly (readonly [string, (c: Ctx) => Solved])[] => [
  ['layout.overlap', apart],
  ['accessible.door', widerDoor],
  ['body.door', widerDoor],
  ['accessible.entry', addRamp],
  ['accessible.ramp-length', longerRamp],
  ['accessible.reach-low', lowered],
  ['accessible.reach-high', lowered],
  ['layout.opening-blocked', (c) => ({ found: openingsOf(c).flatMap((o) => slide(c, o, true)) })],
  ['layout.opening-in-removal', (c) => ({ found: openingsOf(c).flatMap((o) => [...slide(c, o, true), ...takenOut(c, o)]) })],
  ['openings.wall-end', (c) => ({ found: openingsOf(c).flatMap((o) => slide(c, o, false)) })],
  ['openings.overlap', (c) => ({ found: openingsOf(c).flatMap((o) => slide(c, o, false)) })],
  ['openings.twice', onceOnly],
  ['openings.too-high', tooHigh],
  ['items.through', orElsewhere(outOfTheWall)],
  ['items.outside', (c) => ({ found: broughtIn(c.f, c.x.ids.flatMap((id) => { const e = c.d.entities[id]; return e?.kind === 'furniture' ? [e] : []; })).map((w) => ({ ...w, next: Object.values(c.d.entities).some((e) => e.kind === 'device' && e.auto && e.circuit) ? laidOut(w.next, false) : w.next })), why: 'The room it belongs to has no free wall for it.' })],
  ['items.no-room', orElsewhere(moveItems)],
  ['items.before-opening', beforeOpening],
  ['access.item', reached],
  ['access.no-exit', frontDoor],
  ['access.container', frontDoor],
  ['access.outdoors', connect],
  ['access.no-door', connect],
  ['rooms.no-toilet-without-going-outdoors', connect],
  ['access.room', orElsewhere(clearWay)],
  ['access.split', clearWay],
  ['access.stair-door', offTheStairs],
  ['rooms.toilet-without-a-basin', addBasin],
  ['livable.toilet-far', nearerToilet],
  ['livable.backs', moveItems],
  ['livable.split-floor', joinedFloor],
  ['livable.worktop', moreCounter],
  ['rooms.bed-standing-in-the-open', (c) => { const [a, b] = [closeOff(c), meetingWalls(c)]; return { ...a, found: [...b.found, ...a.found] }; }],
  ['rooms.toilet-without-a-room-of-its-own', meetingWalls],
  ['rooms.reached-only-through-another-bedroom-or-a-bathroom', meetingWalls],
  ['intent.bathrooms', meetingWalls],
  ['intent.bedrooms', meetingWalls],
  ['rooms.tv-without-a-seat-in-front-of-it', (c) => ({ found: facingSeat(c.f, roomsOf(c)), why: 'No seat of this home can look at the TV from about 2 to 15 ft away with the doors, windows and furniture as they are.' })],
  ['rooms.kitchen-without-stove', appliance('stove')],
  ['rooms.kitchen-without-fridge', appliance('fridge')],
  ['rooms.kitchen-without-sink', appliance('sink')],
  ['openings.divided', (c) => ({ found: [...openingsOf(c).flatMap((o) => slide(c, o, true).map((q) => ({ ...q, asks: true }))), ...meetingWalls(c).found], why: 'No place along its wall is clear of the inner wall. Whether the wall or the opening goes is yours to decide.' })],
  ['fixture', moveItems],
  ['trades.panel-and-furniture', moveItems],
  ['trades.pocket-door-and-plumbing', otherDoor],
  ['trades.pocket-door-and-crossing-wall', otherDoor],
  ['trades.pocket-door-and-device', moveOrLayOut],
  ['trades.wiring-and-corner-post', moveOrLayOut],
  ['trades.pipes-and-stair-opening', otherWall],
  ['trades.duct-and-beam-line', elsewhere],
  ['trades.duct-and-stair-opening', elsewhere],
  ['trades.air-conditioning-and-corner-post', elsewhere],
  ['trades.ceiling-fixture-and-beam-line', elsewhere],
  // the electrical layout places bathroom fans
  ['hvac.airless', least(true, false)],
  ['hvac.no-fan', least(true, false)],
  ['electrical.in-opening', moveOrLayOut],
  ['electrical.hidden', moveOrLayOut],
  ['electrical.off-surface', moveOrLayOut],
  ['electrical', least(false)],
  ['hvac', least(true)],
  ['plumbing.no-heater', least()],
];
/** where that finds nothing: any free place at a wall of the room */
const orElsewhere = (solve: (c: Ctx) => Solved) => (c: Ctx): Solved => {
  const s = solve(c);
  return { ...s, last: () => [...(s.last?.() ?? []), ...elsewhereInRoom(c.f, c.x.ids), ...(c.o.sameRooms ? [] : chosen(twinInstead(c.f, c.x.ids), ['A twin bed sleeps one person. No larger bed fits in this room as it is.']))] };
};
const roomsOf = (c: Ctx) => c.f.rooms.filter((r) => c.x.rooms.some((q) => q.key === r.room.key));
const chosen = (ways: readonly Way[], affects: string[]): Candidate[] => ways.map((w) => ({ ...w, asks: true, affects }));
/** walls that ended on one another and no longer do */
function meetingWalls(c: Ctx): { found: Candidate[]; why?: string } {
  const levels = new Set(c.x.rooms.length ? roomsOf(c).map((r) => r.room.levelId) : c.d.levels.map((l) => l.id));
  return { found: chosen([...closedGaps(c.d, levels), ...closingLines(c.d, levels)], ['An interior wall is built at another place or longer: its studs and linings, and the size of the rooms beside it.']), why: 'No inner wall stands or ends just beside the place where it would close the room: a wall or a door is missing, and where it goes is yours to decide.' };
}
const appliance = (type: 'stove' | 'fridge' | 'sink') => (c: Ctx): { found: Candidate[]; why?: string } => ({
  found: chosen(missingAppliance(c.f, roomsOf(c), type).map((w) => ({ ...w, next: Object.values(c.d.entities).some((e) => e.kind === 'device' && e.auto && e.circuit) ? laidOut(w.next, false) : w.next })), [type === 'sink' ? 'It needs water and a drain: the plumbing plan and the cost follow.' : 'It needs its outlet or connection: the electrical plan and the cost follow.']),
  why: `No free wall of this kitchen has room for a ${FURNITURE_DEFS[type].label.toLowerCase()} and someone to stand at it.`,
});
/** Out of reach on foot: a room without any way in gets a door; in one that has a way in, things are moved. */
function reached(c: Ctx): Solved {
  const ids = new Set(c.x.ids);
  const shut = c.f.rooms.filter((r) => r.furniture.some((e) => ids.has(e.id)) && !r.openings.some((o) => o.passage));
  if (!shut.length) return moveItems(c);
  const r = shut[0]!;
  const mine = new Set(r.furniture.filter((e) => ids.has(e.id)).map((e) => e.id));
  return { ...connect({ ...c, x: { ...c.x, rooms: [{ key: r.room.key, name: r.name }] } }), stays: (after) => after.some((a) => a.rule === 'access.item' && a.ids.some((id) => mine.has(id))) };
}
/** An outside door where there is none: into a room people live in before one they sleep or wash in. */
function frontDoor(c: Ctx): { found: Candidate[]; why?: string } {
  const ground = c.d.levels[0]?.id;
  const only = new Set(c.x.rule === 'access.container' ? c.x.ids : []);
  const boxes = Object.values(c.d.entities).filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === ground);
  const found: Candidate[] = [];
  for (const host of boxes.filter((b) => !only.size || only.has(b.id))) for (const side of ['N', 'E', 'S', 'W'] as const) {
    const [lo, hi] = hostSpan(host, side);
    for (const k of [0.5, 0.2, 0.8]) {
      const o = { id: `front-${host.id}-${side}`, levelId: host.levelId, kind: 'opening', type: 'door', hostId: host.id, side, offsetMm: Math.round(lo + (hi - lo) * k), widthMm: 914, heightMm: 2032, sillMm: OPENING_DEFS.door.sillMm } as HostedOpening;
      const p = openingPlacement(o, host);
      if (!p) continue;
      const at = (mm: number): Pt => ({ x: p.center.x + p.normal.x * mm, y: p.center.y + p.normal.y * mm });
      if (boxes.some((b) => b !== host && (containsPt(containerRect(b), at(400)) || containsPt(containerRect(b), at(-400))))) continue;
      const room = c.f.rooms.find((r) => r.room.levelId === ground && [at(500), at(-500)].some((q) => r.room.rects.some((x) => containsPt(x, q))));
      const [q] = room ? slide(c, o, true, 1) : [];
      if (!q) continue;
      const priv = ['bedroom', 'bathroom'].includes(room!.kind);
      found.push({ ...q, label: `Put an outside door in the ${{ N: 'north', E: 'east', S: 'south', W: 'west' }[side]} wall of ${room!.name}${k === 0.5 ? '' : `, place ${k < 0.5 ? 2 : 3}`}`, score: q.score + (priv ? 20000 : 0) + (['living', 'kitchen'].includes(room!.kind) ? 0 : 3000) + (k === 0.5 ? 0 : 300), asks: true, affects: ['It cuts the steel of an outside wall: the frame around it has to be designed by a structural engineer.', ...(priv ? [`The way in leads through ${room!.name}.`] : [])] });
    }
  }
  return { found, why: 'No outside wall has a free place for a door: windows, inner walls or furniture are in the way everywhere.' };
}
/** a wall with a door across the container, between a bed and the room it stands open in */
function closeOff(c: Ctx): { found: Candidate[]; why?: string } {
  const rooms = c.f.rooms.filter((r) => c.x.rooms.some((q) => q.key === r.room.key));
  const found = rooms.flatMap((r) => closedOff(c.f, r).map((w): Candidate => ({
    next: w.next,
    label: `Put ${w.walls.length === 1 ? 'a wall with a door' : `${w.walls.length} walls with doors`} across ${r.name}: ${w.walls.map((q) => `a bedroom ${formatLength(q.depthMm - q.wall.thicknessMm / 2, c.d.units)} long for the ${FURNITURE_DEFS[q.bed.type].label.toLowerCase()}`).join(' and ')}`,
    score: w.score,
    asks: true,
    affects: ['A bedroom needs a second way out in a fire: whether its window is large enough and opens far enough depends on the product.', 'The wall is an inner partition: no steel is cut and it carries nothing.'],
  })));
  return { found, ...(found.length ? {} : { why: 'There is no place for a wall with a door across the container that leaves room for a bedroom and is clear of furniture, doors and windows. Move furniture away beside the bed, or choose Multi-purpose room as the use of the room in Spaces if the bed is meant to stand there.' }) };
}

/** a basin where a bathroom has none: against a wall, with somewhere to stand, near the pipes that are there */
function addBasin(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  const rooms = c.f.rooms.filter((r) => c.x.rooms.some((q) => q.key === r.room.key) && !r.furniture.some((e) => e.type.startsWith('vanity')));
  for (const r of rooms) {
    const toilet = r.furniture.find((e) => e.type === 'toilet');
    const floor = r.finished?.rects ?? [];
    if (!toilet || !floor.length) continue;
    const b = unionRect(floor)!;
    const taken = r.furniture.map(furnitureRect);
    const openings = r.openings.map((q) => q.o).filter((o): o is HostedOpening => o.hostId !== null);
    const lost = (q: Rect) => area(q) - floor.reduce((s, p) => s + intersectionArea(p, q), 0);
    for (const [n, type] of (['vanity', 'vanitySmall', 'vanityWall'] as const).entries()) {
      const { acrossMm, deepMm } = frontSize(type);
      const spots: { e: FurnitureEntity; far: number }[] = [];
      for (const rot of TURNS) {
        const f = furnitureFront(type, rot);
        for (const wall of new Set(floor.map((k) => (f.x > 0 ? k.minX : f.x < 0 ? k.maxX : f.y > 0 ? k.minY : k.maxY)))) {
          const [lo, hi] = f.x ? [b.minY, b.maxY] : [b.minX, b.maxX];
          for (let t = lo + acrossMm / 2; t <= hi - acrossMm / 2; t += STEP) {
            const back = wall + (f.x + f.y) * (deepMm / 2);
            const e = { id: `basin-${toilet.id}`, kind: 'furniture', levelId: toilet.levelId, type, cx: round(f.x ? back : t), cy: round(f.x ? t : back), rot } as FurnitureEntity;
            const rect = furnitureRect(e);
            if (lost(rect) > 1 || taken.some((q) => overlap(q, rect))) continue;
            // a wall behind it, not open floor
            const behind = { x: e.cx - f.x * (deepMm / 2 + 25), y: e.cy - f.y * (deepMm / 2 + 25) };
            if (floor.some((k) => containsPt(k, behind))) continue;
            if (!standingPlaces(e).some((q) => lost(q) < 1000 && !taken.some((x) => overlap(x, q)))) continue;
            if (openings.some((o) => inFrontOf(c.d, o, [e], 0, true).length)) continue;
            spots.push({ e, far: Math.hypot(e.cx - toilet.cx, e.cy - toilet.cy) });
          }
        }
      }
      // places next to each other are the same place
      const kept: typeof spots = [];
      for (const s of spots.sort((p, q) => p.far - q.far)) if (kept.length < 4 && kept.every((k) => Math.hypot(k.e.cx - s.e.cx, k.e.cy - s.e.cy) > 400)) kept.push(s);
      for (const [i, s] of kept.entries()) {
        const auto = Object.values(c.d.entities).some((e) => e.kind === 'device' && e.auto && (HOLDS.has(e.type) || e.circuit));
        const next = put(c.d, s.e);
        found.push({ next: auto ? laidOut(next, false) : next, label: `Add a ${FURNITURE_DEFS[type].label.toLowerCase()} in ${r.name}${i ? `, place ${i + 1}` : ''}`, score: n * 1e5 + s.far, asks: true, affects: ['It needs water and a drain: the plumbing plan and the cost follow.'] });
      }
    }
  }
  return found.length ? { found } : { found, why: 'No wall of this bathroom has room for a basin and someone to stand at it. A larger bathroom, or a smaller shower or tub, would make room.' };
}

/** floor to stand on before a counter, how far it may be from the stove or the sink, and how nearly backs are at one wall, mm */
const COUNTER_FLOOR_MM = 914;
const COUNTER_NEAR_MM = 1219;
const ONE_WALL_MM = 130;
/**
 * Counter where a kitchen has too little: in its run beside the stove or the sink, what follows slid along the
 * wall, or at a free wall near them. Only the run itself is moved.
 */
function moreCounter(c: Ctx): { found: Candidate[]; why?: string } {
  const found: Candidate[] = [];
  let locked = false;
  const need = c.f.rooms.flatMap((r) => r.furniture).filter((e) => /^bed/.test(e.type)).length < 2 ? WORKTOP_SMALL_MM : WORKTOP_MM;
  const auto = Object.values(c.d.entities).some((x) => x.kind === 'device' && x.auto && (HOLDS.has(x.type) || x.circuit));
  const boxes = Object.values(c.d.entities).flatMap((e) => (e.kind === 'container' ? [{ L: e.levelId, r: containerRect(e) }] : []));
  const before = (e: FurnitureEntity, mm: number): Rect => {
    const q = furnitureRect(e);
    const g = furnitureFront(e.type, e.rot);
    return { minX: g.x < 0 ? q.minX - mm : g.x > 0 ? q.maxX : q.minX, maxX: g.x > 0 ? q.maxX + mm : g.x < 0 ? q.minX : q.maxX, minY: g.y < 0 ? q.minY - mm : g.y > 0 ? q.maxY : q.minY, maxY: g.y > 0 ? q.maxY + mm : g.y < 0 ? q.minY : q.maxY };
  };
  for (const r of c.f.rooms.filter((q) => c.x.rooms.some((k) => k.key === q.room.key))) {
    const place = placer(c.d, r);
    const work = r.furniture.filter((e) => /^(stove|sink)$/.test(e.type));
    if (!place || !work.length) continue;
    const id = `counter-${work[0]!.id}`;
    const used = (e: FurnitureEntity) => !/Chair$|Table|^barStool|^rug/.test(e.type);
    const has = r.furniture.filter((e) => /^(counter|island)/.test(e.type)).reduce((n, e) => n + frontSize(e.type).acrossMm, 0);
    /** nothing stands where someone works at these, and they stand on nobody else's floor */
    const works = (items: readonly FurnitureEntity[], others: readonly FurnitureEntity[]) =>
      items.every((e) => {
        const [q, floor] = [furnitureRect(e), before(e, e.type.startsWith('counter') ? COUNTER_FLOOR_MM : 610)];
        return others.every((o) => !overlap(floor, furnitureRect(o)) && !(used(o) && overlap(before(o, 610), q)));
      });
    /** along one container: corner posts stand where two meet */
    const whole = (e: FurnitureEntity) => boxes.some((b) => b.L === e.levelId && area(furnitureRect(e)) - intersectionArea(b.r, furnitureRect(e)) < 1000);
    const offer = (items: FurnitureEntity[], label: string, score: number, affects: string[]) => {
      const next = put(c.d, ...items);
      found.push({ next: auto ? laidOut(next, false) : next, label, score, asks: true, affects: [...affects, 'Base cabinets, a countertop and wall cabinets are added to the quantities.'] });
    };
    for (const [n, type] of (['counter', 'counterMedium', 'counterSmall'] as const).entries()) {
      const wide = frontSize(type).acrossMm;
      if (has + wide < need - 5) continue;
      const len = formatLength(wide, c.d.units);
      // in the run: what stands on one side of the place moves along the wall by as much
      for (const w of work) {
        const g = furnitureFront(w.type, w.rot);
        const along = (e: FurnitureEntity) => (g.x ? e.cy : e.cx);
        const back = (e: FurnitureEntity) => { const q = furnitureRect(e); return g.x > 0 ? q.minX : g.x < 0 ? -q.maxX : g.y > 0 ? q.minY : -q.maxY; };
        const half = (e: FurnitureEntity) => frontSize(e.type).acrossMm / 2;
        const line = r.furniture.filter((e) => { const k = furnitureFront(e.type, e.rot); return (KITCHEN_RUN.test(e.type) || e.type === 'trashBins') && k.x === g.x && k.y === g.y && Math.abs(back(e) - back(w)) < ONE_WALL_MM; });
        for (const s of [1, -1] as const) {
          // the pieces after it that touch one another
          const after = line.filter((e) => (along(e) - along(w)) * s > 0).sort((p, q) => (along(p) - along(q)) * s);
          const spare = after.length ? (along(after[0]!) - along(w)) * s - half(after[0]!) - half(w) : Infinity;
          if (spare > 300) continue;
          const mm = wide + 10;
          const moved: FurnitureEntity[] = [];
          let edge = along(w) * s + half(w);
          for (const e of after) {
            if (along(e) * s - half(e) - edge > mm) break;
            edge = along(e) * s + half(e);
            moved.push({ ...e, ...(g.x ? { cy: Math.round(e.cy + s * mm) } : { cx: Math.round(e.cx + s * mm) }) });
          }
          if (moved.some((e) => e.locked)) { locked = true; continue; }
          const t = along(w) + s * (half(w) + 10 + wide / 2);
          const deep = frontSize(type).deepMm / 2;
          const at = (back(w) * (g.x + g.y)) + (g.x + g.y) * deep;
          const top = { id, kind: 'furniture', levelId: w.levelId, type, cx: Math.round(g.x ? at : t), cy: Math.round(g.x ? t : at), rot: TURNS.find((k) => { const q = furnitureFront(type, k); return q.x === g.x && q.y === g.y; })! } as FurnitureEntity;
          const items = [top, ...moved];
          const others = r.furniture.filter((e) => !moved.some((m) => m.id === e.id));
          const taken = others.map(furnitureRect);
          if (!whole(top) || !items.every((e) => place.allowed(e, taken)) || !works(items, others)) continue;
          const names = moved.map((e) => FURNITURE_DEFS[e.type].label.toLowerCase());
          const piped = moved.filter((e) => /^(sink|dishwasher|fridge)/.test(e.type)).length;
          offer(items, `Add ${len} of counter beside the ${FURNITURE_DEFS[w.type].label.toLowerCase()} in ${r.name}`, n * 300 + moved.length * 50 + (w.type === 'stove' ? 0 : 20), [
            ...(names.length ? [`Along the wall by as much: ${names.join(', ')}.`] : []),
            ...(piped ? ['Water, drains and outlets go where the appliances stand then.'] : []),
          ]);
        }
      }
      const taken = r.furniture.map(furnitureRect);
      const kept: FurnitureEntity[] = [];
      const spots = place
        .spots({ id, kind: 'furniture', levelId: r.room.levelId, type, cx: 0, cy: 0, rot: 0 } as FurnitureEntity, taken)
        .filter((e) => whole(e) && works([e], r.furniture))
        .map((e) => ({ e, far: Math.min(...work.map((w) => dist(furnitureRect(w), furnitureRect(e)))) }))
        .filter((x) => x.far <= COUNTER_NEAR_MM)
        .sort((p, q) => p.far - q.far || p.e.cx - q.e.cx || p.e.cy - q.e.cy);
      for (const { e, far } of spots) {
        if (kept.length >= 2) break;
        if (kept.some((k) => Math.hypot(k.cx - e.cx, k.cy - e.cy) < 700)) continue;
        kept.push(e);
        const by = work.find((w) => dist(furnitureRect(w), furnitureRect(e)) === far)!;
        offer([e], `Add ${len} of counter in ${r.name}, ${formatLength(far, c.d.units)} from the ${FURNITURE_DEFS[by.type].label.toLowerCase()}`, n * 300 + far, []);
      }
    }
  }
  if (found.length) return { found };
  return { found, why: locked ? 'The appliances beside it are locked. Unlock them, or change the layout yourself.' : 'There is no room for more counter beside the stove or the sink, nor at a free wall near them. Something else would have to move, or an island stand in the open floor.' };
}

const NO_SOLVER: Readonly<Record<string, string>> = {
  'openings.covered': 'Whether the wall or the window goes is yours to decide: move or delete one of them.',
  'access.stair-wall': 'Where this wall goes is yours to decide: move it clear of the stairs, or turn the stairs round.',
  'access.no-floor': 'Where it goes is yours to decide: move it onto a floor, or delete it.',
  'access.drop': 'Whether this becomes a window or gets a balcony is yours to decide.',
  'rooms.no-window': 'No window can be added without cutting steel: choose an outside wall for it, or use the room for something else.',
};
/** the rules there is a way to try for: the list in findings.ts, which the page reads without this file */
export const solvedRules = () => solvers().map(([r]) => r);
