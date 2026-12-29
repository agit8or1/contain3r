/**
 * Making better use of a home's floor (directive 2026-12-28, sections 5, 6 and 18): one change after another,
 * each on a copy and each kept only when the score rises, the full check finds nothing new, and the home keeps
 * its bedrooms, bathrooms, beds, floors and containers. The score only ever rises, so it always comes to an
 * end; the design passed in is never changed; the same design always gives the same steps.
 */
import { OPENING_DEFS, bedsIn, formatLength, type Design, type FurnitureEntity, type WallEntity } from '@contain3r/model/v4';
import { crowding, follow, newProblems } from '../checks/correct.js';
import { countChanges, homeCounts } from '../checks/counts.js';
import { containerRect, containsPt, entityRect, hostSpan, openingPlacement, expand, intersectionArea, wallObstacle } from '@contain3r/geometry';
import { coveredWindows, dividedOpenings, wallsAtStairs } from '../checks/in-the-way.js';
import { designFacts, type Facts, type RoomFacts } from '../checks/facts.js';
import { findings, type Finding } from '../checks/findings.js';
import { withWallMoved } from '../checks/move-wall.js';
import { arrangeBedroom, isPiped, resettled, roomFit, viewingGroups } from './arrange.js';
import { roomComfort, spaceReport, type SpaceReport } from './score.js';

export type RecoveryKind = 'furniture' | 'storage' | 'door' | 'wall' | 'exchange';
export const RECOVERY_KINDS: Readonly<Record<RecoveryKind, string>> = {
  furniture: 'Furniture stood another way',
  storage: 'Storage added',
  door: 'Inside doors moved along their wall',
  wall: 'Interior walls moved',
  exchange: 'Beds exchanged between rooms',
};
export interface RecoveryStep {
  kind: RecoveryKind;
  label: string;
  /** the design after this step */
  next: Design;
  before: number;
  after: number;
  /** rooms it is about, by key in the design before it */
  rooms: string[];
}
export interface Recovery {
  base: SpaceReport;
  next: Design;
  report: SpaceReport;
  steps: RecoveryStep[];
  /** why no more was done for rooms that are still too small or too tight */
  left: string[];
}
export interface RecoveryOptions {
  /** kinds of changes that may be made; all without it */
  kinds?: readonly RecoveryKind[];
  /** at most this many changes */
  most?: number;
  /** at most this many ways looked at, then the best so far; a count and not a time, so that the same design always gives the same plan */
  looks?: number;
}
interface Try {
  kind: RecoveryKind;
  label: string;
  next: Design;
  rooms: RoomFacts[];
  guess: number;
  /** how often something in it has got another place */
  again?: number;
}
const WALL_STEPS = [300, 600, 900, 1200, 1500, 1800, 2400] as const;
/** left between two walls that stand back to back */
const WALLS_APART_MM = 10;
/** a way people use every day */
const COMFORT_WAY_MM = 914;
/** what the halls may lose of that together: measuring, not a narrower way */
const WAYS_LOSS_MM = 25;
/** a change worth less is not worth the work */
const LEAST_GAIN = 0.15;
/** the score of the whole home always rises, so that this comes to an end */
const ANY_GAIN = 0.02;
/** the room it is about comes first (directive, section 5): between changes that all raise the score, the one that makes that room right */
const ROOM_FIRST = 3;
/** pairs of changes looked at in a home, besides `looks` */
const PAIR_LOOKS = 60;
const CHECKED = 10;
const WALKED = 4;
const put = (d: Design, es: readonly FurnitureEntity[]): Design => ({ ...d, entities: { ...d.entities, ...Object.fromEntries(es.map((e) => [e.id, e])) } });
const value = (r: SpaceReport) => r.score.value ?? 0;

