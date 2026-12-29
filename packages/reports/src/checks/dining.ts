/**
 * A chair at the table for everyone who lives there (directive 2026-12-28, sections 14 and 25). The table that is there
 * gets chairs at its ends, or a longer one takes its place, where all of it fits: room to sit down behind each chair,
 * no way, door or window in use, the floor at the foot and the head of stairs free, and nothing else moved. Offered as a step to see and leave out, never done unasked.
 */
import { FURNITURE_DEFS, OUTDOOR_DEFS, furnitureFront, type Design, type FurnitureEntity, type FurnitureType, type Rotation } from '@contain3r/model/v4';
import { entityRect, intersectionArea, unionRect, type Rect } from '@contain3r/geometry';
import { placer } from '../space/arrange.js';
import { spaceReport } from '../space/score.js';
import { peopleOf } from '../space/targets.js';
import { follow, newProblems } from './correct.js';
import { countChanges, homeCounts } from './counts.js';
import { designFacts, type RoomFacts } from './facts.js';
import { findings } from './findings.js';
import { landings } from './stair-space.js';

/** width of table for one person: a usual planning value */
const PLACE_MM = 610;
/** behind a chair, to sit down and get up; the same as the design check asks for */
const BEHIND_MM = 457;
const GAP = 40;
const STEP = 150;
/** chairs of a table stand at most this far from it */
const AT_TABLE_MM = 600;
/** places checked with the whole home, and how far apart they are */
const TRIES = 6;
const APART_MM = 450;
const TABLES: readonly FurnitureType[] = ['diningTable4', 'diningTable6'];

export interface DiningPlan {
  next: Design;
  label: string;
  room: string;
  /** places at tables and counters, before and after, and for how many people */
  from: number;
  to: number;
  people: number;
}
const isTable = (e: FurnitureEntity) => TABLES.includes(e.type);
const rect = (d: Design, e: FurnitureEntity): Rect => entityRect(d, e)!;
const away = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));
const TURNS: readonly Rotation[] = [0, 90, 180, 270];
/** the turn in which a chair looks this way */
const looking = (x: number, y: number): Rotation => TURNS.find((t) => { const g = furnitureFront('diningChair', t); return Math.round(g.x) === x && Math.round(g.y) === y; })!;

export interface Place { cx: number; cy: number; rot: Rotation; back: Rect }
/** Places around a table, those at its long sides first. */
export function placesAt(table: Rect): Place[] {
  const chair = FURNITURE_DEFS.diningChair;
  const [half, wide] = [chair.depthMm / 2, chair.widthMm / 2];
  const long = table.maxX - table.minX >= table.maxY - table.minY;
  const [lo, hi] = long ? [table.minX, table.maxX] : [table.minY, table.maxY];
  const [near, far] = long ? [table.minY, table.maxY] : [table.minX, table.maxX];
  const n = Math.max(1, Math.floor((hi - lo) / PLACE_MM));
  const at = (t: number, c: number, along: boolean, dir: 1 | -1): Place => {
    // `along`: the chair stands beside a long side; `dir`: the way it looks
    const swap = along === long;
    const [cx, cy] = swap ? [t, c] : [c, t];
    const [x, y] = swap ? [0, dir] : [dir, 0];
    const [from, to] = dir > 0 ? [c - half - BEHIND_MM, c + half] : [c - half, c + half + BEHIND_MM];
    const back = swap ? { minX: t - wide, maxX: t + wide, minY: from, maxY: to } : { minX: from, maxX: to, minY: t - wide, maxY: t + wide };
    return { cx, cy, rot: looking(x, y), back };
  };
  const sides = Array.from({ length: n }, (_, i) => lo + ((i + 0.5) * (hi - lo)) / n).flatMap((t) => [at(t, near - half - GAP, true, 1), at(t, far + half + GAP, true, -1)]);
  const mid = (near + far) / 2;
  return [...sides, at(mid, lo - half - GAP, false, 1), at(mid, hi + half + GAP, false, -1)];
}

