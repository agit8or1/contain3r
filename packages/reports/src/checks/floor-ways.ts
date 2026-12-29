/**
 * All ways to join an upper floor that is in parts, side by side (space-planning directive 2026-12-28, section 11):
 * what each costs by the estimate, what floor it gives, how far one walks, what of it is in the weather, and what an
 * engineer has to say. Ways that can be drawn are drawn and measured. Those that cannot be are listed with the reason
 * and without figures. Nothing here changes the design.
 */
import { formatArea, formatLength, type ContainerEntity, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, type Pt, type Rect } from '@contain3r/geometry';
import { costDifference } from './check.js';
import { newProblems, withServices } from './correct.js';
import { designFacts, type Facts, type RoomFacts } from './facts.js';
import { findings } from './findings.js';
import { floorLinks, floorParts, floorWalks, stairEnds, walkOnFloor, type FloorParts } from './floor-parts.js';
import { indoorWay } from './indoor-way.js';

export const FLOOR_WAYS_NOTICE = 'A comparison to choose from, not a design. No way is confirmed to carry or to be allowed: a structural engineer designs openings, bridges and decks, and the building department says how many ways out an upper floor needs. Every way keeps stairs, so none makes the upper floor reachable without steps.';
export const FLOOR_WAYS = {
  apart: 'As it is: two separate parts',
  container: 'One more container on top of one below',
  deck: 'A covered deck on the roof of a container below',
  'one-stair': 'The container, and one stair for the whole floor',
  bridge: 'An enclosed bridge over the open middle',
  moved: 'Upper containers moved together, with one stair or a shared landing in the middle',
} as const;
export type FloorWayId = keyof typeof FLOOR_WAYS;
export interface FloorWay {
  id: FloorWayId;
  label: string;
  /** now: the design as it is; drawn: worked out in full and can be tried; figures: worked out, not offered; not-drawn: no figures */
  state: 'now' | 'drawn' | 'figures' | 'not-drawn';
  /** the design with it, for a trial; only when drawn */
  next: Design | null;
  /** between the heads of the two stairs, and the part of it outdoors, mm; null: not worked out */
  walkMm: number | null;
  outdoorsMm: number;
  /** from the middle of the farthest room of the floor to the head of the nearest stair, mm */
  farthestMm: number | null;
  /** the estimate of the plans with it, less that without; null: not worked out, which is not nothing */
  cents: { is: number; low: number; high: number } | null;
  /** what the estimate leaves out, by name */
  without: string[];
  /** usable floor indoors gained, mm²; null: not worked out */
  floorMm2: number | null;
  weather: string;
  structure: string;
  points: string[];
}
export interface FloorWays {
  levelId: string;
  level: string;
  ways: FloorWay[];
}

const middle = (r: Rect): Pt => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
const size = (r: Rect) => (r.maxX - r.minX) * (r.maxY - r.minY);
const inside = (r: RoomFacts, p: Pt) => r.room.rects.some((q) => containsPt(q, p));

