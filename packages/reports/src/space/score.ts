/**
 * How well the floor of a home serves the people in it, 0 to 100, with every point that is missing explained
 * (directive 2026-12-28, section 16). A planning measure of this program: it says nothing about safety, a
 * building code or the structure, and what stands in the way of building is listed beside it, never averaged
 * away. A part that cannot be measured is left out and named; it is never counted as good.
 */
import { inText, SCORE_PARTS, bedsIn, formatArea, formatLength, type Design, type FurnitureType, type ScorePart } from '@contain3r/model/v4';
import { furnitureRect } from '@contain3r/geometry';
import { plumbingPlan } from '@contain3r/engine';
import { designFacts, glassMm2, type Facts, type RoomFacts } from '../checks/facts.js';
import { outdoorsOnly } from '../checks/plan.js';
import { steelImpact } from '../checks/steel.js';
import { NARROW_WAY_MM, stairSwings, swingClashes } from '../checks/ways.js';
import type { Finding } from '../checks/findings.js';
import { bedFitsRoom, furnitureFit, itemName, type FitResult } from './fit.js';
import { AREA_KINDS, spaceFloor, type RoomSpace, type SpaceFloor } from './floor.js';
import { nearness } from './near.js';

export interface Deduction {
  part: ScorePart;
  /** of the 100 points of its part */
  points: number;
  text: string;
  rooms: string[];
  ids: string[];
}
export interface PartScore {
  part: ScorePart;
  label: string;
  /** 0 to 100; null when it cannot be measured in this design */
  value: number | null;
  /** of the whole score, 0 to 1; 0 when it cannot be measured */
  share: number;
  why: Deduction[];
}
export interface SpaceScore {
  /** null when nothing can be measured */
  value: number | null;
  parts: PartScore[];
  /** what has to be solved whatever the score is */
  mustSolve: string[];
}
export interface SpaceReport {
  floor: SpaceFloor;
  fit: FitResult[];
  score: SpaceScore;
}

/** 1 % of the floor without use takes this many of the 100 points */
const SPARE_POINTS = 2.5;
const OUTDOORS = 'Reached only by going outdoors';
const HALL_SHARE = 0.12;
const HALL_POINTS = 3;
const NARROW_HALL_MM = 914;
const LONG_HALL_MM = 12_190;
const GLASS_SHARE = 0.08;
/** water, drain and vent pipe for each room with water: near the best and the worst of this program's sample homes */
const PIPE_GOOD_MM = 15_000;
const PIPE_FAR_MM = 75_000;
const STEEL_GOOD = 0.1;
const STEEL_FAR = 0.7;
/** closets and shelves for each person, by their floor */
const STORAGE_EACH_MM2 = 0.6e6;
const STORAGE = /^(closet|pantry|dresser|bookshelf|filingCab|storageShelves)$/;
export const SEATS: Readonly<Partial<Record<FurnitureType, number>>> = { sofa: 3, loveseat: 2, armchair: 1, theaterSeats: 3 };
const between = (v: number, good: number, far: number) => Math.min(1, Math.max(0, (v - good) / (far - good)));

const LIVED: ReadonlySet<string> = new Set(['bedroom', 'living', 'kitchen', 'theater']);
const glassOf = (r: RoomFacts) => ({ glass: r.openings.filter((x) => x.outside).reduce((n, x) => n + glassMm2(x.o), 0), need: GLASS_SHARE * r.areaMm2 });

/**
 * 0 to 1: how much of the room to use a thing is missing. An inch less than is comfortable is not as bad as no room at
 * all: up to 0.5 while it still works, from 0.6 where it does not.
 */
export function lackOf(x: FitResult): number {
  return Math.max(0, ...x.short.map((q) => (q.mm < q.leastMm ? 0.6 + 0.4 * between(q.leastMm - q.mm, 0, q.leastMm) : 0.5 * between(q.goodMm - q.mm, 0, Math.max(1, q.goodMm - q.leastMm)))));
}