/** Says what it looks at; null when everyone has a place, or none more can be had without giving something up. */
export function* seatingAll(d: Design): Generator<string, DiningPlan | null> {
  const f = designFacts(d);
  const people = peopleOf(d).home;
  const from = f.rooms.reduce((n, r) => n + r.furniture.filter((e) => /^(diningChair|barStool)$/.test(e.type)).length, 0);
  if (!people || from >= people) return null;
  const list = findings(d);
  const counts = homeCounts(f);
  const score = spaceReport(d, { facts: f, findings: list }).score.value ?? 0;
  const rooms = f.rooms.filter((r) => !r.room.tag.locked && r.furniture.some(isTable));
  for (const r of rooms) {
    for (const table of r.furniture.filter(isTable)) {
      const own = chairsOf(d, r, table);
      if (table.locked || own.some((e) => e.locked)) continue;
      const others = from - own.length;
      const place = placer(d, r);
      const floor = r.finished?.rects ?? [];
      if (!place || !floor.length) continue;
      const set = new Set([table.id, ...own.map((e) => e.id)]);
      const stairs = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && OUTDOOR_DEFS[e.type].kind === 'stairs' ? landings(d, e).filter((l) => l.levelId === table.levelId).map((l) => l.rect) : []));
      const taken = [...r.furniture.filter((e) => !set.has(e.id)).map((e) => rect(d, e)), ...stairs];
      const b = unionRect(floor)!;
      const free = (q: Rect) => floor.reduce((n, p) => n + intersectionArea(p, q), 0) > (q.maxX - q.minX) * (q.maxY - q.minY) - 200 && !taken.some((t) => intersectionArea(t, q) > 1);
      // the table that is there first: a longer one only where that seats more
      const spots: { e: FurnitureEntity; places: Place[]; mm: number }[] = [];
      for (const type of TABLES.slice(TABLES.indexOf(table.type))) {
        for (const rot of [table.rot, ((table.rot + 90) % 360) as Rotation]) {
          const xs = [table.cx];
          const ys = [table.cy];
          for (let x = b.minX + STEP; x < b.maxX; x += STEP) xs.push(Math.round(x));
          for (let y = b.minY + STEP; y < b.maxY; y += STEP) ys.push(Math.round(y));
          for (const cx of xs) for (const cy of ys) {
            const e: FurnitureEntity = { ...table, type, rot, cx, cy };
            const q = rect(d, e);
            if (!free(q)) continue;
            const places = placesAt(q).filter((p) => free(p.back)).slice(0, people - others);
            if (places.length <= own.length || !place.allowed(e, taken)) continue;
            spots.push({ e, places, mm: Math.hypot(cx - table.cx, cy - table.cy) + (rot === table.rot ? 0 : 300) + (type === table.type ? 0 : 200) });
          }
        }
      }
      spots.sort((x, y) => y.places.length - x.places.length || x.mm - y.mm);
      const looked: typeof spots = [];
      for (const s of spots) {
        if (looked.length >= TRIES) break;
        if (looked.some((o) => o.e.type === s.e.type && o.e.rot === s.e.rot && Math.hypot(o.e.cx - s.e.cx, o.e.cy - s.e.cy) < APART_MM)) continue;
        const chairs: FurnitureEntity[] = [];
        for (const p of s.places) {
          const was = own[chairs.length];
          const chair: FurnitureEntity = { ...(was ?? { id: freeId(d, table.id, chairs.length + 1), kind: 'furniture', levelId: table.levelId, type: 'diningChair' }), cx: p.cx, cy: p.cy, rot: p.rot };
          if (place.allowed(chair, [...taken, rect(d, s.e)])) chairs.push(chair);
        }
        if (chairs.length <= own.length) continue;
        looked.push(s);
        yield `a table for ${others + chairs.length}`;
        const next = follow(d, { ...d, entities: { ...d.entities, [s.e.id]: s.e, ...Object.fromEntries(chairs.map((e) => [e.id, e])) } });
        const after = findings(next);
        const facts = designFacts(next);
        // room behind a chair and the ways past the table are advice, not problems: here they count
        const advice = (xs: typeof list) => xs.filter((x) => x.rule.startsWith('livable.')).length;
        if (newProblems(list, after).length || advice(after) > advice(list) || countChanges(counts, homeCounts(facts)).length) continue;
        if ((spaceReport(next, { facts, findings: after }).score.value ?? 0) <= score) continue;
        const to = others + chairs.length;
        const what = s.e.type === table.type ? 'More chairs at the dining table' : 'A longer dining table';
        return { next, room: r.room.key, from, to, people, label: `${what} in ${r.name}: ${to} places instead of ${from}, for ${people} people` };
      }
    }
  }
  return null;
}
function chairsOf(d: Design, r: RoomFacts, table: FurnitureEntity): FurnitureEntity[] {
  const tables = r.furniture.filter(isTable);
  const near = (e: FurnitureEntity) => tables.map((t) => ({ t, mm: away(rect(d, e), rect(d, t)) })).sort((a, b) => a.mm - b.mm)[0]!;
  return r.furniture.filter((e) => e.type === 'diningChair' && near(e).t.id === table.id && near(e).mm < AT_TABLE_MM);
}
function freeId(d: Design, table: string, n: number): string {
  let id = `${table}-chair-${n}`;
  while (d.entities[id]) id += '-new';
  return id;
}
