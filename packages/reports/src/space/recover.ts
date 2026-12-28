/**
 * Making better use of a home's floor (directive 2026-12-28, sections 5, 6 and 18): one change after another,
 * each on a copy and each kept only when the score rises, the full check finds nothing new, and the home keeps
 * its bedrooms, bathrooms, beds, floors and containers. The score only ever rises, so it always comes to an
 * end; the design passed in is never changed; the same design always gives the same steps.
 */
import { bedsIn, formatLength, type Design, type FurnitureEntity, type WallEntity } from '@contain3r/model/v4';
import { crowding, follow, newProblems } from '../checks/correct.js';
import { countChanges, homeCounts } from '../checks/counts.js';
import { containsPt, entityRect, expand, intersectionArea } from '@contain3r/geometry';
import { designFacts, type Facts, type RoomFacts } from '../checks/facts.js';
import { findings, type Finding } from '../checks/findings.js';
import { withWallMoved } from '../checks/move-wall.js';
import { arrangeBedroom, resettled, roomFit, viewingGroups } from './arrange.js';
import { roomComfort, spaceReport, type SpaceReport } from './score.js';

export type RecoveryKind = 'furniture' | 'storage' | 'wall' | 'exchange';
export const RECOVERY_KINDS: Readonly<Record<RecoveryKind, string>> = {
  furniture: 'Furniture stood another way',
  storage: 'Storage added',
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
}
interface Try {
  kind: RecoveryKind;
  label: string;
  next: Design;
  rooms: RoomFacts[];
  guess: number;
}
const WALL_STEPS = [300, 600, 900, 1200, 1500, 1800, 2400] as const;
/** a change worth less is not worth the work */
const LEAST_GAIN = 0.15;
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

const holds = (r: RoomFacts, x: number, y: number) => r.room.rects.some((q) => containsPt(q, { x, y }));
/** the room that has most of the things of another one: the same room after a wall has moved */
const again = (f: Facts, r: RoomFacts) => f.rooms.find((q) => q.room.levelId === r.room.levelId && r.furniture.some((e) => q.furniture.some((x) => x.id === e.id && bedsIn(x.type)))) ?? null;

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
  const space = base.floor.rooms.find((q) => q.room === r);
  if (!kinds.has('wall') || !space || roomComfort(space, d.units).met > 0.98) return;
  const done = new Set<string>();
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
    for (const mm of WALL_STEPS) for (const along of [false, true]) {
      const near = along ? pushed(beyond(mm), mm) : beyond(mm);
      // with things beyond the wall: they go along with it, or each finds a new place in its room
      if (along && !near.length) continue;
      const shifted = lineMoved(d, w, away * mm, along ? near : []);
      if (!shifted) continue;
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
      if (!grown || g.rooms.length !== f.rooms.length || grown.areaMm2 <= r.areaMm2) continue;
      const words = `${formatLength(mm, d.units)} into ${other.name}${near.length ? (along ? ', with what stands at it' : ', and find new places for what stands there') : ''}`;
      const plain = [...arrangeBedroom(moved, g, grown, null, 1), ...(add ? arrangeBedroom(moved, g, grown, add, 1) : [])];
      for (const a of plain) yield { kind: 'wall', label: `Move the wall of ${r.name} ${words}${a.items.length > r.furniture.length ? ' and add a closet' : ''}`, next: put(moved, a.items), rooms: [r, other], guess: a.worth - now + 1 };
      if (!plain.length) yield { kind: 'wall', label: `Move the wall of ${r.name} ${words}`, next: moved, rooms: [r, other], guess: 0.5 };
    }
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

/** Says what it is looking at; stop asking to stop it, and nothing is changed. */
export function* recovering(d: Design, o: RecoveryOptions = {}): Generator<string, Recovery> {
  yield 'the floor of your design';
  const kinds = new Set(o.kinds ?? (Object.keys(RECOVERY_KINDS) as RecoveryKind[]));
  const list0 = findings(d);
  const base = spaceReport(d, { findings: list0 });
  const counts = homeCounts(base.floor.facts);
  let cur = d;
  let list: readonly Finding[] = list0;
  let report = base;
  const steps: RecoveryStep[] = [];
  const stuck = new Map<string, string>();
  const most = o.most ?? 24;
  let again0 = true;
  while (again0 && steps.length < most) {
    again0 = false;
    const f = report.floor.facts;
    const poor = new Map(f.rooms.map((r) => [r, 0]));
    for (const p of report.score.parts) for (const w of p.why) for (const k of w.rooms) {
      const r = f.rooms.find((q) => q.room.key === k);
      if (r) poor.set(r, poor.get(r)! + w.points * p.share);
    }
    const rooms = f.rooms.filter((r) => r.kind === 'bedroom' && poor.get(r)! > LEAST_GAIN && !stuck.has(r.room.key)).sort((a, b) => poor.get(b)! - poor.get(a)! || (a.room.key < b.room.key ? -1 : 1));
    for (const r of rooms) {
      yield r.name;
      const now = value(report);
      const all: (Try & { score: number })[] = [];
      for (const t of [...tries(cur, f, report, kinds, r), ...(kinds.has('exchange') ? exchanges(cur, f, r) : [])]) {
        if (t.guess <= 0.2) continue;
        const score = value(spaceReport(t.next, { like: report.score }));
        if (score > now + LEAST_GAIN) all.push({ ...t, score });
        yield r.name;
      }
      all.sort((a, b) => b.score - a.score);
      let why = all.length ? '' : 'no way was found to make it better with the walls, doors and windows around it';
      let tried = 0;
      let walked = 0;
      for (const t of all) {
        if (tried++ >= CHECKED || walked >= WALKED) break;
        yield `${r.name}, checking`;
        const next = follow(cur, t.next);
        // most fail on something that shows without walking through the home
        const soon = newProblems(list, findings(next, { still: true }))[0]?.text;
        if (soon) {
          why ||= `the best way found would cause another problem: ${soon}`;
          continue;
        }
        walked++;
        const after = findings(next);
        const bad = newProblems(list, after)[0]?.text ?? crowding(f, next) ?? countChanges(counts, homeCounts(designFacts(next)))[0];
        if (bad) {
          why ||= `the best way found would cause another problem: ${bad}`;
          continue;
        }
        const full = spaceReport(next, { findings: after });
        if (value(full) <= now + LEAST_GAIN) continue;
        steps.push({ kind: t.kind, label: t.label, next, before: now, after: value(full), rooms: t.rooms.map((q) => q.room.key) });
        [cur, list, report] = [next, after, full];
        why = '';
        again0 = true;
        // a room next to one that has changed may have a way now
        stuck.clear();
        break;
      }
      if (again0) break;
      stuck.set(r.room.key, `${r.name}: ${why || 'nothing worth the work was found'}.`);
    }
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
