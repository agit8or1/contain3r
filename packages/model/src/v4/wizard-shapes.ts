/**
 * Shaped homes of the design wizard (owner request 2026-12-22: "simple layout like side by side, or
 * square, pinwheel, etc"): in a line, L, U, a square and a pinwheel round a courtyard.
 *
 * A home is a chain of WINGS. A wing is a hall container (two 20′ ones end to end) with, along its
 * outer side, containers holding rooms whose doors open onto the hall. The first wing's outer side
 * is the great room on the ground floor (kitchen, dining, living, the front door), open to its hall.
 * Every hall touches the next, so the whole floor is reached through them; their inner sides look
 * onto the courtyard or garden. Floors above repeat the shape, with the containers they need, always
 * over containers of the floor below. The stair to the upper floor stands in the first hall, the one
 * to the third floor in the second hall.
 *
 * A wing is drawn in its own frame (length along x, outer side north) and then turned into place.
 */
import { SampleBuilder } from './samples.js';
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import { BAND, Band, endBedroom, mainSuite } from './row-homes.js';
import { FURNITURE_DEFS, type FurnitureType } from './catalog.js';
import type { Rotation } from './types.js';
import { CELL_MIN, cellMin, hallRoom, kitchenIsland, kitchenRow, pantries, readingEnd, isBathroom, isBedroom, roomName, type RoomSpec } from './wizard-rooms.js';

export type ShapeId = 'line' | 'l' | 't' | 'z' | 'u' | 'h' | 'e' | 'square' | 'pinwheel';

/** the bins at the end of a kitchen counter, with a little to spare */
const BINS_MM = 630;
const W = 2438;
const WALL_T = 102;
/** the stair and the garden door on the inner side of a hall (x in the wing's frame); the stair stays in one of two 20′ containers */
const STAIR = { minX: 600, maxX: 4600 };
/** in 40′ halls clear of the wing that begins at the east end, whose way in is no wider than its hall */
const STAIR_LONG = { minX: -500, maxX: 3500 };
/** in the east one of two 20′ containers, from where they meet: as far as it can be from the wing at the east end */
const STAIR_PAIR = { minX: 150, maxX: 4150 };
const stairOf = (i: Pick<ShapeInput, 'pair' | 'shape'>) => (i.shape === 't' || i.shape === 'h' ? STAIR : i.pair ? STAIR_PAIR : STAIR_LONG);
/**
 * The second flight of three storeys in the same hall as the first (owner request 2026-12-29: "still too much wasted
 * space"): it starts at the west end and arrives in the middle, so the floors above need no second wing for a stair.
 */
const STAIR_SECOND = { minX: -4700, maxX: -700 };
/** what a stair leaves of the way into a wing beside it, at least */
const WAY_PAST_MM = 1000;
const GARDEN_DOOR_X = -2500;
export const FRONT_DOOR_X = 1350;
/** the middle wing of a T, H or E */
const STEM_X = -1850;
/**
 * How far the rooms of a wing reach into the container of its hall (owner request 2026-12-29: "total wasted floor space
 * as big hallways"): what is left is a hall of 3′ 9″ between finished walls, not one as wide as a container.
 */
const HALL_CLEAR = 1150;
/** the suite's door from the hall that ends at it */
const SUITE_DOOR = 640;
/** the same where stairs stand along the outer wall: past them */
const LANDING_DOOR = 1640;
/** clear length of a bedroom across the whole end of a wing, where the hall stops: bed, closet and dresser */
const END_BEDROOM = 3650;
/** the longest a bedroom gets while another room beside it can take the rest: across the end of a wing, and beside its hall */
const END_BEDROOM_MOST = 5200;
const BEDROOM_MOST = 7000;
const END_BEDS: Readonly<Partial<Record<RoomSpec['type'], readonly FurnitureType[]>>> = { king: ['bedKing'], queen: ['bedQueen'], queenDesk: ['bedQueen'], twin: ['bedTwin'], twoTwins: ['bedTwin', 'bedTwin'] };
const hallWall = (clear: number) => W / 2 - 115 - clear - WALL_T / 2;
/** an open stretch this long becomes a sitting room */
const LOUNGE_MM = 3700;

interface Wing {
  cx: number;
  cy: number;
  rot: Rotation;
  /** ends of the hall that are outside walls */
  free: ('W' | 'E')[];
  /** another hall meets the inner side where the garden door would be */
  noDoor?: true;
  /** where the garden door goes when a wing stands in its usual place */
  doorX?: number;
  /** the end where a main suite can stand, when not the last free one: another wing meets the other */
  suite?: 'W';
}

interface Variant {
  wings: Wing[];
  links: [number, number][];
}
/**
 * The wings of each version of a shape, smallest first, and the pairs of halls that meet. After a
 * shape itself come versions with longer wings (owner request 2026-12-22: "some layouts wont work
 * with xx amount of containers"): a further wing end to end with one of its legs, or with the front.
 */