/** The wall moved with the ones drawn on top of it, which some layouts have where two rooms meet. */
function lineMoved(d: Design, w: WallEntity, by: number, take: readonly FurnitureEntity[] = []): Design | null {
  const next = withWallMoved(d, w.id, by, take);
  if (!next) return null;
  const x = Math.abs(w.y1 - w.y2) < 1;
  const span = (v: WallEntity) => (x ? [Math.min(v.x1, v.x2), Math.max(v.x1, v.x2)] : [Math.min(v.y1, v.y2), Math.max(v.y1, v.y2)]) as [number, number];
  const [lo, hi] = span(w);
  const entities = { ...next.entities };
  for (const v of Object.values(d.entities)) {
    if (v.kind !== 'wall' || v.id === w.id || v.levelId !== w.levelId || Math.abs(v.y1 - v.y2) < 1 !== x || Math.abs((x ? v.y1 : v.x1) - (x ? w.y1 : w.x1)) > 60) continue;
    const [p, q] = span(v);
    if (q <= lo + 1 || p >= hi - 1) continue;
    if (v.locked || p < lo - 60 || q > hi + 60) return null;
    entities[v.id] = x ? { ...v, y1: v.y1 + by, y2: v.y2 + by } : { ...v, x1: v.x1 + by, x2: v.x2 + by };
  }
  return { ...next, entities };
}

/** A wall moved all the way to the outer wall divides nothing any more: it goes, unless something is in it or hangs on it. */
function withoutShellWall(d: Design, was: WallEntity, away: number): Design | null {
  const w = d.entities[was.id] as WallEntity;
  const x = Math.abs(w.y1 - w.y2) < 1;
  const reach = away * (w.thicknessMm / 2 + 200);
  const boxes = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === w.levelId ? [containerRect(e)] : []));
  const out = [0.2, 0.5, 0.8].every((k) => {
    const p = { x: w.x1 + (w.x2 - w.x1) * k + (x ? 0 : reach), y: w.y1 + (w.y2 - w.y1) * k + (x ? reach : 0) };
    return !boxes.some((q) => containsPt(q, p));
  });
  if (!out) return d;
  const line = (v: WallEntity) => (x ? v.y1 : v.x1);
  const gone = Object.values(d.entities).filter((v): v is WallEntity => v.kind === 'wall' && v.levelId === w.levelId && (Math.abs(v.y1 - v.y2) < 1) === x && Math.abs(line(v) - line(w)) < 60 && (x ? Math.min(v.x1, v.x2) >= Math.min(w.x1, w.x2) - 60 && Math.max(v.x1, v.x2) <= Math.max(w.x1, w.x2) + 60 : Math.min(v.y1, v.y2) >= Math.min(w.y1, w.y2) - 60 && Math.max(v.y1, v.y2) <= Math.max(w.y1, w.y2) + 60));
  const ids = new Set(gone.map((v) => v.id));
  const held = Object.values(d.entities).some((e) => (e.kind === 'opening' && e.hostId !== null && ids.has(e.hostId)) || (e.kind === 'device' && !e.auto && e.levelId === w.levelId && gone.some((v) => Math.abs((x ? e.cy : e.cx) - line(v)) < 120 && (x ? e.cx > Math.min(v.x1, v.x2) && e.cx < Math.max(v.x1, v.x2) : e.cy > Math.min(v.y1, v.y2) && e.cy < Math.max(v.y1, v.y2)))));
  if (held || gone.some((v) => v.locked)) return null;
  return { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => !ids.has(id))) };
}

const SLIDE_MM = 100;
const SLIDE_MOST_MM = 1500;
/** between two openings in one wall of steel, as the program lays them out */
const PIER_MM = 200;
/**
 * A window a wall would now end on goes along its own outer wall, as little as that takes, and stays in the room it
 * lit: same size, same height, in the same side of the same container. A door stays; so does a locked window.
 */
function windowsAside(was: Design, d: Design): { next: Design; moved: number } | null {
  const before = new Set(dividedOpenings(was).map((x) => x.opening.id));
  let next = d;
  let moved = 0;
  for (const { opening: o, wall } of dividedOpenings(d)) {
    if (before.has(o.id)) continue;
    if (o.hostId === null) continue;
    const host = d.entities[o.hostId];
    if (OPENING_DEFS[o.type].kind !== 'window' || o.locked || host?.kind !== 'container') return null;
    const old = was.entities[wall.id] as WallEntity;
    const at = openingPlacement(o, host)!;
    const flat = Math.abs(at.normal.x) > 0.5;
    const line = (w: WallEntity) => (flat ? w.y1 : w.x1);
    const [here, dir] = flat ? [at.center.y, at.dir.y] : [at.center.x, at.dir.x];
    // the side of the wall it was on
    const side = Math.sign(here - line(old)) || 1;
    const [lo, hi] = hostSpan(host, o.side);
    const others = Object.values(d.entities).flatMap((q) => (q.kind === 'opening' && q.id !== o.id && q.hostId !== null && q.hostId === o.hostId && q.side === o.side ? [q] : []));
    let found: Design | null = null;
    for (let mm = SLIDE_MM; mm <= SLIDE_MOST_MM && !found; mm += SLIDE_MM) {
      const offsetMm = o.offsetMm + mm * side * Math.sign(dir);
      if (offsetMm - o.widthMm / 2 < lo || offsetMm + o.widthMm / 2 > hi) break;
      if (others.some((q) => Math.abs(q.offsetMm - offsetMm) < (q.widthMm + o.widthMm) / 2 + PIER_MM)) continue;
      const to = { ...next, entities: { ...next.entities, [o.id]: { ...o, offsetMm } } };
      if (!dividedOpenings(to).some((x) => x.opening.id === o.id)) found = to;
    }
    if (!found) return null;
    next = found;
    moved++;
  }
  return { next, moved };
}