export type ScoreBand = 'excellent' | 'good' | 'improve' | 'poor';
export const SCORE_BANDS: readonly (readonly [number, ScoreBand, string])[] = [[90, 'excellent', 'Excellent'], [80, 'good', 'Good'], [70, 'improve', 'Needs improvement'], [0, 'poor', 'Poor']];
/** By the whole number that is shown, so that a home shown with 90 is called what 90 is called. */
export const scoreBand = (value: number) => SCORE_BANDS.find(([from]) => Math.round(value) >= from) ?? SCORE_BANDS.at(-1)!;

export interface PlaceScore {
  /** the storey, and the room unless this is the whole storey */
  levelId: string;
  room: RoomFacts | null;
  /** null when nothing about it can be measured */
  value: number | null;
}
/**
 * The same measure for one room and for one storey, from what belongs to them alone: use of the floor, room size,
 * furniture and daylight; for a storey its halls as well. Neighbours, pipes and steel belong to the whole home.
 */
export function placeScores(r: SpaceReport): PlaceScore[] {
  type Part = readonly [ScorePart, number];
  const mean = (parts: readonly Part[]) => {
    const all = parts.reduce((n, [k]) => n + SCORE_PARTS[k].share, 0);
    return all ? parts.reduce((n, [k, v]) => n + SCORE_PARTS[k].share * Math.max(0, v), 0) / all : null;
  };
  const measured = r.floor.rooms.map((x) => {
    const things = r.fit.filter((q) => q.room === x.room);
    const all = things.reduce((n, q) => n + weight(q), 0);
    const floorMm2 = x.areas.reduce((n, a) => n + a.areaMm2, 0);
    const spareMm2 = x.areas.reduce((n, a) => n + a.spareMm2, 0);
    const { glass, need } = glassOf(x.room);
    const parts: Part[] = [
      ...(floorMm2 > 0 ? [['space', 100 - ((100 * spareMm2) / floorMm2) * SPARE_POINTS] as const] : []),
      ...(x.target ? [['rooms', 100 * roomComfort(x, 'metric').met] as const] : []),
      ...(all ? [['furniture', 100 - (100 * things.reduce((n, q) => n + weight(q) * lackOf(q), 0)) / all] as const] : []),
      ...(LIVED.has(x.room.kind) && need > 0 ? [['light', 100 * Math.min(1, glass / need)] as const] : []),
    ];
    return { x, parts, floorMm2, hallMm2: (x.snap.floor?.halls ?? []).reduce((n, h) => n + h.areaMm2, 0) };
  });
  return [...new Set(measured.map((m) => m.x.room.room.levelId))].flatMap((levelId): PlaceScore[] => {
    const on = measured.filter((m) => m.x.room.room.levelId === levelId);
    const parts = (['space', 'rooms', 'furniture', 'light'] as const).flatMap((k): Part[] => {
      const have = on.flatMap((m) => m.parts.filter(([p]) => p === k).map(([, v]) => [m.floorMm2, Math.max(0, v)] as const));
      const area = have.reduce((n, [a]) => n + a, 0);
      return area ? [[k, have.reduce((n, [a, v]) => n + a * v, 0) / area]] : [];
    });
    const floorMm2 = on.reduce((n, m) => n + m.floorMm2, 0);
    if (floorMm2 > 0) parts.push(['circulation', 100 - hallPoints(on.reduce((n, m) => n + m.hallMm2, 0) / floorMm2)]);
    return [{ levelId, room: null, value: mean(parts) }, ...on.map((m) => ({ levelId, room: m.x.room, value: mean(m.parts) }))];
  });
}
const hallPoints = (share: number) => (share > HALL_SHARE ? Math.min(45, 100 * (share - HALL_SHARE) * HALL_POINTS) : 0);
/** a bed counts as much as three other things */
const weight = (x: FitResult) => (/^bed/.test(x.type) ? 3 : 1);