function variants(shape: ShapeId, L: number, court: Court = { widerMm: 0, storeys: 1, pair: false }): Variant[] {
  const base = shapes(shape, L, court);
  const [westX, eastX] = sides(L, court.widerMm);
  if (shape === 'line') return base;
  const down = (L + W) / 2 + L;
  const side = (L - W) / 2;
  const leg = (cx: number, rot: 90 | 270): Wing => ({ cx, cy: down, rot, free: [rot === 90 ? 'E' : 'W'] });
  // [the wing made longer, the new one]
  const legs: [number, Wing][] =
    shape === 'l' ? [[1, leg(side, 90)]] : shape === 't' ? [[1, leg(STEM_X, 90)]] : shape === 'u' ? [[1, leg(eastX, 90)], [2, leg(westX, 270)]] : shape === 'e' ? [[2, leg(STEM_X, 90)]] : [];
  const more: [number, Wing][] = [...legs, [0, { cx: -L, cy: 0, rot: 0, free: ['W'] }]];
  const out = [...base];
  for (const [from, wing] of more) {
    const v = out.at(-1)!;
    out.push({
      wings: [...v.wings.map((w, i) => (i === from ? { ...w, free: w.free.filter((f) => f !== wing.free[0]) } : w)), wing],
      links: [...v.links, [from, v.wings.length]],
    });
  }
  return out;
}
/** A courtyard wider or narrower than its layout makes it by itself (space-planning directive 2026-12-28, section 12). */
interface Court {
  widerMm: number;
  storeys: number;
  pair: boolean;
}
/** Where the side wings of a U or a square stand. Wider: both move out. Narrower: the west one moves in, for the stair is by the east one. */
const sides = (L: number, wider: number): [number, number] => {
  const side = (L - W) / 2;
  return wider < 0 ? [-side - wider, side] : [-side - wider / 2, side + wider / 2];
};
/** The garden door of the first hall, clear of the side wings, the stair and the joint of two containers; null when there is no such place. */
function courtDoor(L: number, c: Court): number | null {
  const [west, east] = sides(L, c.widerMm);
  const [from, to] = [west + W / 2, Math.min(east - W / 2, c.storeys > 1 ? (c.pair ? STAIR : STAIR_LONG).minX : Infinity)];
  const half = 950;
  return [Math.max(GARDEN_DOOR_X, from + half + 50), -GARDEN_DOOR_X].find((x) => x - half >= from && x + half <= to && (!c.pair || Math.abs(x) >= half + 100)) ?? null;
}
export const COURTYARD_SHAPES: readonly ShapeId[] = ['u', 'square'];
/** how much a courtyard may be wider or narrower than usual: the halls still meet over their whole width, or half of it */
export const COURTYARD_CHANGE_FT = 8;
/** The clear width between the side wings and the depth of the courtyard, as the layout makes them by itself. */
export const courtyardOf = (spec: SpecId, pair: boolean) => {
  const L = CONTAINER_SPECS[spec].external.lengthMm * (pair ? 2 : 1);
  return { widthMm: L - 2 * W, depthMm: L };
};
function shapes(shape: ShapeId, L: number, court: Court): Variant[] {
  const door = COURTYARD_SHAPES.includes(shape) && court.widerMm ? courtDoor(L, court) : GARDEN_DOOR_X;
  const a: Wing = { cx: 0, cy: 0, rot: 0, free: ['W', 'E'], ...(door === null ? { noDoor: true } : door === GARDEN_DOOR_X ? {} : { doorX: door }) };
  const [westX, eastX] = sides(L, court.widerMm);
  const side = (L - W) / 2;
  const down = (L + W) / 2;
  if (shape === 'line')
    return [2, 3].map((n) => ({
      wings: Array.from({ length: n }, (_, i): Wing => ({ cx: i * L, cy: 0, rot: 0, free: i === 0 ? ['W'] : i === n - 1 ? ['E'] : [] })),
      links: Array.from({ length: n - 1 }, (_, i): [number, number] => [i, i + 1]),
    }));
  // the middle wing of a T, H and E meets the first hall west of its stair
  const front: Wing = { ...a, noDoor: true };
  const stem: Wing = { cx: STEM_X, cy: down, rot: 90, free: [] };
  // the outer wings of an E stand half a container further out, so that the gardens beside the middle one are wide enough to use
  const outer = side + (shape === 'e' ? W / 2 : 0);
  const right: Wing = { cx: outer, cy: down, rot: 90, free: ['E'] };
  const left: Wing = { cx: -outer, cy: down, rot: 270, free: ['W'] };
  if (shape === 't') return [{ wings: [front, { ...stem, free: ['E'] }], links: [[0, 1]] }];
  if (shape === 'h') return [{ wings: [front, stem, { cx: 0, cy: L + W, rot: 180, free: ['W', 'E'], doorX: -4600, suite: 'W' }], links: [[0, 1], [1, 2]] }];
  if (shape === 'e') return [{ wings: [front, right, { ...stem, free: ['E'] }, left], links: [[0, 1], [0, 2], [0, 3]] }];
  if (shape === 'z') return [{ wings: [a, { ...right, free: [] }, { cx: L - W, cy: L + W, rot: 180, free: ['W', 'E'], suite: 'W' }], links: [[0, 1], [1, 2]] }];
  if (shape === 'l') return [{ wings: [a, { cx: side, cy: down, rot: 90, free: ['E'] }], links: [[0, 1]] }];
  if (shape === 'u')
    return [
      {
        wings: [a, { cx: eastX, cy: down, rot: 90, free: ['E'] }, { cx: westX, cy: down, rot: 270, free: ['W'] }],
        links: [[0, 1], [0, 2]],
      },
    ];
  if (shape === 'square')
    return [
      {
        wings: [a, { cx: eastX, cy: down, rot: 90, free: [] }, { cx: 0, cy: L + W, rot: 180, free: ['W', 'E'] }, { cx: westX, cy: down, rot: 270, free: [] }],
        links: [[0, 1], [1, 2], [2, 3], [3, 0]],
      },
    ];
  return [
    {
      wings: [
        { ...a, free: ['W'] },
        { cx: down, cy: side, rot: 90, free: ['W'] },
        { cx: W, cy: L, rot: 180, free: ['W'] },
        { cx: -side, cy: down, rot: 270, free: ['W'] },
      ],
      links: [[0, 1], [1, 2], [2, 3], [3, 0]],
    },
  ];
}

export interface ShapeInput {
  shape: ShapeId;
  storeys: number;
  spec: SpecId;
  /** two containers end to end make a hall (20′) */
  pair: boolean;
  /** rooms that go upstairs first, and those of the ground floor */
  upper: readonly RoomSpec[];
  ground: readonly RoomSpec[];
  /** a U or a square: how much wider (or, below 0, narrower) the courtyard is than usual */
  widerMm?: number;
  /** one wing is the living room, both containers wide and open to the kitchen, where the rooms fit beside it: the middle one of an E, with bedrooms upstairs also in an L, a T and a U */
  livingWing?: boolean;
  /** clear width of the halls along rooms, where more than usual is asked for */
  hallMm?: number;
  /** wings that end freely may be of 20′ containers where their rooms fit */
  shortWings?: boolean;
  /** three storeys: both flights of stairs in the first hall */
  oneStairHall?: boolean;
}

/** One floor: which halls it has, and which room containers (wing, part of it). */
interface Floor {
  halls: number[];
  units: { wing: number; part: number }[];
}
interface Placed {
  rooms: RoomSpec[];
}
export interface ShapeLayout {
  variant: number;
  containers: number;
  floors: Floor[];
  /** both flights of stairs in the first hall */
  oneStairHall?: boolean;
  /** wings of 20′ containers */
  short?: readonly number[];
  /** rooms by `floor:wing:part` */
  placed: Map<string, Placed>;
}
const key = (f: number, w: number, p: number) => `${f}:${w}:${p}`;

const clearLength = (spec: SpecId) => {
  const b = new SampleBuilder('', ['Ground'], new Date(0));
  b.box('x', 0, spec, 0, 0);
  const r = b.room('x');
  return r.maxX - r.minX;
};
/** the 20′ container of the same height */
const shortSpec = (spec: SpecId) => spec.replace(/^\d+/, '20') as SpecId;
/** Wings that may be shorter than the first: they hang on it at one end, end freely at the other and have no stair. */
const mayBeShort = (i: ShapeInput, v: Variant, w: number) => !!i.shortWings && !i.pair && ['l', 't', 'u', 'e'].includes(i.shape) && slim(i, w) && v.wings[w]!.free.length === 1 && v.wings[w]!.rot % 180 !== 0 && v.links.filter((l) => l.includes(w)).length === 1;
const least = (r: RoomSpec) => (r.across ? END_BEDROOM : cellMin(r));
const used = (rooms: readonly RoomSpec[]) => rooms.reduce((n, r) => n + least(r), 0) + WALL_T * Math.max(0, rooms.length - 1);

/** Every floor plan with its first containers, in the order they are added. */
function floorsFrom(order: readonly ({ hall: number } | { wing: number; part: number })[], least: number): Floor[] {
  const out: Floor[] = [];
  const cur: Floor = { halls: [], units: [] };
  for (const x of order) {
    if ('hall' in x) cur.halls.push(x.hall);
    else cur.units.push(x);
    // a floor above always has rooms, never only a hall
    if (cur.halls.length >= least && cur.units.length) out.push({ halls: [...cur.halls], units: [...cur.units] });
  }
  return out;
}

const within = (a: Floor, b: Floor, onGreatRoom: boolean) =>
  a.halls.every((h) => b.halls.includes(h)) && a.units.every((u) => (onGreatRoom && u.wing === 0) || b.units.some((v) => v.wing === u.wing && v.part === u.part));

/**
 * No stair stands in the hall of this wing: its rooms can reach into it. With `floor`: none on that floor, where the hall
 * of another floor of the wing may have one (each stair stands on one floor and arrives on the next).
 */