/**
 * The wall beside the one that moved gets longer with it. Where it would then close off the stairs it goes back
 * towards its own room: far enough for a comfortable way past them, or else as little as that takes.
 */
function clearOfStairs(was: Design, d: Design, w: WallEntity, r: RoomFacts): Design | null {
  for (const clear of [COMFORT_WAY_MM, undefined]) {
    const old = wallsAtStairs(was, clear);
    const before = new Set(old.map((x) => x.wall.id));
    const bad = wallsAtStairs(d, clear);
    if (bad.length <= old.length) return d;
    const v = bad.find((x) => !before.has(x.wall.id))?.wall;
    if (!v || v.id === w.id) continue;
    const x = Math.abs(v.y1 - v.y2) < 1;
    if (x === Math.abs(w.y1 - w.y2) < 1) continue;
    const c = r.room.labelAt;
    const back = Math.sign(x ? c.y - v.y1 : c.x - v.x1);
    for (const mm of [150, 300, 450, 600, 750, 900, 1050, 1200]) {
      const next = lineMoved(d, v, back * mm);
      if (next && wallsAtStairs(next, clear).length <= old.length && windowsAside(was, next)) return next;
    }
  }
  return null;
}

/** floor between two walls that is of no use to anyone: narrower than a closet or a way */
const SLOT_MM = [60, 700] as const;
/** Pairs of inside walls that face each other so closely, over some length. */
export function slots(d: Design): { a: WallEntity; b: WallEntity; gapMm: number }[] {
  const all = Object.values(d.entities).filter((e): e is WallEntity => e.kind === 'wall').map((w) => ({ w, q: wallObstacle(w, 0), x: Math.abs(w.y1 - w.y2) < 1 }));
  return all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => {
    if (a.x !== b.x || a.w.levelId !== b.w.levelId) return [];
    const [lo, hi] = a.x ? [Math.max(a.q.minX, b.q.minX), Math.min(a.q.maxX, b.q.maxX)] : [Math.max(a.q.minY, b.q.minY), Math.min(a.q.maxY, b.q.maxY)];
    const gapMm = a.x ? Math.max(a.q.minY, b.q.minY) - Math.min(a.q.maxY, b.q.maxY) : Math.max(a.q.minX, b.q.minX) - Math.min(a.q.maxX, b.q.maxX);
    return hi - lo > 600 && gapMm > SLOT_MM[0] && gapMm < SLOT_MM[1] ? [{ a: a.w, b: b.w, gapMm }] : [];
  }));
}

const holds = (r: RoomFacts, x: number, y: number) => r.room.rects.some((q) => containsPt(q, { x, y }));
/** the room that has most of the things of another one: the same room after a wall has moved */
const again = (f: Facts, r: RoomFacts) => f.rooms.find((q) => q.room.levelId === r.room.levelId && r.furniture.some((e) => q.furniture.some((x) => x.id === e.id && bedsIn(x.type)))) ?? null;

const waysOut = (r: RoomFacts) => r.openings.filter((x) => x.outside && x.passage).length;
/** the room that has most of the floor of another one, also when everything in it has to find a new place */
const sameFloor = (f: Facts, r: RoomFacts): RoomFacts | null => {
  const shared = (q: RoomFacts) => q.room.rects.reduce((n, a) => n + r.room.rects.reduce((m, b) => m + intersectionArea(a, b), 0), 0);
  return f.rooms.filter((q) => q.room.levelId === r.room.levelId).map((q) => ({ q, mm2: shared(q) })).filter((x) => x.mm2 > 0).sort((a, b) => b.mm2 - a.mm2)[0]?.q ?? null;
};