/** 0 to 1: how comfortable the size of a room is, with the reason when it is not 1. */
export function roomComfort(r: RoomSpace, units: Design['units']): { met: number; why: string | null } {
  const t = r.target;
  if (!t) return { met: 1, why: null };
  const area = r.netMm2 >= t.good[0] * 0.98 ? 1 : r.netMm2 < t.leastMm2 ? 0 : 0.35 + (0.65 * (r.netMm2 - t.leastMm2)) / Math.max(1, t.good[0] - t.leastMm2);
  const wide = t.wideMm === null || !Number.isFinite(r.narrowMm) || r.narrowMm >= t.wideMm - 25 ? 1 : r.narrowMm < t.leastWideMm! ? 0 : 0.35 + (0.65 * (r.narrowMm - t.leastWideMm!)) / Math.max(1, t.wideMm - t.leastWideMm!);
  const says = [
    ...(area < 1 ? [`${formatArea(r.netMm2, units)}; ${formatArea(t.good[0], units)} to ${formatArea(t.good[1], units)} is ${t.own ? 'what you asked for' : 'comfortable'}`] : []),
    ...(wide < 1 ? [`${formatLength(r.narrowMm, units)} wide; ${formatLength(t.wideMm!, units)} or more is comfortable`] : []),
  ];
  return { met: Math.min(area, wide), why: says.length ? `${r.room.name} (${inText(t.label)}): ${says.join(', and ')}.` : null };
}

const mustSolve = (list: readonly Finding[]) => list.filter((x) => x.severity === 'critical').map((x) => x.text);