const slim = (i: Pick<ShapeInput, 'storeys' | 'oneStairHall'>, wing: number, floor?: number) =>
  (wing > 0 && (!!i.oneStairHall || wing >= i.storeys - 1)) || (floor !== undefined && !i.oneStairHall && floor !== wing && floor !== wing + 1);
/** the same from the key of a container of rooms */
const slimAt = (i: Pick<ShapeInput, 'storeys' | 'oneStairHall'>, k: string) => slim(i, Number(k.split(':')[1]), Number(k.split(':')[0]));
/** Where the main suite can stand: the outside end of a wing, of one container and without a stair. */
/** The wing that is the living room itself: no hall in it, and no rooms. */
const LIVING_WING: Readonly<Partial<Record<ShapeId, number>>> = { e: 2 };
/** The same with bedrooms upstairs: what would stand empty below is the living room, open to the gardens. */
const LIVING_WING_BELOW: Readonly<Partial<Record<ShapeId, number>>> = { e: 2, u: 1, l: 1, t: 1 };
const livingWingOf = (i: ShapeInput, wings: readonly Wing[]): number | undefined => {
  if (!i.livingWing || i.pair) return undefined;
  const w = i.storeys === 1 ? LIVING_WING[i.shape] : LIVING_WING_BELOW[i.shape];
  // a wing with a stair in its hall has no room for it, and one that leads on to another is a way through
  return w !== undefined && slim(i, w) && wings[w]?.free.includes('E') ? w : undefined;
};
const suiteEnd = (i: ShapeInput, wings: readonly Wing[], wing: number, floor = 0, alone = false) => {
  // round a courtyard every hall leads on to the next one: only upstairs, where the first hall stands alone, an end is free
  if (i.pair || ((i.shape === 'pinwheel' || i.shape === 'square') && !(alone && floor > 0 && wing === 0))) return undefined;
  if (slim(i, wing, floor)) return wings[wing]!.suite ?? wings[wing]!.free.at(-1);
  // both flights in this hall: on the top floor the end away from them (outside there, also where a wing goes on below), on the floor between none
  if (i.oneStairHall) return alone && floor === 2 ? 'E' : undefined;
  // on the floor where the stairs of this hall arrive: the end behind them, when no other wing is on this floor
  return alone && floor === wing + 1 ? 'W' : undefined;
};