/** The stairs indoors that end on a floor, with the room they end in. */
function stairsTo(f: Facts, levelId: string): { e: OutdoorEntity; head: Pt; room: RoomFacts }[] {
  const below = f.d.levels[f.d.levels.findIndex((l) => l.id === levelId) - 1]?.id;
  return Object.values(f.d.entities).flatMap((e) => {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior' || e.levelId !== below) return [];
    const { head } = stairEnds(e, entityRect(f.d, e)!);
    const room = f.rooms.find((r) => r.room.levelId === levelId && inside(r, head));
    return room ? [{ e, head, room }] : [];
  });
}
/** Null when a room has no way to any stair on its own floor. */
function farthest(f: Facts, levelId: string): number | null {
  const stairs = stairsTo(f, levelId);
  let most = 0;
  for (const r of f.rooms) {
    if (r.room.levelId !== levelId) continue;
    const from = middle([...r.room.rects].sort((a, b) => size(b) - size(a))[0]!);
    const ways = stairs.flatMap((s) => indoorWay(f, r, from, s.room, s.head) ?? []);
    if (!ways.length) return null;
    most = Math.max(most, Math.min(...ways));
  }
  return most;
}
/** The shortest clear distance between a container of the first part and one of another that lie opposite each other. */
function gap(d: Design, x: FloorParts): number | null {
  const here = Object.values(d.entities).filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === x.levelId);
  const of = (n: number) => here.filter((c) => x.parts[n]!.some((r) => r.room.containerIds.includes(c.id))).map(containerRect);
  const all = of(0).flatMap((a) => x.parts.slice(1).flatMap((_, n) => of(n + 1)).flatMap((b) => {
    const [dx, dy] = [Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX), Math.max(a.minY, b.minY) - Math.min(a.maxY, b.maxY)];
    // opposite each other over the width of a hall at least
    return dx > 0 && dy < -HALL_MM ? [dx] : dy > 0 && dx < -HALL_MM ? [dy] : [];
  }));
  return all.length ? Math.min(...all) : null;
}
/** 4 ft: what a hall on a bridge is taken to be wide, to say what floor it would give */
const HALL_MM = 1219;
/** ways of one kind that are looked at before it is given up */
const TRIES = 4;

