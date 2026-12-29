/**
 * Posts under porch roofs, balconies and upper decks, and the guards round upper decks (owner
 * request 2026-12-27: "add balconies, side deck doors and porch posts"). Worked out from the design
 * each time, never stored: where a post would stand and which edges are open. Drawings only: number,
 * size and footing of posts, and the guards, are for the engineer and the local code.
 */
import { OUTDOOR_DEFS, containerDims, levelElevationsMm, levelHeightsMm, type Design, type Entity, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, entityRect, type Rect } from './footprint.js';

/** drawn sizes, mm */
export const POST_MM = 140;
export const GUARD_HEIGHT_MM = 1067;
const DECK_TOP_MM = 150;
/** posts are at most this far apart along an edge */
const POST_SPACING_MM = 3700;
/** this close to a container the structure is fixed to it, and has no post */
const HELD_MM = 1000;
/** a guard ends this far from what it meets */
const TOUCH_MM = 60;

export interface SupportPost {
  x: number;
  y: number;
  /** foot and head above the level floor of the item (a foot on a lower floor is negative) */
  y0: number;
  y1: number;
}
/** An open edge of an upper deck, along x or y. */
export interface GuardRun {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** height above the floor of the deck: the one entered, else the usual one */
  heightMm: number;
}
export interface Supports {
  posts: SupportPost[];
  guards: GuardRun[];
}
interface Level {
  elev: number;
  height: number;
  boxes: { rect: Rect; heightMm: number }[];
  decks: { id: string; rect: Rect }[];
  stairs: Rect[];
  walks: Rect[];
}
export interface SupportIndex {
  order: Map<string, number>;
  levels: Level[];
}

/** whether posts or guards are drawn for an item */
export const hasSupports = (e: Entity): e is OutdoorEntity => e.kind === 'outdoor' && (OUTDOOR_DEFS[e.type].kind === 'deck' || OUTDOOR_DEFS[e.type].kind === 'roof');

/** What holds up decks and roofs, or stands in the way of posts and guards, by level. */
export function supportIndex(d: Pick<Design, 'entities' | 'levels'>): SupportIndex {
  const [ev, hs] = [levelElevationsMm(d as Design), levelHeightsMm(d as Design)];
  const levels = d.levels.map((_, i): Level => ({ elev: ev[i]!, height: hs[i]!, boxes: [], decks: [], stairs: [], walks: [] }));
  const order = new Map(d.levels.map((l, i) => [l.id, i]));
  for (const id in d.entities) {
    const e = d.entities[id]!;
    if (e.kind !== 'container' && e.kind !== 'outdoor') continue;
    const l = levels[order.get(e.levelId) ?? -1];
    if (!l) continue;
    if (e.kind === 'container') l.boxes.push({ rect: containerRect(e), heightMm: containerDims(e).heightMm });
    else {
      const rect = entityRect(d, e)!;
      const kind = OUTDOOR_DEFS[e.type].kind;
      if (kind === 'deck') l.decks.push({ id, rect });
      else if (e.type === 'stairs') l.stairs.push(rect);
      else if (e.type === 'walkway') l.walks.push(rect);
    }
  }
  return { order, levels };
}

const near = (r: Rect, x: number, y: number, by: number) => x > r.minX - by && x < r.maxX + by && y > r.minY - by && y < r.maxY + by;

/** The open parts of [from, to] after taking out `cuts`. */
function openParts(from: number, to: number, cuts: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) {
    if (a > at) out.push([at, Math.min(a, to)]);
    at = Math.max(at, b);
  }
  if (at < to) out.push([at, to]);
  return out.filter(([a, b]) => b - a > 150);
}