/** Put the rooms in the room containers; null when they do not fit. */
function pack(i: ShapeInput, floors: readonly Floor[], lens: readonly number[], wings: readonly Wing[]): Map<string, Placed> | null {
  const living = livingWingOf(i, wings);
  if (living !== undefined && floors[0]!.units.some((u) => u.wing === living)) {
    // its container is in the plan and stays empty of rooms
    // on the ground floor only: above it there can be bedrooms
    const rest = floors.map((f, k) => (k === 0 ? { ...f, units: f.units.filter((u) => u.wing !== living) } : f));
    // the study at the quiet end of it, with the gardens on both sides
    const study = i.ground.find((r) => r.type === 'study');
    const across = study && lens[living]! >= STUDY_ACROSS + SEATS_MM;
    // a short wing has no room for it: it goes to the bedrooms
    const p = pack({ ...i, livingWing: false, ground: across ? i.ground.filter((r) => r !== study) : i.ground }, rest, lens, wings);
    // where the rooms need that wing, it is a wing of rooms
    if (p) return new Map([...p, [key(0, living, 0), { rooms: across ? [{ ...study, across: true }] : [] }]]);
  }
  // a short middle wing that the living room does not fit in
  const alone = living !== undefined && lens[living]! < STUDY_ACROSS + SEATS_MM ? living : undefined;
  const placed = new Map<string, Placed>();
  const ends = new Map<Placed, 'W' | 'E' | undefined>();
  const long = new Map<Placed, number>();
  const lenOf = (p: Placed) => long.get(p)!;
  const slot = (f: number) =>
    floors[f]!.units.map((u) => {
      const p: Placed = { rooms: [] };
      placed.set(key(f, u.wing, u.part), p);
      long.set(p, lens[u.wing]!);
      ends.set(p, suiteEnd(i, wings, u.wing, f, floors[f]!.halls.length === 1));
      return p;
    });
  const down = slot(0);
  const up = floors.slice(1).flatMap((_, k) => slot(k + 1));
  const put = (r: RoomSpec, into: readonly Placed[]) => {
    const s = into.find((p) => used([...p.rooms, r]) <= lenOf(p) && (r.type !== 'suite' || ends.get(p) !== undefined));
    s?.rooms.push(r);
    return !!s;
  };
  // the washer and dryer may stand upstairs by the bedrooms, and a guest room where the main suite is below; what belongs to the living rooms may not, nor a guest toilet
  const suiteBelow = i.ground.some((r) => r.type === 'suite');
  const moved = (r: RoomSpec) => r.type === 'laundry' || (suiteBelow && isBedroom(r.type));
  for (const r of i.ground) if (!put(r, down) && !(moved(r) && put(r, up))) return null;
  // the main bedroom across the free end of the top floor, where both stairs are in the hall below
  const ending = i.oneStairHall ? up.filter((p) => ends.get(p) !== undefined) : [];
  for (const r of i.upper) if (!(r.main && isBedroom(r.type) && put(r, ending)) && !put(r, up) && !put(r, down)) return null;
  // a washer upstairs may not press the bedrooms beside it: each keeps room for a window clear of its bed
  if (up.some((p) => p.rooms.some((r) => i.ground.includes(r)) && lenOf(p) - used(p.rooms) < 900 * p.rooms.filter((r) => isBedroom(r.type)).length)) return null;
  if (!i.pair) {
    const floorOf = new Map<Placed, number>([...down.map((p) => [p, 0] as const), ...floors.slice(1).flatMap((f, k) => f.units.map((u) => [placed.get(key(k + 1, u.wing, u.part))!, k + 1] as const))]);
    const broadOf = new Set([...placed].flatMap(([k, p]) => (slimAt(i, k) ? [p] : [])));
    settle([...floorOf.keys()], lenOf, floorOf, (p) => ends.get(p) !== undefined, (p) => broadOf.has(p), i.oneStairHall);
  }
  // two short containers end to end: the container with the main bedroom, its bathroom and all, changes places with one
  // that stands in a wider spot of its floor
  if (i.pair) {
    const floorAt = (k: string) => k.split(':')[0];
    const broad = (k: string) => slimAt(i, k);
    const main = [...placed].find(([k, p]) => !broad(k) && p.rooms.some((r) => r.main && isBedroom(r.type)));
    const near = main ? [...placed].filter(([k, q]) => q !== main[1] && floorAt(k) === floorAt(main[0]) && q.rooms.length) : [];
    const other = near.find(([k, q]) => broad(k) && lenOf(q) === lenOf(main![1]));
    if (main && other) [main[1].rooms, other[1].rooms] = [other[1].rooms, main[1].rooms];
    else if (main) {
      // without such a spot, its bathroom moves next door where there is room for it, and the main bedroom gets the length
      const bath = main[1].rooms.find((r) => isBathroom(r.type));
      const beside = bath && near.find(([k, q]) => k.split(':')[1] === main[0].split(':')[1] && used([...q.rooms, bath]) <= lenOf(q));
      if (beside) {
        main[1].rooms = main[1].rooms.filter((r) => r !== bath);
        beside[1].rooms = [...beside[1].rooms, bath];
      }
    }
  }
  for (const p of placed.values()) {
    const len = lenOf(p);
    const own = p.rooms.filter((r) => r.type === 'suite');
    const rest = wetTogether(p.rooms.filter((r) => r.type !== 'suite'));
    const end = ends.get(p);
    // what is left over is a room of its own where it is long enough: a dressing room by the suite, a storeroom where the wing begins
    const spare = () => len - used([...own, ...rest]) - rest.reduce((n, r) => n + GAINS(r), 0);
    if (i.storeys === 1 && !i.pair && end !== undefined && p.rooms.length && spare() >= LOUNGE_MM) {
      // the washer and dryer get a room again where a bathroom had to take them
      const with2 = [...placed.values()].flatMap((q) => q.rooms).concat(rest).find((r) => r.laundry);
      if (with2 && !rest.includes(with2)) {
        for (const q of placed.values()) q.rooms = q.rooms.map((r) => (r === with2 ? { type: r.type, ...(r.size ? { size: r.size } : {}) } : r));
        rest.unshift({ type: 'laundry' });
      }
      if (own.length && spare() >= CELL_MIN.dressing + WALL_T) rest.push({ type: 'dressing' });
      if (spare() >= CELL_MIN.storeroom + WALL_T && ![...placed.values()].some((q) => q.rooms.some((r) => r.type === 'storeroom'))) rest.unshift({ type: 'storeroom' });
    }
    // without a suite, a bedroom stands across the end of the wing where there is room for it
    const wide = (r: RoomSpec) => END_BEDS[r.type] !== undefined;
    const main = rest.findIndex((r) => r.main && wide(r));
    const last = own.length || end === undefined ? -1 : main >= 0 ? main : rest.findLastIndex(wide);
    if (last >= 0 && used(rest) - cellMin(rest[last]!) + END_BEDROOM <= len) own.push({ ...rest.splice(last, 1)[0]!, across: true });
    // a study alone in its wing is the wing: no hall past it to a door at its far end
    if (alone !== undefined && p === placed.get(key(0, alone, 0)) && !own.length && rest.length === 1 && rest[0]!.type === 'study') own.push({ ...rest.pop()!, across: true });
    p.rooms = end === 'W' ? [...own, ...rest.reverse()] : [...rest, ...own];
  }
  return placed;
}
/** how much longer than its least length a room beside a hall gets better by */
const GAINS = (r: RoomSpec): number => (isBedroom(r.type) ? 900 : r.type === 'suite' ? 0 : isBathroom(r.type) || r.type === 'laundry' ? 300 : r.type === 'study' ? 600 : r.type === 'dressing' || r.type === 'storeroom' ? 300 : Infinity);
/** How badly the rooms of one floor are shared out over its wings: bedrooms far from a bathroom, water in many places, length nobody has a use for. */
function fault(all: readonly Placed[], lens: readonly number[], floorOf: readonly number[], wide: readonly boolean[], broad: readonly boolean[]): number {
  const serves = (r: RoomSpec) => isBathroom(r.type) && r.type !== 'half';
  let n = 0;
  for (const [k, { rooms }] of all.entries()) {
    const bath = rooms.some(serves);
    const near = all.some((p, j) => floorOf[j] === floorOf[k] && p.rooms.some(serves));
    // the next wing is far, another floor farther
    n += bath || !all.some((p) => p.rooms.some(serves)) ? 0 : (near ? 3 : 8) * rooms.filter((r) => isBedroom(r.type)).length;
    // a king bed has room beside it only in a room across the end of a wing
    if (!wide[k] && wide.some(Boolean) && rooms.some((r) => r.main && r.type === 'king')) n += 4;
    // the main bedroom is wider beside a narrow hall than in one container
    if (!wide[k] && !broad[k] && rooms.some((r) => r.main) && all.some((_, j) => broad[j] || wide[j])) n += 4;
    // bedrooms are upstairs where there is an upstairs, unless a whole wing below would stand empty
    if (floorOf[k] === 0 && floorOf.some((f) => f > 0)) n += rooms.filter((r) => isBedroom(r.type)).length;
    if (!bath && rooms.some((r) => r.type === 'laundry')) n += 0.5;
    // a study is quieter away from the children's rooms
    if (rooms.some((r) => r.type === 'study')) n += 0.3 * rooms.filter((r) => isBedroom(r.type)).length;
    n += (2 * Math.max(0, lens[k]! - used(rooms) - rooms.reduce((m, r) => m + GAINS(r), 0))) / 1000;
  }
  return n;
}
const GROUND_ONLY: ReadonlySet<RoomSpec['type']> = new Set(['theater', 'studio', 'familyRoom', 'kitchen', 'suite', 'study']);
/** Rooms that first went where they fit move to another wing of their floor, or change places, while that makes the plan better. */
function settle(all: readonly Placed[], lenOf: (p: Placed) => number, on: ReadonlyMap<Placed, number>, takesSuite: (p: Placed) => boolean, isBroad: (p: Placed) => boolean, stays = false) {
  const fits = (p: Placed, rooms: readonly RoomSpec[]) => used(rooms) <= lenOf(p) && (takesSuite(p) || !rooms.some((r) => r.type === 'suite')) && rooms.filter((r) => r.type === 'suite').length < 2;
  const floorOf = all.map((p) => on.get(p)!);
  const wide = all.map(takesSuite);
  const broad = all.map(isBroad);
  const lens = all.map(lenOf);
  let now = fault(all, lens, floorOf, wide, broad);
  for (let round = 0; round < 20; round++) {
    let best: { a: Placed; b: Placed; ra: RoomSpec[]; rb: RoomSpec[]; n: number } | null = null;
    for (const a of all)
      for (const b of all) {
        if (a === b) continue;
        // a floor above always has rooms
        const last = on.get(a)! > 0 && all.filter((p) => on.get(p) === on.get(a)).every((p) => p === a || !p.rooms.length) && a.rooms.length === 1;
        for (const x of a.rooms)
          for (const y of last ? b.rooms : [null, ...b.rooms]) {
            // what belongs to the living rooms stays on its floor
            if (on.get(a) !== on.get(b) && [x, y].some((r) => r && GROUND_ONLY.has(r.type))) continue;
            // the main bedroom keeps the end of a floor that only two stairs leave free
            if (stays && wide[all.indexOf(a)] !== wide[all.indexOf(b)] && [x, y].some((r) => r?.main && (wide[all.indexOf(a)] ? r === x : r === y))) continue;
            const ra = a.rooms.flatMap((r) => (r === x ? (y ? [y] : []) : [r]));
            const rb = y ? b.rooms.map((r) => (r === y ? x : r)) : [...b.rooms, x];
            if (!fits(a, ra) || !fits(b, rb)) continue;
            const n = fault(all.map((p) => (p === a ? { rooms: ra } : p === b ? { rooms: rb } : p)), lens, floorOf, wide, broad);
            if (n < (best?.n ?? now) - 0.001) best = { a, b, ra, rb, n };
          }
      }
    // an empty wing takes a bedroom and a bathroom together: either alone would be far from the other
    if (!best)
      for (const b of all.filter((p) => !p.rooms.length))
        for (const a of all) {
          const bath = a.rooms.find((r) => isBathroom(r.type));
          for (const bed of bath ? a.rooms.filter((r) => isBedroom(r.type)) : []) {
            const ra = a.rooms.filter((r) => r !== bed && r !== bath);
            const rb = [bath!, bed];
            // the floor it leaves keeps rooms, and a bathroom for the bedrooms that stay
            const stay = all.filter((p) => on.get(p) === on.get(a)).flatMap((p) => (p === a ? ra : p.rooms));
            if (!stay.length || (stay.some((r) => isBedroom(r.type)) && !stay.some((r) => isBathroom(r.type))) || !fits(b, rb)) continue;
            const n = fault(all.map((p) => (p === a ? { rooms: ra } : p === b ? { rooms: rb } : p)), lens, floorOf, wide, broad);
            if (n < (best?.n ?? now) - 0.001) best = { a, b, ra, rb, n };
          }
        }
    if (!best) return;
    best.a.rooms = best.ra;
    best.b.rooms = best.rb;
    now = best.n;
  }
}
/** The rooms along a container with those that have water next to each other, from where the first of them is: one wall serves two. */
function wetTogether(rooms: readonly RoomSpec[]): RoomSpec[] {
  const wet = (r: RoomSpec) => isBathroom(r.type) || r.type === 'laundry';
  const n = rooms.findIndex(wet);
  return n < 0 ? [...rooms] : [...rooms.slice(0, n), ...rooms.filter(wet), ...rooms.slice(n).filter((r) => !wet(r))];
}