function* tries(d: Design, f: Facts, base: SpaceReport, kinds: ReadonlySet<RecoveryKind>, r: RoomFacts): Generator<Try> {
  const now = roomFit(f, r, r.furniture);
  const storage = r.furniture.some((e) => /^(closet|dresser)$/.test(e.type));
  const add = kinds.has('storage') && !storage ? ('closet' as const) : null;
  if (kinds.has('furniture')) for (const a of arrangeBedroom(d, f, r, null, 2)) if (a.worth > now + 0.2) yield { kind: 'furniture', label: `Stand the furniture of ${r.name} another way`, next: put(d, a.items), rooms: [r], guess: a.worth - now };
  if (add) for (const a of arrangeBedroom(d, f, r, add, 2)) yield { kind: 'storage', label: `Add a closet in ${r.name}`, next: put(d, a.items), rooms: [r], guess: a.worth - now };
  if (kinds.has('door')) yield* doors(d, f, r, add);
  const space = base.floor.rooms.find((q) => q.room === r);
  if (!kinds.has('wall') || !space || roomComfort(space, d.units).met > 0.98) return;
  const done = new Set<string>();
  const [covered, narrow] = [coveredWindows(d).length, slots(d).length];
  for (const w of Object.values(d.entities)) {
    if (w.kind !== 'wall' || w.type !== 'interior' || w.locked || w.levelId !== r.room.levelId) continue;
    const x = Math.abs(w.y1 - w.y2) < 1;
    if (!x && Math.abs(w.x1 - w.x2) >= 1) continue;
    const reach = w.thicknessMm / 2 + 150;
    const at = [0.2, 0.5, 0.8].map((k) => ({ x: w.x1 + (w.x2 - w.x1) * k, y: w.y1 + (w.y2 - w.y1) * k }));
    const on = (s: number, q: RoomFacts) => at.some((p) => (x ? holds(q, p.x, p.y + s * reach) : holds(q, p.x + s * reach, p.y)));
    if (on(1, r) === on(-1, r)) continue;
    const away = on(-1, r) ? 1 : -1;
    const key = `${x}|${Math.round((x ? w.y1 : w.x1) / 60)}`;
    if (done.has(key)) continue;
    done.add(key);
    const other = f.rooms.find((q) => q !== r && q.room.levelId === w.levelId && on(away, q));
    // a neighbour's own floor is only taken where it has some to give; a room people share may get smaller
    // for a bedroom that is too small, down to the least that works: the score weighs one against the other
    const their = other && base.floor.rooms.find((q) => q.room === other);
    if (!their || (their.target && their.netMm2 < (other.kind === 'living' ? their.target.leastMm2 * 1.1 : their.target.good[0] * 1.02))) continue;
    /** what stands beyond the wall within a distance of it, with the chair at the desk */
    const beyond = (mm: number) => {
      const line = x ? w.y1 : w.x1;
      const [lo, hi] = x ? [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)] : [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)];
      const q = (e: FurnitureEntity) => entityRect(d, e)!;
      const near = other!.furniture.filter((e) => {
        const c = q(e);
        const [from, to, p0, p1] = x ? [c.minX, c.maxX, c.minY, c.maxY] : [c.minY, c.maxY, c.minX, c.maxX];
        const gap = away > 0 ? p0 - line : line - p1;
        return to > lo && from < hi && gap < mm + w.thicknessMm / 2 + 60;
      });
      for (const g of viewingGroups(d, other!.furniture)) {
        const all = [g.tv, ...g.with];
        if (all.some((e) => near.includes(e))) near.push(...all.filter((e) => !near.includes(e)));
      }
      return [...near, ...other!.furniture.filter((e) => /Chair$/.test(e.type) && !near.includes(e) && near.some((n) => /^(desk|diningTable)/.test(n.type) && intersectionArea(expand(q(n), 300), q(e)) > 0))];
    };
    /** what goes along pushes what stands behind it, such as the shower the toilet */
    const pushed = (near: readonly FurnitureEntity[], mm: number) => {
      const all = [...near];
      const by = away * mm;
      for (const e of all) {
        const c = entityRect(d, e)!;
        const to = x ? { ...c, minY: Math.min(c.minY, c.minY + by), maxY: Math.max(c.maxY, c.maxY + by) } : { ...c, minX: Math.min(c.minX, c.minX + by), maxX: Math.max(c.maxX, c.maxX + by) };
        for (const q of other!.furniture) if (!all.includes(q) && intersectionArea(to, entityRect(d, q)!) > 1) all.push(q);
      }
      return all;
    };
    // a wall that would stop just short of the one facing it goes all the way to it
    const steps = new Set<number>();
    for (const mm of WALL_STEPS) {
      const to = lineMoved(d, w, away * mm, []);
      const short = to && slots(to).find((q) => (q.a.id === w.id || q.b.id === w.id) && !slots(d).some((o) => o.a.id === q.a.id && o.b.id === q.b.id));
      steps.add(short ? Math.round(mm + short.gapMm - WALLS_APART_MM) : mm);
    }
    for (const mm of [...steps].sort((a, b) => a - b)) for (const along of [false, true]) {
      const near = along ? pushed(beyond(mm), mm) : beyond(mm);
      // with things beyond the wall: they go along with it, or each finds a new place in its room
      if (along && !near.length) continue;
      // a washer and what else has pipes behind it stays; in a bathroom they go along together
      if (other.kind !== 'bathroom' && near.some(isPiped)) continue;
      const pushedOn = lineMoved(d, w, away * mm, along ? near : []);
      if (!pushedOn) continue;
      const alone = withoutShellWall(pushedOn, w, away);
      const past = alone && clearOfStairs(d, alone, w, r);
      const aside = past && windowsAside(d, past);
      if (!aside || coveredWindows(aside.next).length > covered || slots(aside.next).length > narrow) continue;
      const shifted = aside.next;
      let moved = shifted;
      if (!along && near.length) {
        const there = sameFloor(designFacts(shifted), other);
        const all = there && { ...there, furniture: [...there.furniture.filter((e) => !near.some((k) => k.id === e.id)), ...near] };
        const places = all && resettled(shifted, all, new Set(near.map((e) => e.id)));
        if (!places) continue;
        moved = put(shifted, places);
      }
      const g = designFacts(moved);
      const grown = again(g, r);
      // nothing may end up outside, or in another room than it was in
      const place = sameFloor(g, other);
      if (!grown || !place || g.rooms.length !== f.rooms.length || grown.areaMm2 <= r.areaMm2 || !other.furniture.every((e) => place.furniture.some((q) => q.id === e.id))) continue;
      // the way out of a room people share does not become the door of a bedroom
      if (waysOut(grown) > waysOut(r)) continue;
      const words = `${formatLength(mm, d.units)} into ${other.name}${near.length ? (along ? ', with what stands at it' : ', and find new places for what stands there') : ''}${aside.moved ? `, and a window aside` : ''}`;
      const plain = [...arrangeBedroom(moved, g, grown, null, 1), ...(add ? arrangeBedroom(moved, g, grown, add, 1) : [])];
      for (const a of plain) yield { kind: 'wall', label: `Move the wall of ${r.name} ${words}${a.items.length > r.furniture.length ? ' and add a closet' : ''}`, next: put(moved, a.items), rooms: [r, other], guess: a.worth - now + 1 };
      if (!plain.length) yield { kind: 'wall', label: `Move the wall of ${r.name} ${words}`, next: moved, rooms: [r, other], guess: 0.5 };
    }
  }
}