/** Every floor that is in parts, with the ways to join it. */
export function* comparingFloors(d: Design): Generator<string, FloorWays[]> {
  yield 'the floors';
  const f = designFacts(d);
  const len = (mm: number) => formatLength(Math.round(mm / 304.8) * 304.8, d.units);
  const m2 = (mm2: number) => formatArea(mm2, d.units);
  const base = findings(d);
  const good = <T extends { next: Design }>(found: readonly T[]): { x: T; next: Design } | null => {
    for (const x of found.slice(0, TRIES)) {
      const next = withServices(d, x.next);
      if (!newProblems(base, findings(next)).length) return { x, next };
    }
    return null;
  };
  const out: FloorWays[] = [];
  for (const x of floorParts(f)) {
    const level = f.levelName(x.levelId);
    const figures = (next: Design) => {
      const c = costDifference(d, next);
      return { cents: { is: c.cents, low: c.lowCents, high: c.highCents }, without: c.without, floorMm2: c.floorMm2 };
    };
    const none = { next: null, walkMm: null, outdoorsMm: 0, farthestMm: null, cents: null, without: [], floorMm2: null };
    const now = farthest(f, x.levelId);
    const beds = x.parts.map((p) => ({ beds: p.filter((r) => r.kind === 'bedroom').length, bath: p.some((r) => r.furniture.some((e) => e.type === 'toilet')) }));
    const suites = beds.every((b) => b.beds && b.bath);
    const ways: FloorWay[] = [{
      ...none, id: 'apart', label: FLOOR_WAYS.apart, state: 'now', walkMm: x.walkMm, farthestMm: now, cents: { is: 0, low: 0, high: 0 }, floorMm2: 0,
      weather: 'Indoors, by way of the floor below: down one stair and up another.',
      structure: 'Nothing new to carry.',
      points: [suites ? 'Each part has a bedroom and a toilet of its own, so they can be meant as separate suites: for guests, or for grown children.' : 'Not every part has a bedroom and a toilet of its own: at night someone goes down one stair and up another.'],
    }];

    yield 'one more container on top';
    const link = good(floorLinks(d, f, x));
    if (link) {
      const g = designFacts(link.next);
      ways.push({
        ...none, id: 'container', label: FLOOR_WAYS.container, state: 'drawn', next: link.next, walkMm: walkOnFloor(g, x), farthestMm: farthest(g, x.levelId), ...figures(link.next),
        weather: 'Indoors all the way.',
        structure: 'An engineer designs two openings through steel, and checks what the container below and the foundation carry.',
        points: [`${link.x.on.label ? `On top of ${link.x.on.label}. ` : ''}The new floor is a hall with closets along one side.`, 'It has its own delivery and crane lift.'],
      });
      yield 'one stair for the whole floor';
      const stairs = stairsTo(g, x.levelId);
      const single = stairs.length < 2 ? [] : stairs.flatMap((s) => {
        // all but one of them taken away
        const next = { ...link.next, entities: Object.fromEntries(Object.entries(link.next.entities).filter(([id]) => id === s.e.id || !stairs.some((q) => q.e.id === id))) };
        const h = designFacts(next);
        const far = farthest(h, x.levelId);
        return far === null ? [] : [{ s, next, far, freed: stairs.filter((q) => q !== s).reduce((n, q) => n + size(entityRect(d, q.e)!), 0) }];
      }).sort((a, b) => a.far - b.far);
      const [one] = single;
      if (one) {
        const raised = newProblems(base, findings(one.next));
        const c = figures(one.next);
        ways.push({
          ...none, id: 'one-stair', label: FLOOR_WAYS['one-stair'], state: 'figures', farthestMm: one.far, ...c,
          weather: 'Indoors all the way.',
          structure: 'As with the container. The floor is closed where the stair was, which has to be designed as well.',
          points: [
            `The stair taken away stands on ${m2(one.freed)} below, and its opening is as large above. What of that is of use depends on the rooms beside it.`,
            'What it costs to take the stair out and close the floor is not in the estimate.',
            'Not offered as a change: the whole floor then has one way down. Whether that is enough in a fire is for the building department.',
            ...raised.slice(0, 3).map((p) => `The check would then say: ${p.text}`),
          ],
        });
      }
    } else ways.push({ ...none, id: 'container', label: FLOOR_WAYS.container, state: 'not-drawn', weather: 'Indoors.', structure: 'For an engineer.', points: ['No container below lies free between the parts, with a wall of a common room at both its ends, without a new problem.'] });

    yield 'a covered deck';
    const walk = good(floorWalks(d, f, x));
    if (walk) {
      ways.push({
        ...none, id: 'deck', label: FLOOR_WAYS.deck, state: 'drawn', next: walk.next, walkMm: walk.x.walkMm, outdoorsMm: walk.x.outdoorsMm, farthestMm: now, ...figures(walk.next),
        weather: `${len(walk.x.outdoorsMm)} of the way is outdoors: a roof keeps off rain from above, not wind, snow and cold.`,
        structure: 'An engineer designs how the deck stands on the frame of the container below, and the cuts for two doors. The roof below has to stay tight.',
        points: ['No container more. Two outside doors more to lock at night.', 'It can be sat on as well as walked over.'],
      });
    } else ways.push({ ...none, id: 'deck', label: FLOOR_WAYS.deck, state: 'not-drawn', weather: 'Outdoors.', structure: 'For an engineer.', points: ['No roof of a container below lies free between the parts, with place for a door at both its ends, without a new problem.'] });

    const span = gap(d, x);
    ways.push({
      ...none, id: 'bridge', label: FLOOR_WAYS.bridge, state: 'not-drawn',
      weather: 'Indoors if it is closed and insulated all round, its underside too.',
      structure: span === null ? 'The parts do not lie opposite each other: an engineer would have to say whether a bridge is possible at all.' : `It would span about ${len(span)} with nothing below. Whether that can be done, and what carries its ends, only an engineer can say.`,
      points: [...(span === null ? [] : [`At ${len(HALL_MM)} wide it would give about ${m2(span * HALL_MM)} of hall and no room.`]), 'Not drawn and without a price, because its structure is not known.'],
    });
    const here = Object.values(d.entities).filter((e) => e.kind === 'container' && e.levelId === x.levelId).length;
    ways.push({
      ...none, id: 'moved', label: FLOOR_WAYS.moved, state: 'not-drawn',
      weather: 'Indoors all the way.',
      structure: 'Containers that no longer stand corner on corner need steel of their own below: for an engineer.',
      points: [`It is another home: the ${here} containers of this floor, their bathrooms and pipes, and the stairs would all get other places.`, 'Not worked out here. The setup wizard has layouts whose upper floor is in one piece.'],
    });
    out.push({ levelId: x.levelId, level, ways });
  }
  return out;
}