/** The best layout for every number of containers the rooms can be built with (at most `max` in all). */
export function shapeLayouts(i: ShapeInput, max: number): Map<number, ShapeLayout> {
  const len = clearLength(i.spec);
  const L = CONTAINER_SPECS[i.spec].external.lengthMm * (i.pair ? 2 : 1);
  const parts = i.pair ? [0, 1] : [0];
  const hall = i.pair ? 2 : 1;
  const best = new Map<number, ShapeLayout & { score: number }>();
  const all = variants(i.shape, L);
  all.forEach(({ wings, links }, variant) => {
    // the second stair of the first hall may not stand across the way into a wing on the floor it begins on
    const shut = new Set(
      links.flatMap(([a, w]) => {
        const { cx, rot } = wings[w]!;
        return a === 0 && rot % 180 && Math.max(STAIR_SECOND.minX - (cx - W / 2), cx + W / 2 - STAIR_SECOND.maxX) < WAY_PAST_MM ? [w] : [];
      }),
    );
    const every = wings.map((_, w) => w);
    const units = (w: number) => parts.map((part) => ({ wing: w, part }));
    const size = (f: Floor) => f.halls.length * hall + f.units.length;
    const great = parts.length;
    // the ground floor always has every hall and the great room; room containers are added wing by wing
    const grounds: Floor[] = [{ halls: every, units: [] }];
    for (const u of every.slice(1).flatMap(units)) grounds.push({ halls: every, units: [...grounds.at(-1)!.units, u] });
    const rest = every.slice(2).flatMap((w) => [{ hall: w }, ...units(w)]);
    const first = i.storeys === 3 ? [{ hall: 0 }, { hall: 1 }, ...units(0), ...units(1)] : [{ hall: 0 }, ...units(0), { hall: 1 }, ...units(1)];
    const uppers = i.storeys > 1 ? floorsFrom([...first, ...rest], i.storeys === 3 ? 2 : 1) : [];
    const tops = i.storeys > 2 ? floorsFrom([{ hall: 1 }, ...units(1), { hall: 0 }, ...units(0), ...rest], 1) : [];
    const over = i.storeys > 2 ? floorsFrom([{ hall: 0 }, ...units(0), { hall: 1 }, ...units(1), ...rest], 1) : [];
    const consider = (floors: Floor[], oneStairHall = false) => {
      const containers = floors.reduce((n, f) => n + size(f), great);
      if (containers > max) return;
      // floors as equal as they go, and the shorter version of a shape
      const sizes = floors.map((f, k) => size(f) + (k === 0 ? great : 0));
      // a wing that is only a hall is the worst use of a container
      const score = variant * 100 + 20 * bareHalls(floors) + Math.max(...sizes) - Math.min(...sizes);
      const had = best.get(containers);
      if (had && had.score <= score) return;
      const placed = pack(oneStairHall ? { ...i, oneStairHall } : i, floors, every.map(() => len), wings);
      if (placed) best.set(containers, { variant, containers, floors, placed, score, ...(oneStairHall ? { oneStairHall } : {}) });
    };
    for (const g of grounds) {
      if (i.storeys === 1) consider([g]);
      for (const u of uppers) {
        if (!within(u, g, true)) continue;
        if (i.storeys === 2) consider([g, u]);
        else for (const t of tops) if (within(t, u, false)) consider([g, u, t]);
      }
      if (i.storeys === 3) for (const u of over) if (within(u, g, true) && !u.halls.some((w) => shut.has(w))) for (const t of over) if (within(t, u, false)) consider([g, u, t], true);
    }
  });
  // a wing of 20′ containers where its rooms fit in one: floor nobody has a use for is not built
  if (i.shortWings)
    for (const l of best.values()) {
      const v = all[l.variant]!;
      const input = l.oneStairHall ? { ...i, oneStairHall: true } : i;
      const short: number[] = [];
      for (const w of v.wings.keys()) {
        if (!mayBeShort(input, v, w)) continue;
        const placed = pack(input, l.floors, v.wings.map((_, k) => (k === w || short.includes(k) ? clearLength(shortSpec(i.spec)) : len)), v.wings);
        if (!placed) continue;
        short.push(w);
        l.placed = placed;
      }
      if (short.length) l.short = short;
    }
  return new Map([...best].sort((a, b) => a[0] - b[0]));
}

/** Wings of a floor that are a hall and nothing else: containers people only walk through. */
const bareHalls = (floors: readonly Floor[]) => floors.reduce((n, f, k) => n + f.halls.filter((w) => !(k === 0 && w === 0) && !f.units.some((u) => u.wing === w)).length, 0);

/** a short label for a container of rooms: the plan writes it along the container */
const wingName = (rooms: readonly RoomSpec[]) =>
  !rooms.length ? 'Open area' : rooms.length > 1 && rooms.some((r) => isBedroom(r.type)) ? 'Bedroom wing' : rooms.map(roomName).join(', ');
const openName = (floor: number) => (floor === 0 ? 'Family room' : 'Lounge');

/** The clear stretches of a room container: rooms with the spare length shared out, and an open end. */
function stretches(rooms: readonly RoomSpec[], len: number, full = false): { lengths: number[]; open: number } {
  const lengths = rooms.map(least);
  let spare = len - used(rooms);
  const beds = rooms.flatMap((r, k) => (isBedroom(r.type) ? [k] : []));
  // a large room takes what the bedrooms beside it do not need
  const big = rooms.flatMap((r, k) => (r.type === 'theater' || r.type === 'studio' || r.type === 'familyRoom' || r.type === 'kitchen' ? [k] : []));
  if (!rooms.length) return { lengths, open: len };
  // bedrooms grow by up to 900 mm each; what is still left is open to the hall, unless it is a sliver
  const grow = (ks: readonly number[], cap: number) => {
    if (!ks.length) return;
    const each = Math.floor(Math.min(cap, spare / ks.length));
    for (const k of ks) lengths[k]! += each;
    spare -= each * ks.length;
  };
  // a room across the end of a wing is large already
  if (full) {
    grow(beds, 260); // wall for a window clear of the bed and the closet, in each of them
    grow(rooms.flatMap((r, k) => (r.main && !r.across && isBedroom(r.type) ? [k] : [])), 600); // the main bedroom first
    grow(beds, 900);
  }
  if (full && spare < LOUNGE_MM + WALL_T) {
    // beside a narrow hall a corner left open would only be more hall: the rooms take it
    const all = rooms.flatMap((r, k) => (r.type === 'suite' ? [] : [k]));
    // bedrooms grow to a good size and no further while another room can take the rest: more would be floor nobody has a use for
    const others = all.filter((k) => !beds.includes(k));
    if (others.length) {
      for (const k of beds) grow([k], Math.min(spare / beds.length, Math.max(0, (rooms[k]!.across ? END_BEDROOM_MOST : BEDROOM_MOST) - lengths[k]!)));
      grow(others, Infinity);
    }
    grow(beds, Infinity);
    if (!beds.length) grow(big.length ? big : all, Infinity);
  } else if (big.length) {
    grow(beds, 300); // enough for a window clear of the bed
    grow(big, Infinity);
  } else if (spare < 1500) grow(beds.length ? beds : rooms.map((_, k) => k), Infinity);
  else {
    if (!full) grow(beds, spare - 900 * beds.length < 1500 && beds.length ? Infinity : 900);
    if (spare >= WALL_T + 1000) return { lengths, open: spare - WALL_T };
  }
  lengths[lengths.length - 1]! += spare;
  return { lengths, open: 0 };
}