/** a door is worth looking at this often along its wall, and keeps this much wall beside it */
const DOOR_STEP_MM = 300;
const DOOR_PIER_MM = 100;
/**
 * An inside door at another place in the same partition, between the same two rooms, with the bedroom furnished again
 * around it. Steel is not cut: only doors in inside walls.
 */
function* doors(d: Design, f: Facts, r: RoomFacts, add: 'closet' | null): Generator<Try> {
  const now = roomFit(f, r, r.furniture);
  const ways = [null, ...(add ? [add] : [])];
  // a door is only moved for what the room cannot have with the door where it is
  const still = Math.max(now, ...ways.flatMap((k) => arrangeBedroom(d, f, r, k, 1)).map((a) => a.worth));
  for (const { o, passage, outside, a, b } of r.openings) {
    if (!passage || outside || o.locked || o.hostId === null || !a || !b) continue;
    const host = d.entities[o.hostId];
    if (host?.kind !== 'wall' || host.type !== 'interior') continue;
    const [lo, hi] = hostSpan(host, o.side);
    const others = Object.values(d.entities).flatMap((q) => (q.kind === 'opening' && q.id !== o.id && q.hostId === o.hostId ? [q] : []));
    const pair = [a.key, b.key].sort().join();
    const found: Try[] = [];
    for (let at = Math.ceil(lo + o.widthMm / 2 + DOOR_PIER_MM); at <= hi - o.widthMm / 2 - DOOR_PIER_MM; at += DOOR_STEP_MM) {
      if (Math.abs(at - o.offsetMm) < DOOR_STEP_MM / 2 || others.some((q) => Math.abs(q.offsetMm - at) < (q.widthMm + o.widthMm) / 2 + DOOR_PIER_MM)) continue;
      const next: Design = { ...d, entities: { ...d.entities, [o.id]: { ...o, offsetMm: at } } };
      const g = designFacts(next);
      const room = again(g, r);
      const door = room?.openings.find((q) => q.o.id === o.id);
      // it still joins the same two rooms
      if (!room || !door?.a || !door.b || [door.a.key, door.b.key].sort().join() !== pair) continue;
      const best = ways.flatMap((k) => arrangeBedroom(next, g, room, k, 1)).sort((p, q) => q.worth - p.worth)[0];
      if (!best || best.worth <= still + 0.2) continue;
      const by = formatLength(Math.abs(at - o.offsetMm), d.units);
      found.push({ kind: 'door', label: `Move the door of ${r.name} ${by} along its wall${best.items.length > r.furniture.length ? ' and add a closet' : ''}`, next: put(next, best.items), rooms: [r], guess: best.worth - now });
    }
    yield* found.sort((p, q) => q.guess - p.guess).slice(0, 3);
  }
}