/** `like`: the score of nearly the same design: what takes longest (pipes, steel, the walk through the home) is taken from it, for comparing many plans before the best are measured in full. */
export function spaceReport(d: Design, o: { facts?: Facts; findings?: readonly Finding[]; like?: SpaceScore } = {}): SpaceReport {
  const f = o.facts ?? designFacts(d);
  const floor = spaceFloor(d, f);
  const fit = f.rooms.flatMap((r) => furnitureFit(f, r));
  const u = d.units;
  const why = new Map<ScorePart, Deduction[]>((Object.keys(SCORE_PARTS) as ScorePart[]).map((k) => [k, []]));
  const none = new Set<ScorePart>();
  const less = (part: ScorePart, points: number, text: string, rooms: readonly RoomFacts[] = [], ids: readonly string[] = []) => points >= 0.05 && why.get(part)!.push({ part, points, text, rooms: rooms.map((r) => r.room.key), ids: [...ids] });
  const floorMm2 = floor.totalMm2;

  if (!(floorMm2 > 0)) for (const k of why.keys()) none.add(k);
  else {
    /* the floor itself */
    for (const r of floor.rooms) for (const a of r.areas) if (a.spareMm2 > 0) less('space', ((100 * a.spareMm2) / floorMm2) * SPARE_POINTS, `${AREA_KINDS[a.kind].label}: ${formatArea(a.spareMm2, u)} in ${a.room.name}.`, [a.room]);

    /* the rooms: their size, and whether they serve as many people as live here */
    const sized = floor.rooms.filter((r) => r.target);
    if (!sized.length) none.add('rooms');
    for (const r of sized) {
      const c = roomComfort(r, u);
      if (c.why) less('rooms', (70 * (1 - c.met)) / sized.length, c.why, [r.room]);
    }
    if (floor.home && floor.people.home) {
      const count = (re: RegExp) => f.rooms.reduce((n, r) => n + r.furniture.filter((e) => re.test(e.type)).length, 0);
      const who = `${floor.people.home} ${floor.people.home === 1 ? 'person' : 'people'}${floor.people.said ? '' : ' (by the beds)'}`;
      const enough = (have: number, want: number, points: number, text: string) => have < want && less('rooms', points * (1 - have / want), text);
      const chairs = count(/^(diningChair|barStool)$/);
      const seats = f.rooms.reduce((n, r) => n + r.furniture.reduce((m, e) => m + (SEATS[e.type] ?? 0), 0), 0);
      const baths = f.rooms.filter((r) => r.kind === 'bathroom' && r.furniture.some((e) => e.type === 'toilet')).length;
      const beds = f.rooms.reduce((n, r) => n + r.furniture.reduce((m, e) => m + bedsIn(e.type) + (/^bed(King|Queen|Full)$/.test(e.type) ? 1 : 0), 0), 0);
      enough(chairs, floor.people.home, 12, `Seats at the table: ${chairs} for ${who}.`);
      enough(seats, floor.people.home, 8, `Seats to sit together: ${seats} for ${who}.`);
      enough(baths, Math.ceil(floor.people.home / 4), 6, `Bathrooms with a toilet: ${baths} for ${who}.`);
      if (floor.people.said) enough(beds, floor.people.home + floor.people.guests, 20, `Places to sleep: ${beds} for ${who}${floor.people.guests ? ` and ${floor.people.guests} guests` : ''}.`);
    }

    /* the furniture */
    if (!fit.length) none.add('furniture');
    const all = fit.reduce((n, x) => n + weight(x), 0);
    for (const x of fit) {
      if (x.state === 'good') continue;
      const s = [...x.short].sort((a, b) => a.mm - a.leastMm - (b.mm - b.leastMm))[0]!;
      const room = /^bed(King|Queen|Full)$/.test(x.type) && !bedFitsRoom(d, x.room, x.type) ? ' The room is too small for it whichever way it is turned.' : '';
      less('furniture', (100 * weight(x) * lackOf(x)) / all, `${itemName(x.type)} in ${x.room.name}: ${formatLength(s.mm, u)} free ${s.where}; ${formatLength(s.goodMm, u)} is comfortable${s.mm < s.leastMm ? `, ${formatLength(s.leastMm, u)} the least that works` : ''}.${room}`, [x.room], [x.id]);
    }

    /* getting around */
    const share = floor.hallMm2 / floorMm2;
    if (share > HALL_SHARE) less('circulation', hallPoints(share), `Halls take ${Math.round(100 * share)} % of the floor; up to ${100 * HALL_SHARE} % is usual for this program's plans.`);
    for (const r of f.rooms) for (const h of r.halls) {
      if (h.widthMm < NARROW_HALL_MM - 25) less('movement', 6 + 6 * between(NARROW_HALL_MM - h.widthMm, 0, 450), `${h.name} in ${r.name} is ${formatLength(h.widthMm, u)} wide at its narrowest; ${formatLength(NARROW_HALL_MM, u)} is comfortable.`, [r]);
      if (h.lengthMm > LONG_HALL_MM) less('circulation', 6, `${h.name} in ${r.name} is ${formatLength(h.lengthMm, u)} long.`, [r]);
    }
    if (o.like) why.get('movement')!.push(...o.like.parts.flatMap((p) => p.why.filter((w) => w.text.startsWith(OUTDOORS))));
    else {
      const { main, apart } = outdoorsOnly(f);
      if (main.length) for (const g of apart) less('movement', 20, `${OUTDOORS}: ${g.map((r) => r.name).join(', ')}.`, g);
    }

    for (const x of f.openings) if (x.passage && !x.outside && x.o.widthMm < NARROW_WAY_MM - 25) less('movement', 3 + 6 * between(NARROW_WAY_MM - x.o.widthMm, 0, 150), `A door of ${formatLength(x.o.widthMm, u)}; ${formatLength(NARROW_WAY_MM, u)} or more is comfortable.`, [], [x.o.id]);
    for (const c of swingClashes(f)) less('movement', 8, 'A door swings into another door or into something that stands there.', [], c.ids);
    for (const c of stairSwings(f)) less('movement', 8, `A door swings over the floor at the ${c.end} of a stair.`, [], [c.door, c.stair]);

    /* neighbours */
    const wishes = floor.home ? nearness(f) : [];
    const heavy = wishes.reduce((n, w) => n + w.weight, 0);
    if (!heavy) none.add('privacy');
    for (const w of wishes) if (w.met < 0.98) less('privacy', (100 * w.weight * (1 - w.met)) / heavy, w.text, w.rooms);

    /* storage */
    if (!floor.home || !floor.people.home) none.add('storage');
    else {
      const have = f.rooms.reduce((n, r) => n + r.furniture.reduce((m, e) => { const q = furnitureRect(e); return m + (STORAGE.test(e.type) ? (q.maxX - q.minX) * (q.maxY - q.minY) : 0); }, 0), 0) + floor.rooms.reduce((n, r) => n + (r.target?.uses.some((k) => k === 'closet' || k === 'pantry') ? r.netMm2 * 0.5 : 0), 0);
      const want = STORAGE_EACH_MM2 * floor.people.home;
      if (have < want) less('storage', 60 * (1 - have / want), `Closets, shelves and pantries stand on ${formatArea(have, u)}; ${formatArea(want, u)} is comfortable for ${floor.people.home}.`);
      const bare = f.rooms.filter((r) => r.kind === 'bedroom' && !r.furniture.some((e) => STORAGE.test(e.type)));
      const bedrooms = f.rooms.filter((r) => r.kind === 'bedroom').length;
      if (bare.length) less('storage', (40 * bare.length) / bedrooms, `No closet or dresser in ${bare.map((r) => r.name).join(', ')}.`, bare);
    }

    /* daylight */
    const lived = f.rooms.filter((r) => LIVED.has(r.kind));
    if (!lived.length) none.add('light');
    for (const r of lived) {
      const { glass, need } = glassOf(r);
      if (glass < need) less('light', (100 * (1 - glass / need)) / lived.length, `Glass in ${r.name}: ${formatArea(glass, u)}; ${formatArea(need, u)} gives this floor good light.`, [r]);
    }

    /* pipes and steel */
    if (!o.like) {
    const pipe = plumbingPlan(d).pipe.reduce((n, p) => n + p.lengthMm, 0);
    const wet = f.rooms.filter((r) => r.furniture.some((e) => /^(toilet|shower|bathtub|sink|vanity|washer|tub)/.test(e.type))).length;
    if (!(pipe > 0) || !wet) none.add('systems');
    else less('systems', 100 * between(pipe / wet, PIPE_GOOD_MM, PIPE_FAR_MM), `Pipes of ${formatLength(Math.round(pipe / 304.8) * 304.8, u)} for ${wet} rooms with water; rooms with water next to each other need less.`);
    const steel = steelImpact(d);
    less('cost', 100 * between(steel.share, STEEL_GOOD, STEEL_FAR), `${Math.round(100 * steel.share)} % of the container walls is cut away, which costs work and reinforcement; an engineer designs every opening.`);
    }
  }

  for (const p of o.like?.parts ?? []) {
    if (p.part !== 'systems' && p.part !== 'cost') continue;
    if (p.value === null) none.add(p.part);
    else why.set(p.part, [...p.why]);
  }
  const shares = (Object.keys(SCORE_PARTS) as ScorePart[]).map((k) => [k, none.has(k) ? 0 : (d.space?.shares?.[k] ?? SCORE_PARTS[k].share)] as const);
  const whole = shares.reduce((n, [, s]) => n + s, 0);
  const parts = shares.map(([part, s]): PartScore => {
    const list = why.get(part)!.sort((a, b) => b.points - a.points);
    return { part, label: SCORE_PARTS[part].label, value: none.has(part) ? null : Math.max(0, 100 - list.reduce((n, x) => n + x.points, 0)), share: whole ? s / whole : 0, why: list };
  });
  return { floor, fit, score: { value: whole ? parts.reduce((n, p) => n + (p.value ?? 0) * p.share, 0) : null, parts, mustSolve: mustSolve(o.findings ?? []) } };
}