/** Names of the rooms and open areas, for the plan shown before building. */
export function shapeRooms(l: ShapeLayout, spec: SpecId): string[] {
  const whole = clearLength(spec);
  const rooms: string[] = [];
  const lounges: string[] = [];
  let open = 0;
  const seen = new Set<number>();
  for (const [k, p] of l.placed) {
    const f = Number(k.split(':')[0]);
    rooms.push(...p.rooms.map(roomName));
    const len = l.short?.includes(Number(k.split(':')[1])) ? clearLength(shortSpec(spec)) : whole;
    const o = stretches(p.rooms, len, slimAt({ storeys: l.floors.length, ...(l.oneStairHall ? { oneStairHall: true } : {}) }, k)).open;
    if (o >= LOUNGE_MM && !seen.has(f)) {
      seen.add(f);
      lounges.push(openName(f));
    } else if (o > 0) open++;
  }
  return [...rooms, ...lounges, ...(open ? [open === 1 ? 'an open area' : `${open} open areas`] : []), ...(l.short ? [l.short.length === 1 ? 'one wing of 20′ containers' : `${l.short.length} wings of 20′ containers`] : [])];
}

/** How many of its containers are 20′ ones in a home of longer containers. */
export const shortBoxes = (l: ShapeLayout) => l.floors.reduce((n, f) => n + f.halls.filter((w) => l.short?.includes(w)).length + f.units.filter((u) => l.short?.includes(u.wing)).length, 0);