/** The larger bed goes to the room that has the space for it. */
function* exchanges(d: Design, f: Facts, r: RoomFacts): Generator<Try> {
  const bed = (q: RoomFacts) => q.furniture.filter((e) => /^bed/.test(e.type));
  const mine = bed(r);
  if (mine.length !== 1) return;
  for (const q of f.rooms) {
    const theirs = bed(q);
    if (q === r || q.kind !== 'bedroom' || theirs.length !== 1 || theirs[0]!.type === mine[0]!.type || q.areaMm2 < r.areaMm2 * 1.1) continue;
    const swap = { ...d, entities: { ...d.entities, [mine[0]!.id]: { ...mine[0]!, type: theirs[0]!.type }, [theirs[0]!.id]: { ...theirs[0]!, type: mine[0]!.type } } };
    const g = designFacts(swap);
    const [a, b] = [r, q].map((k) => again(g, k)).map((k) => (k ? arrangeBedroom(swap, g, k, null, 1)[0] : undefined));
    if (a && b) yield { kind: 'exchange', label: `Exchange the beds of ${r.name} and ${q.name}`, next: put(swap, [...a.items, ...b.items]), rooms: [r, q], guess: a.worth + b.worth - roomFit(f, r, r.furniture) - roomFit(f, q, q.furniture) };
  }
}

/**
 * Two changes that are worth it only together: the larger bed goes to another bedroom, and a wall of that room moves
 * to make it fit there. Looked at when no single change helps the room that has the larger bed now.
 */
function* together(d: Design, f: Facts, base: SpaceReport, r: RoomFacts): Generator<Try> {
  const bed = (q: RoomFacts) => q.furniture.filter((e) => /^bed/.test(e.type));
  const size = (e: FurnitureEntity) => { const c = entityRect(d, e)!; return (c.maxX - c.minX) * (c.maxY - c.minY); };
  const mine = bed(r);
  if (mine.length !== 1) return;
  const others = f.rooms.filter((q) => q !== r && q.kind === 'bedroom' && bed(q).length === 1 && size(mine[0]!) > size(bed(q)[0]!) * 1.1 && q.areaMm2 > r.areaMm2 * 0.9 && !q.furniture.some((e) => e.locked)).sort((a, b) => b.areaMm2 - a.areaMm2 || (a.room.key < b.room.key ? -1 : 1));
  for (const q of others) {
    const [big, small] = [mine[0]!, bed(q)[0]!];
    if (big.locked || small.locked) continue;
    const swap = { ...d, entities: { ...d.entities, [big.id]: { ...big, type: small.type }, [small.id]: { ...small, type: big.type } } };
    const g = designFacts(swap);
    const [left, grown] = [again(g, r), again(g, q)];
    const a = left && arrangeBedroom(swap, g, left, null, 1)[0];
    if (!a || !grown) continue;
    const first = put(swap, a.items);
    const h = designFacts(first);
    const room = again(h, grown);
    if (!room) continue;
    // names can follow the beds: the rooms are called what they are called now
    const words = (label: string) => `${label[0]!.toLowerCase()}${label.slice(1)}`.replace(`wall of ${room.name}`, `wall of ${q.name}`).replace(`into ${h.rooms.find((x) => sameFloor(h, r) === x)?.name ?? ''}`, `into ${r.name}`);
    for (const t of tries(first, h, spaceReport(first, { facts: h, like: base.score }), new Set<RecoveryKind>(['wall', 'storage']), room))
      if (t.kind === 'wall') yield { ...t, kind: 'exchange', label: `Exchange the beds of ${r.name} and ${q.name}, and ${words(t.label)}`, rooms: [r, q, ...t.rooms.flatMap((x) => f.rooms.filter((y) => y.room.levelId === x.room.levelId && y !== q && y !== r && y.furniture.some((e) => x.furniture.some((k) => k.id === e.id))))], guess: Math.max(t.guess, 0.5) };
  }
}