export function outdoorSupports(d: Pick<Design, 'entities'>, e: OutdoorEntity, ix: SupportIndex): Supports {
  const li = ix.order.get(e.levelId);
  const none: Supports = { posts: [], guards: [] };
  if (li === undefined || !hasSupports(e)) return none;
  const deck = OUTDOOR_DEFS[e.type].kind === 'deck';
  if (deck && li === 0) return none;
  const r = entityRect(d, e)!;
  const me = ix.levels[li]!;
  const under = ix.levels[li - 1];

  const held = (x: number, y: number) =>
    me.boxes.some((b) => near(b.rect, x, y, HELD_MM)) ||
    (deck ? under!.boxes.some((b) => near(b.rect, x, y, HELD_MM)) : (ix.levels[li + 1]?.decks.some((k) => near(k.rect, x, y, 200)) ?? false));
  /** what a post at this point stands on, from the item's level down to the ground */
  const foot = (x: number, y: number): number => {
    for (let k = deck ? li - 1 : li; k >= 0; k--) {
      const l = ix.levels[k]!;
      const box = l.boxes.find((b) => near(b.rect, x, y, 0));
      if (box) return l.elev + box.heightMm;
      if (l.decks.some((q) => near(q.rect, x, y, 0))) return l.elev + DECK_TOP_MM;
    }
    return 0;
  };
  /** walks and stairs a post must leave free */
  const ways = ix.levels.slice(0, li + 1).flatMap((l) => [...l.stairs, ...l.walks]);
  const posts: SupportPost[] = [];
  const head = me.elev + (deck ? 0 : me.height);
  const put = (x: number, y: number) => {
    if (held(x, y) || posts.some((p) => Math.hypot(p.x - x, p.y - y) < 300)) return;
    const y0 = foot(x, y);
    if (head - y0 > 300) posts.push({ x: Math.round(x), y: Math.round(y), y0: y0 - me.elev, y1: head - me.elev });
  };
  const half = POST_MM / 2;
  const [x0, x1, y0, y1] = [r.minX + half, r.maxX - half, r.minY + half, r.maxY - half];
  for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]] as const) {
    const len = Math.hypot(bx - ax, by - ay);
    const bays = Math.max(1, Math.ceil(len / POST_SPACING_MM));
    for (let i = 0; i < bays; i++) {
      let t = (i * len) / bays;
      const at = (s: number): [number, number] => [ax + ((bx - ax) * s) / len, ay + ((by - ay) * s) / len];
      const blocked = (s: number) => ways.some((w) => near(w, ...at(s), half + 50));
      // a post between the corners steps aside for a walk or stairs
      if (i > 0 && blocked(t)) {
        const step = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].flatMap((s) => [t - s, t + s]).find((s) => s > 0 && s < len && !blocked(s));
        if (step === undefined) continue;
        t = step;
      }
      put(...at(t));
    }
  }
  if (!deck || e.type === 'framedFloor') return { posts, guards: [] };

  const guards: GuardRun[] = [];
  const heightMm = e.guardMm ?? GUARD_HEIGHT_MM;
  const meets = [...me.boxes.map((b) => b.rect), ...me.decks.flatMap((k) => (k.id === e.id ? [] : [k.rect])), ...me.stairs, ...under!.stairs];
  for (const [horiz, at] of [[true, r.minY], [true, r.maxY], [false, r.minX], [false, r.maxX]] as const) {
    const [from, to] = horiz ? [r.minX, r.maxX] : [r.minY, r.maxY];
    const cuts = meets.flatMap((m): [number, number][] => {
      const [lo, hi, a, b] = horiz ? [m.minY, m.maxY, m.minX, m.maxX] : [m.minX, m.maxX, m.minY, m.maxY];
      return at > lo - TOUCH_MM && at < hi + TOUCH_MM ? [[a, b]] : [];
    });
    for (const [a, b] of openParts(from, to, cuts)) guards.push(horiz ? { heightMm, x1: a, y1: at, x2: b, y2: at } : { heightMm, x1: at, y1: a, x2: at, y2: b });
  }
  return { posts, guards };
}