/** Draw the home's containers, rooms, joins and stairs into the builder. */
export function buildShape(b: SampleBuilder, input: ShapeInput, l: ShapeLayout, risers: number) {
  const i: ShapeInput = l.oneStairHall ? { ...input, oneStairHall: true } : input;
  const s = CONTAINER_SPECS[i.spec].external;
  const L = s.lengthMm * (i.pair ? 2 : 1);
  const v = variants(i.shape, L, { widerMm: i.widerMm ?? 0, storeys: i.storeys, pair: i.pair })[l.variant]!;
  const { links } = v;
  const isShort = (w: number) => !!l.short?.includes(w);
  const specOf = (w: number) => (isShort(w) ? shortSpec(i.spec) : i.spec);
  // a short wing still begins at the first hall
  const wings = v.wings.map((w, k) => (isShort(k) ? { ...w, cy: w.cy - (L - CONTAINER_SPECS[specOf(k)].external.lengthMm) / 2 } : w));
  const parts = i.pair ? [0, 1] : [0];
  const px = (p: number) => (i.pair ? (p === 0 ? -s.lengthMm / 2 : s.lengthMm / 2) : 0);
  const hallId = (f: number, w: number, p: number) => `f${f + 1}-w${w + 1}-hall${i.pair ? (p === 0 ? '-a' : '-b') : ''}`;
  const roomId = (f: number, w: number, p: number) => `f${f + 1}-w${w + 1}-rooms${i.pair ? (p === 0 ? '-a' : '-b') : ''}`;
  const lounge = new Set<number>();
  const isLiving = (w: number) => w === livingWingOf(i, wings) && l.placed.get(key(0, w, 0))?.rooms.every((r) => r.type === 'study' && r.across) === true;
  // the first hall is part of the living room: a table in it, and its west end furnished where no wing comes in
  const stemmed = i.shape === 't' || i.shape === 'h' || i.shape === 'e';
  const table = i.pair || (stemmed && l.floors.length > 1) ? null : stemmed ? 800 : l.floors.length > 1 ? -2950 : -480;
  const stairAbove = l.floors.length > 1;
  // too short for seats and a study: the study is the whole of it
  const isStudy = (w: number) => isLiving(w) && isShort(w) && l.placed.get(key(0, w, 0))!.rooms.length > 0;
  // the living room and the table are in a wing of their own
  const apart = wings.some((_, w) => isLiving(w) && !isStudy(w));
  // a short one has room for the seats; the table stays by the kitchen
  const mealsApart = wings.some((_, w) => isLiving(w) && !isShort(w));
  const westFree = !i.pair && wings[0]!.free.includes('W') && !['u', 'e', 'square', 'pinwheel'].includes(i.shape);
  const corner = !westFree ? null : stemmed ? 'books' : stairAbove ? 'plain' : i.ground.some((r) => r.type === 'kitchen') ? null : 'island';

  /** how far from the middle of the wing the wall of the bedroom across its end stands */
  const endOf = (rooms: readonly RoomSpec[], w: number) => {
    const r = b.room(hallId(0, w, 0));
    const { lengths } = stretches(rooms, r.maxX - r.minX, slim(i, w));
    return r.maxX - lengths[rooms.findIndex((x) => x.across)]! - WALL_T;
  };
  const front = L;
  wings.forEach((wing, w) => {
    const spec = specOf(w);
    const L = isShort(w) ? CONTAINER_SPECS[spec].external.lengthMm : front;
    const before = new Set(Object.keys(b.d.entities));
    l.floors.forEach((floor, f) => {
      if (!floor.halls.includes(w)) return;
      const hallAt = (x: number) => hallId(f, w, i.pair && x >= 0 ? 1 : 0);
      for (const p of parts) b.box(hallId(f, w, p), f, spec, px(p), 0, w === 0 && f === 0 ? 'Entry hall' : 'Hall');
      if (i.pair) b.join(hallId(f, w, 0), hallId(f, w, 1));
      const end = parts.at(-1)!;
      const own = i.pair ? undefined : l.placed.get(key(f, w, 0))?.rooms;
      // the end of the wing where the main suite stands, across both containers
      const suiteAt = own?.some((r) => r.type === 'suite' || r.across) ? suiteEnd(i, wings, w, f, floor.halls.length === 1)! : null;
      const wider = slim(i, w, f) ? hallWall(i.hallMm ?? HALL_CLEAR) + W / 2 : 0;
      if (wing.free.includes('W') && suiteAt !== 'W' && !(w === 0 && f === 0 && corner)) b.opening(hallId(f, w, 0), 'W', wider ? W / 2 - 700 : 0, 'window');
      if (wing.free.includes('E') && suiteAt !== 'E' && !(f === 0 && isLiving(w))) b.opening(hallId(f, w, end), 'E', wider ? W / 2 - 700 : 0, 'window');
      // the inner side: a garden door on the ground floor, a window above
      // beside the stools and the table
      const usual = isShort(w) ? -1300 : wing.doorX ?? (w === 0 && f === 0 && corner === 'island' ? -1600 : w === 0 && f === 0 && corner === 'plain' ? -3900 : GARDEN_DOOR_X);
      // beside the wall of the room at the end of the wing, not in it
      const inner = !suiteAt ? null : own!.some((r) => r.across) ? endOf(own!, w) : L / 2 - BAND;
      const out = suiteAt === 'W' ? -1 : 1;
      const clear = (x: number) => inner === null || x * out + 1000 < inner;
      // the last one is always clear: the room at the end leaves more than a door's width of the wing
      const doorX = [suiteAt === 'W' ? -usual : usual, -usual, ...(isShort(w) ? [] : [-3000 * out])].find(clear) ?? out * Math.max(-L / 2 + 1200, (inner ?? 0) - 1100);
      // what is left of the hall of a short wing can be shorter than the door
      const doorFits = !isShort(w) || (clear(doorX) && doorX * out - 1000 > -L / 2);
      // with stairs in the first hall of a courtyard home the table stands there, and the doors of the other wings lead out
      if (doorFits && !wing.noDoor && !(w === 0 && f === 0 && stairAbove && !westFree)) b.opening(hallAt(doorX), 'S', doorX, f === 0 ? 'slidingDoor' : 'window');

      if (f === 0 && w === 0) {
        // the great room: kitchen and dining west, the front door, living east
        const west = roomId(0, 0, 0);
        const east = roomId(0, 0, end);
        for (const p of parts) {
          b.box(roomId(0, 0, p), 0, spec, px(p), -W, i.pair ? (p === 0 ? 'Kitchen and dining' : 'Living') : 'Great room');
          b.join(roomId(0, 0, p), hallId(0, 0, p));
        }
        if (i.pair) b.join(west, east);
        // a large kitchen has its own container beside a hall: this end is for dining
        if (i.ground.some((r) => r.type === 'kitchen')) {
          b.furn(west, 'bookshelf', 90, 10, 100);
          b.dining(west, 1800, 579);
        } else {
          // the table and an island stand in the hall container, open to the kitchen, where nobody walks through to another wing
          // two short containers end to end have no wall for a counter beside the table
          const run = b.kitchen(west, 10, 'N', ['fridge', ...(mealsApart ? (['counterMedium'] as const) : []), 'stove', ...(i.pair ? [] : (['counterMedium'] as const)), 'sink', 'dishwasher']);
          // room for the bins between the counter and the table (wizard-bins.ts)
          const hall = hallId(0, 0, 0);
          if (corner === 'island') kitchenRow(b, hall);
          if (corner === 'books') pantries(b, hall);
          if (corner === 'plain') kitchenIsland(b, hall, 250);
          // where wings come in at the west: an island with room to walk past it
          if (table !== null && corner !== 'island' && !stairAbove) kitchenIsland(b, hall, 2650);
          if (table !== null && !mealsApart) b.dining(hall, table - b.room(hall).minX, 579);
          else if (!mealsApart) b.dining(west, run + 150 + BINS_MM, 579);
        }
        if (apart) readingEnd(b, east);
        else b.livingEnd(east, 'E');
        b.opening(east, 'N', FRONT_DOOR_X, 'door');
        b.opening(west, 'N', -L / 2 + 3100, 'window');
        // above the chairs of the reading corner, not down behind them
        b.opening(east, 'N', b.room(east).maxX - 1670, apart ? 'window' : 'largeWindow');
        return;
      }
      const units = floor.units.filter((u) => u.wing === w);
      for (const p of parts) {
        if (!units.some((u) => u.part === p)) {
          // no container alongside: windows on the outer side too
          b.opening(hallId(f, w, p), 'N', px(p) + (i.pair ? 0 : isShort(w) ? -1400 : -3000), 'window');
          if (!i.pair) b.opening(hallId(f, w, p), 'N', isShort(w) ? 1400 : 3000, 'window');
          continue;
        }
        const box = roomId(f, w, p);
        const { rooms } = l.placed.get(key(f, w, p))!;
        const living = f === 0 && isLiving(w);
        b.box(box, f, spec, px(p), -W, living && !isStudy(w) ? 'Living room' : wingName(rooms));
        b.join(box, hallId(f, w, p));
        if (living && isStudy(w)) {
          studyWing(new Band({ b, box: (_: number, row: number) => (row < 0 ? box : hallId(f, w, 0)), outside: () => true, closed: [] }, f, 'E', -1, 2, true, L / 2), L);
          continue;
        }
        if (living) {
          livingWing(new Band({ b, box: (_: number, row: number) => (row < 0 ? box : hallId(f, w, 0)), outside: () => true, closed: [] }, f, 'E', -1, 2, true, L / 2), rooms.length > 0, !isShort(w));
          continue;
        }
        const r = b.room(box);
        const e = b.ext(box);
        const { lengths, open } = stretches(rooms, r.maxX - r.minX, wider > 0);
        const wallY = e.maxY + wider;
        // a hall that ends in another one: the rooms are closed off from it
        if (wider)
          for (const [free, x, part] of [['W', e.minX, 0], ['E', e.maxX, end]] as const) if (!wing.free.includes(free) && p === part && rooms.length) b.wall(b.levelOf(box), x, e.maxY, x, wallY);
        // two containers end to end: where they meet, the part of a room that reaches into the hall is closed off as well
        if (wider && i.pair) {
          const other = l.placed.get(key(f, w, 1 - p));
          const seam = p === 0 ? e.maxX : e.minX;
          if (p === 0 ? rooms.length || other?.rooms.length : rooms.length && !other) b.wall(b.levelOf(box), seam, e.maxY, seam, wallY);
        }
        // with the suite at the east end, what stays open is at the other
        const before = open && suiteAt === 'E' ? open + WALL_T : 0;
        let a = r.minX + before;
        let x1 = before ? a - WALL_T / 2 : e.minX;
        if (before && rooms.length > 1) b.wall(b.levelOf(box), x1, e.minY, x1, wallY);
        rooms.forEach((room, k) => {
          if (room.type === 'suite') {
            const host = { b, box: (_: number, row: number) => (row < 0 ? box : hallId(f, w, 0)), outside: (_f: number, _r: number, side: 'N' | 'S') => side === 'N', closed: [] };
            mainSuite(new Band(host, f, suiteAt!, -1, 2, true, L / 2), BAND, false, wider ? SUITE_DOOR : LANDING_DOOR);
            if (suiteAt === 'W') {
              x1 = -L / 2 + BAND;
              a = x1 + WALL_T / 2;
            }
            return;
          }
          if (room.across) {
            const host = { b, box: (_: number, row: number) => (row < 0 ? box : hallId(f, w, 0)), outside: (_f: number, _r: number, side: 'N' | 'S') => side === 'N', closed: [] };
            const inner = suiteAt === 'W' ? a + lengths[k]! + WALL_T / 2 : x1;
            endBedroom(new Band(host, f, suiteAt!, -1, 2, true, L / 2), suiteAt === 'W' ? inner + L / 2 : L / 2 - inner, END_BEDS[room.type]!, wider ? SUITE_DOOR : LANDING_DOOR, room.type === 'queenDesk');
            if (suiteAt === 'W') {
              x1 = inner;
              a = inner + WALL_T / 2;
            }
            return;
          }
          const last = k === rooms.length - 1 && !(open && !before);
          const nextSuite = rooms[k + 1]?.type === 'suite';
          const nextAcross = !!rooms[k + 1]?.across;
          const z = last ? r.maxX : a + lengths[k]!;
          const x2 = last ? e.maxX : nextSuite ? L / 2 - BAND : z + WALL_T / 2;
          hallRoom(b, box, a, nextSuite ? x2 - WALL_T / 2 : z, x1, x2, room, wider);
          if (!last && !nextSuite && !nextAcross) b.wall(b.levelOf(box), x2, e.minY, x2, wallY);
          a = z + WALL_T;
          x1 = x2;
        });
        if (open) {
          const at = before ? 0 : a - r.minX;
          if (open >= LOUNGE_MM && !lounge.has(f)) {
            lounge.add(f);
            if (wider && !i.pair && !before && wing.free.includes('E')) sittingGroup(new Band({ b, box: () => box, outside: () => true, closed: [] }, f, 'E', -1, 2, true, L / 2), 160);
            else b.living(box, at + 10, 'N', false);
          }
          b.opening(box, 'N', r.minX + at + open / 2, 'window');
        }
      }
    });
    // stairs on the inner side of the first and second halls
    if (l.oneStairHall ? w === 0 : w < l.floors.length - 1) {
      const h = b.room(hallId(w, w, 0));
      if (l.oneStairHall) b.stair(b.lvl(1), true, { ...STAIR_SECOND, minY: h.maxY - 910, maxY: h.maxY - 10 }, 'E', risers);
      b.stair(b.lvl(w), true, { ...stairOf(i), minY: h.maxY - 910, maxY: h.maxY - 10 }, 'E', risers);
    }
    turn(b, before, wing);
  });

  // halls that meet: joined where a container of one touches a container of the other
  l.floors.forEach((floor, f) => {
    for (const [v, w] of links) {
      if (!floor.halls.includes(v) || !floor.halls.includes(w)) continue;
      for (const p of parts) for (const q of parts) if (touching(b, hallId(f, v, p), hallId(f, w, q))) b.join(hallId(f, v, p), hallId(f, w, q));
      // the living room is open over its whole width
      if (f === 0 && isLiving(w) && !isStudy(w) && touching(b, hallId(f, v, 0), roomId(f, w, 0))) b.join(hallId(f, v, 0), roomId(f, w, 0));
    }
  });
}