/** The design with the things that block a way somewhere else in their room; only things this change has moved. */
function elsewhere(was: Design, d: Design, x: Finding | undefined): Design | null {
  const ids = new Set((x?.ids ?? []).filter((id) => { const [a, b] = [was.entities[id], d.entities[id]]; return b?.kind === 'furniture' && a?.kind === 'furniture' && (a.cx !== b.cx || a.cy !== b.cy); }));
  if (!ids.size) return null;
  const r = designFacts(d).rooms.find((q) => q.furniture.some((e) => ids.has(e.id)));
  const at = r && resettled(d, r, ids, [...ids].map((id) => expand(entityRect(d, d.entities[id]!)!, 300)));
  return at ? put(d, at) : null;
}

const comfort = (s: SpaceReport, r: RoomFacts) => {
  const q = again(s.floor.facts, r);
  const space = q && s.floor.rooms.find((x) => x.room === q);
  return space ? roomComfort(space, s.floor.facts.d.units).met : 0;
};

/** a room by its floor and its bed, which stay when its name or outline changes */
const mark = (r: RoomFacts) => `${r.room.levelId}|${r.furniture.filter((e) => /^bed/.test(e.type)).map((e) => e.id).sort().join()}`;

/** How much the halls lack to a comfortable width, together: a wider bedroom is not paid for with a passage one squeezes through. */
const squeezed = (s: SpaceReport) => s.floor.facts.rooms.reduce((n, r) => n + r.halls.reduce((m, h) => m + Math.max(0, COMFORT_WAY_MM - h.widthMm), 0), 0);

/**
 * Says what it is looking at. Answer true to end it with the best found so far, every step of which has been
 * checked in full; stop asking, and nothing is changed.
 */
export function* recovering(d: Design, o: RecoveryOptions = {}): Generator<string, Recovery> {
  let enough = !!(yield 'the floor of your design');
  const kinds = new Set(o.kinds ?? (Object.keys(RECOVERY_KINDS) as RecoveryKind[]));
  const list0 = findings(d);
  const base = spaceReport(d, { findings: list0 });
  const counts = homeCounts(base.floor.facts);
  let cur = d;
  let list: readonly Finding[] = list0;
  let report = base;
  const steps: RecoveryStep[] = [];
  const stuck = new Map<string, string>();
  /** rooms without a way whose own floor has not changed since: only a bed of another floor could still help them */
  const settled = new Map<string, string>();
  const most = o.most ?? 24;
  let again0 = true;
  /** two changes at once are looked at when no single one is left in the whole home */
  let pairs = false;
  let paired = 0;
  /** the looks for this kind of change are used up */
  let spent = false;
  const can2 = kinds.has('exchange') && kinds.has('wall');
  let looks = 0;
  const said = (what: string) => `${what}. ${looks} ways looked at, score ${value(base).toFixed(1)}${steps.length ? `, now ${value(report).toFixed(1)}` : ''}`;
  while (again0 && !enough && steps.length < most) {
    again0 = false;
    const f = report.floor.facts;
    const poor = new Map(f.rooms.map((r) => [r, 0]));
    for (const p of report.score.parts) for (const w of p.why) for (const k of w.rooms) {
      const r = f.rooms.find((q) => q.room.key === k);
      if (r) poor.set(r, poor.get(r)! + w.points * p.share);
    }
    const rooms = f.rooms.filter((r) => r.kind === 'bedroom' && poor.get(r)! > LEAST_GAIN && (pairs || !stuck.has(r.room.key))).sort((a, b) => poor.get(b)! - poor.get(a)! || (a.room.key < b.room.key ? -1 : 1));
    for (const r of rooms) {
      enough ||= !!(yield said(r.name));
      if (enough) break;
      const now = value(report);
      const had = comfort(report, r);
      const all: (Try & { score: number; rank: number })[] = [];
      for (const t of pairs ? together(cur, f, report, r) : [...(settled.has(mark(r)) ? [] : tries(cur, f, report, kinds, r)), ...(kinds.has('exchange') ? exchanges(cur, f, r) : [])]) {
        if (t.guess <= 0.2) continue;
        if (enough || (pairs ? paired >= PAIR_LOOKS : looks - paired >= (o.looks ?? Infinity))) {
          spent = !enough;
          break;
        }
        looks++;
        if (pairs) paired++;
        const like = spaceReport(t.next, { like: report.score });
        const score = value(like);
        const more = ROOM_FIRST * (comfort(like, r) - had);
        if (score > now + ANY_GAIN && score + more > now + LEAST_GAIN && squeezed(like) <= squeezed(report) + WAYS_LOSS_MM) all.push({ ...t, score, rank: score + more });
        enough = !!(yield said(r.name));
      }
      // a room looked at in part gets no change: fewer looks give the first steps of the whole search. Pairs come last.
      if (enough || (spent && !pairs)) break;
      all.sort((a, b) => b.rank - a.rank);
      let why = all.length ? '' : 'no way was found to make it better with the walls, doors and windows around it';
      let tried = 0;
      let walked = 0;
      for (const t of all) {
        if (tried++ >= CHECKED || walked >= WALKED) break;
        enough = !!(yield said(`${r.name}, checking`));
        if (enough) break;
        const next = follow(cur, t.next);
        // most fail on something that shows without walking through the home
        const soon = newProblems(list, findings(next, { still: true }))[0]?.text;
        if (soon) {
          why ||= `the best way found would cause another problem: ${soon}`;
          continue;
        }
        walked++;
        const after = findings(next);
        const news = newProblems(list, after);
        const bad = news[0]?.text ?? crowding(f, next) ?? countChanges(counts, homeCounts(designFacts(next)))[0];
        if (bad) {
          // what stands in the way of people gets another place, twice at most
          const way = (t.again ?? 0) < 2 && news.every((x) => x.rule === 'access.split' || x.rule === 'access.room') ? elsewhere(cur, t.next, news[0]) : null;
          if (way) {
            const like = spaceReport(way, { like: report.score });
            if (value(like) > now + ANY_GAIN && squeezed(like) <= squeezed(report) + WAYS_LOSS_MM) all.splice(tried, 0, { ...t, next: way, again: (t.again ?? 0) + 1, score: value(like) });
          }
          why ||= `the best way found would cause another problem: ${bad}`;
          continue;
        }
        const full = spaceReport(next, { findings: after });
        if (value(full) <= now + ANY_GAIN || squeezed(full) > squeezed(report) + WAYS_LOSS_MM) continue;
        steps.push({ kind: t.kind, label: t.label, next, before: now, after: value(full), rooms: t.rooms.map((q) => q.room.key) });
        [cur, list, report] = [next, after, full];
        why = '';
        again0 = true;
        pairs = false;
        // a room next to one that has changed may have a way now; on another floor nothing is different
        const touched = new Set(t.rooms.map((q) => q.room.levelId));
        for (const q of f.rooms) if (touched.has(q.room.levelId)) settled.delete(mark(q));
        stuck.clear();
        break;
      }
      if (again0 || enough || spent) break;
      if (pairs) continue;
      const old = settled.get(mark(r));
      const text = old && !all.length ? old : why || 'nothing worth the work was found';
      settled.set(mark(r), text);
      stuck.set(r.room.key, `${r.name}: ${text}.`);
    }
    if (spent) again0 = false;
    if (!again0 && !enough && !pairs && can2) again0 = pairs = true;
    else if (spent) break;
    spent = false;
  }
  return { base, next: cur, report, steps, left: [...stuck.values()] };
}
export function recover(d: Design, o: RecoveryOptions = {}): Recovery {
  const run = recovering(d, o);
  for (;;) {
    const s = run.next();
    if (s.done) return s.value;
  }
}