/**
 * A living room as wide as two containers: seats round a television, the table for meals where it opens to the kitchen,
 * glass on both sides; with `study`, a room to work in across its quiet end.
 */
function livingWing(a: Band, study: boolean, meals: boolean) {
  const mid = W;
  let end = 160;
  if (study) {
    const wall = STUDY_ACROSS;
    a.door(a.wall(wall, 0, wall, 2 * W), 700);
    a.put('desk', 'in', 1500, 2 * W - 125 - Math.max(FURNITURE_DEFS.desk.widthMm, FURNITURE_DEFS.desk.depthMm));
    a.put('officeChair', 'out', 2300, 2 * W - 125 - 900);
    for (const v of [mid - 300, mid - 1250]) a.put('bookshelf', 'out', wall - 61 - 305, v);
    a.put('filingCab', 'down', 700, 125);
    a.endWindow(mid * 1.5);
    end = wall + 61;
  } else a.endWindow(mid * 1.5);
  sittingGroup(a, end);
  if (!meals) return a.sideWindow(true, 4600, 'slidingDoor');
  // meals beside the kitchen
  const t = end + 5000;
  a.put('diningTable6', 'up', t, mid - 533);
  for (const u of [150, 800, 1450]) {
    a.put('diningChair', 'down', t + u, mid - 533 - 467);
    a.put('diningChair', 'up', t + u, mid + 533 + 10);
  }
  a.sideWindow(true, t - 200, 'slidingDoor');
}
/** A study two containers wide with gardens on both sides, `long` from the end wall to its door in the first hall. */
function studyWing(a: Band, long: number) {
  a.door(a.wall(long, 0, long, W), W / 2);
  const desk = across('desk');
  a.put('desk', 'in', 1500, W - desk / 2);
  a.put('officeChair', 'out', 2300, W - 305);
  for (const u of [700, 1640]) a.put('bookshelf', 'up', u, 2 * W - 125 - 305);
  a.put('filingCab', 'up', 180, 2 * W - 125 - across('filingCab'));
  a.put('loveseat', 'up', 3500, 2 * W - 125 - 914);
  a.endWindow(W * 1.5, 'largeWindow');
  a.sideWindow(false, 3400, 'slidingDoor');
}
const across = (t: FurnitureType) => Math.max(FURNITURE_DEFS[t].widthMm, FURNITURE_DEFS[t].depthMm);
const STUDY_ACROSS = 3300;
/** the seats and the way to them */
const SEATS_MM = 4800;
/** Seats round a television at the end of two containers, for as many as a home has people; 3.8 m deep. */
function sittingGroup(a: Band, end: number) {
  a.put('tvStand', 'in', end, W - 762);
  a.put('coffeeTable', 'in', end + 1500, W - 610);
  a.put('sofa', 'out', end + 2600, W - 1067);
  a.put('loveseat', 'up', end + 1000, 2 * W - 125 - 914);
  // on the side of the loveseat: the other one is the way past
  a.put('armchair', 'up', end + 30, 2 * W - 125 - 914);
}

/** Turn and move everything drawn since `before` from the wing's frame into place. */
function turn(b: SampleBuilder, before: ReadonlySet<string>, w: Wing) {
  const at = (x: number, y: number): [number, number] =>
    w.rot === 0 ? [x + w.cx, y + w.cy] : w.rot === 90 ? [-y + w.cx, x + w.cy] : w.rot === 180 ? [-x + w.cx, -y + w.cy] : [y + w.cx, -x + w.cy];
  for (const [id, e] of Object.entries(b.d.entities)) {
    if (before.has(id)) continue;
    if (e.kind === 'wall') {
      [e.x1, e.y1] = at(e.x1, e.y1);
      [e.x2, e.y2] = at(e.x2, e.y2);
    } else if (e.kind === 'container' || e.kind === 'furniture' || e.kind === 'outdoor') {
      [e.cx, e.cy] = at(e.cx, e.cy);
      e.rot = ((e.rot + w.rot) % 360) as Rotation;
    }
  }
}

export function rectOf(b: SampleBuilder, id: string) {
  const e = b.d.entities[id]!;
  if (e.kind !== 'container') throw new Error(`${id} is not a container`);
  const s = CONTAINER_SPECS[e.spec as SpecId].external;
  const q = e.rot === 90 || e.rot === 270;
  const hx = (q ? s.widthMm : s.lengthMm) / 2;
  const hy = (q ? s.lengthMm : s.widthMm) / 2;
  return { minX: e.cx - hx, maxX: e.cx + hx, minY: e.cy - hy, maxY: e.cy + hy };
}
/** the two share a stretch of wall (not just a corner) */
function touching(b: SampleBuilder, p: string, q: string): boolean {
  const a = rectOf(b, p);
  const c = rectOf(b, q);
  const x = Math.min(a.maxX, c.maxX) - Math.max(a.minX, c.minX);
  const y = Math.min(a.maxY, c.maxY) - Math.max(a.minY, c.minY);
  return (Math.abs(x) < 1 && y > 1000) || (Math.abs(y) < 1 && x > 1000);
}

/** Outside edges of all the containers. */
export function shapeBounds(b: SampleBuilder) {
  const rs = Object.values(b.d.entities).flatMap((e) => (e.kind === 'container' ? [rectOf(b, e.id)] : []));
  return {
    minX: Math.min(...rs.map((r) => r.minX)),
    maxX: Math.max(...rs.map((r) => r.maxX)),
    minY: Math.min(...rs.map((r) => r.minY)),
    maxY: Math.max(...rs.map((r) => r.maxY)),
  };
}
