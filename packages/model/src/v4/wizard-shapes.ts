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
import { BAND, Band, mainSuite } from './row-homes.js';
import type { Rotation } from './types.js';
import { cellMin, hallRoom, kitchenIsland, kitchenRow, readingCorner, isBathroom, isBedroom, roomName, type RoomSpec } from './wizard-rooms.js';

export type ShapeId = 'line' | 'l' | 't' | 'z' | 'u' | 'h' | 'e' | 'square' | 'pinwheel';

/** the bins at the end of a kitchen counter, with a little to spare */
const BINS_MM = 630;
const W = 2438;
const WALL_T = 102;
/** the stair and the garden door on the inner side of a hall (x in the wing's frame); the stair stays in one of two 20′ containers */
const STAIR = { minX: 600, maxX: 4600 };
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
const hallWall = (clear: number) => W / 2 - 115 - clear - WALL_T / 2;
/** an open stretch this long becomes a sitting room */
const LOUNGE_MM = 3700;

interface Wing {
  cx: number;
  cy: number;
  rot: Rotation;
  /** ends of the hall that are outside walls */
  free: ('W' | 'E')[];
  /** another hall meets the inner side where the garden door, or the seat, would be */
  noDoor?: true;
  noSeat?: true;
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
  const [from, to] = [west + W / 2, Math.min(east - W / 2, c.storeys > 1 ? STAIR.minX : Infinity)];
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
  const right: Wing = { cx: side, cy: down, rot: 90, free: ['E'] };
  const left: Wing = { cx: -side, cy: down, rot: 270, free: ['W'] };
  if (shape === 't') return [{ wings: [front, { ...stem, free: ['E'] }], links: [[0, 1]] }];
  if (shape === 'h') return [{ wings: [front, stem, { cx: 0, cy: L + W, rot: 180, free: ['W', 'E'], noSeat: true, doorX: -4600, suite: 'W' }], links: [[0, 1], [1, 2]] }];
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
  /** clear width of the halls along rooms, where more than usual is asked for */
  hallMm?: number;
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
const used = (rooms: readonly RoomSpec[]) => rooms.reduce((n, r) => n + cellMin(r), 0) + WALL_T * Math.max(0, rooms.length - 1);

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

/** No stair stands in the hall of this wing: its rooms can reach into it. */
const slim = (i: Pick<ShapeInput, 'storeys'>, wing: number) => wing > 0 && wing >= i.storeys - 1;
/** Where the main suite can stand: the outside end of a wing, of one container and without a stair. */
const suiteEnd = (i: ShapeInput, wings: readonly Wing[], wing: number) => (i.pair || !slim(i, wing) ? undefined : (wings[wing]!.suite ?? wings[wing]!.free.at(-1)));

/** Put the rooms in the room containers; null when they do not fit. */
function pack(i: ShapeInput, floors: readonly Floor[], len: number, wings: readonly Wing[]): Map<string, Placed> | null {
  const placed = new Map<string, Placed>();
  const ends = new Map<Placed, 'W' | 'E' | undefined>();
  const slot = (f: number) =>
    floors[f]!.units.map((u) => {
      const p: Placed = { rooms: [] };
      placed.set(key(f, u.wing, u.part), p);
      ends.set(p, suiteEnd(i, wings, u.wing));
      return p;
    });
  const down = slot(0);
  const up = floors.slice(1).flatMap((_, k) => slot(k + 1));
  const put = (r: RoomSpec, into: readonly Placed[]) => {
    const s = into.find((p) => used([...p.rooms, r]) <= len && (r.type !== 'suite' || ends.get(p) !== undefined));
    s?.rooms.push(r);
    return !!s;
  };
  for (const r of i.ground) if (!put(r, down)) return null;
  for (const r of i.upper) if (!put(r, up) && !put(r, down)) return null;
  for (const p of placed.values()) {
    const own = p.rooms.filter((r) => r.type === 'suite');
    const rest = wetTogether(p.rooms.filter((r) => r.type !== 'suite'));
    p.rooms = ends.get(p) === 'W' ? [...own, ...rest] : [...rest, ...own];
  }
  return placed;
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
  variants(i.shape, L).forEach(({ wings }, variant) => {
    const all = wings.map((_, w) => w);
    const units = (w: number) => parts.map((part) => ({ wing: w, part }));
    const size = (f: Floor) => f.halls.length * hall + f.units.length;
    const great = parts.length;
    // the ground floor always has every hall and the great room; room containers are added wing by wing
    const grounds: Floor[] = [{ halls: all, units: [] }];
    for (const u of all.slice(1).flatMap(units)) grounds.push({ halls: all, units: [...grounds.at(-1)!.units, u] });
    const rest = all.slice(2).flatMap((w) => [{ hall: w }, ...units(w)]);
    const first = i.storeys === 3 ? [{ hall: 0 }, { hall: 1 }, ...units(0), ...units(1)] : [{ hall: 0 }, ...units(0), { hall: 1 }, ...units(1)];
    const uppers = i.storeys > 1 ? floorsFrom([...first, ...rest], i.storeys === 3 ? 2 : 1) : [];
    const tops = i.storeys > 2 ? floorsFrom([{ hall: 1 }, ...units(1), { hall: 0 }, ...units(0), ...rest], 1) : [];
    const consider = (floors: Floor[]) => {
      const containers = floors.reduce((n, f) => n + size(f), great);
      if (containers > max) return;
      // floors as equal as they go, and the shorter version of a shape
      const sizes = floors.map((f, k) => size(f) + (k === 0 ? great : 0));
      const score = variant * 100 + Math.max(...sizes) - Math.min(...sizes);
      const had = best.get(containers);
      if (had && had.score <= score) return;
      const placed = pack(i, floors, len, wings);
      if (placed) best.set(containers, { variant, containers, floors, placed, score });
    };
    for (const g of grounds) {
      if (i.storeys === 1) consider([g]);
      for (const u of uppers) {
        if (!within(u, g, true)) continue;
        if (i.storeys === 2) consider([g, u]);
        else for (const t of tops) if (within(t, u, false)) consider([g, u, t]);
      }
    }
  });
  return new Map([...best].sort((a, b) => a[0] - b[0]));
}

/** a short label for a container of rooms: the plan writes it along the container */
const wingName = (rooms: readonly RoomSpec[]) =>
  !rooms.length ? 'Open area' : rooms.length > 1 && rooms.some((r) => isBedroom(r.type)) ? 'Bedroom wing' : rooms.map(roomName).join(', ');
const openName = (floor: number) => (floor === 0 ? 'Family room' : 'Lounge');

/** The clear stretches of a room container: rooms with the spare length shared out, and an open end. */
function stretches(rooms: readonly RoomSpec[], len: number, full = false): { lengths: number[]; open: number } {
  const lengths = rooms.map(cellMin);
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
  if (full && spare < LOUNGE_MM + WALL_T) {
    // beside a narrow hall a corner left open would only be more hall: the rooms take it
    const all = rooms.flatMap((r, k) => (r.type === 'suite' ? [] : [k]));
    grow(beds, Infinity);
    if (!beds.length) grow(big.length ? big : all, Infinity);
  } else if (big.length) {
    grow(beds, 300); // enough for a window clear of the bed
    grow(big, Infinity);
  } else if (spare < 1500) grow(beds.length ? beds : rooms.map((_, k) => k), Infinity);
  else {
    grow(beds, spare - 900 * beds.length < 1500 && beds.length ? Infinity : 900);
    // beside a narrow hall only what makes a sitting room stays open
    if (full && spare < LOUNGE_MM + WALL_T) grow(beds, Infinity);
    if (spare >= WALL_T + 1000) return { lengths, open: spare - WALL_T };
  }
  lengths[lengths.length - 1]! += spare;
  return { lengths, open: 0 };
}

/** Names of the rooms and open areas, for the plan shown before building. */
export function shapeRooms(l: ShapeLayout, spec: SpecId): string[] {
  const len = clearLength(spec);
  const rooms: string[] = [];
  const lounges: string[] = [];
  let open = 0;
  const seen = new Set<number>();
  for (const [k, p] of l.placed) {
    const f = Number(k.split(':')[0]);
    rooms.push(...p.rooms.map(roomName));
    const o = stretches(p.rooms, len, slim({ storeys: l.floors.length }, Number(k.split(':')[1]))).open;
    if (o >= LOUNGE_MM && !seen.has(f)) {
      seen.add(f);
      lounges.push(openName(f));
    } else if (o > 0) open++;
  }
  return [...rooms, ...lounges, ...(open ? [open === 1 ? 'an open area' : `${open} open areas`] : [])];
}

/** Draw the home's containers, rooms, joins and stairs into the builder. */
export function buildShape(b: SampleBuilder, i: ShapeInput, l: ShapeLayout, risers: number) {
  const s = CONTAINER_SPECS[i.spec].external;
  const L = s.lengthMm * (i.pair ? 2 : 1);
  const { wings, links } = variants(i.shape, L, { widerMm: i.widerMm ?? 0, storeys: i.storeys, pair: i.pair })[l.variant]!;
  const parts = i.pair ? [0, 1] : [0];
  const px = (p: number) => (i.pair ? (p === 0 ? -s.lengthMm / 2 : s.lengthMm / 2) : 0);
  const hallId = (f: number, w: number, p: number) => `f${f + 1}-w${w + 1}-hall${i.pair ? (p === 0 ? '-a' : '-b') : ''}`;
  const roomId = (f: number, w: number, p: number) => `f${f + 1}-w${w + 1}-rooms${i.pair ? (p === 0 ? '-a' : '-b') : ''}`;
  const lounge = new Set<number>();
  // the first hall is part of the living room: a table in it, and its west end furnished where no wing comes in
  const stemmed = i.shape === 't' || i.shape === 'h' || i.shape === 'e';
  const table = i.pair || (stemmed && l.floors.length > 1) ? null : stemmed ? 800 : -480;
  const stairAbove = l.floors.length > 1;
  const westFree = !i.pair && wings[0]!.free.includes('W') && !['u', 'e', 'square', 'pinwheel'].includes(i.shape);
  const corner = !westFree ? null : stemmed ? 'books' : i.ground.some((r) => r.type === 'kitchen') ? null : 'island';

  wings.forEach((wing, w) => {
    const before = new Set(Object.keys(b.d.entities));
    l.floors.forEach((floor, f) => {
      if (!floor.halls.includes(w)) return;
      const hallAt = (x: number) => hallId(f, w, i.pair && x >= 0 ? 1 : 0);
      for (const p of parts) b.box(hallId(f, w, p), f, i.spec, px(p), 0, w === 0 && f === 0 ? 'Entry hall' : 'Hall');
      if (i.pair) b.join(hallId(f, w, 0), hallId(f, w, 1));
      const end = parts.at(-1)!;
      const own = i.pair ? undefined : l.placed.get(key(f, w, 0))?.rooms;
      // the end of the wing where the main suite stands, across both containers
      const suiteAt = own?.some((r) => r.type === 'suite') ? suiteEnd(i, wings, w)! : null;
      const wider = slim(i, w) ? hallWall(i.hallMm ?? HALL_CLEAR) + W / 2 : 0;
      if (wing.free.includes('W') && suiteAt !== 'W' && !(w === 0 && f === 0 && corner)) b.opening(hallId(f, w, 0), 'W', wider ? W / 2 - 700 : 0, 'window');
      if (wing.free.includes('E') && suiteAt !== 'E') b.opening(hallId(f, w, end), 'E', wider ? W / 2 - 700 : 0, 'window');
      // the inner side: a garden door on the ground floor, a window above
      // beside the stools and the table
      const usual = wing.doorX ?? (w === 0 && f === 0 && corner === 'island' ? -1600 : GARDEN_DOOR_X);
      const doorX = suiteAt === 'W' ? -usual : usual;
      if (!wing.noDoor) b.opening(hallAt(doorX), 'S', doorX, f === 0 ? 'slidingDoor' : 'window');
      if (f === 0 && w > 0 && !wing.noSeat && !(wider && floor.units.some((u) => u.wing === w))) b.furn(hallAt(1), 'loveseat', 0, 900 - b.room(hallAt(1)).minX, [10]);

      if (f === 0 && w === 0) {
        // the great room: kitchen and dining west, the front door, living east
        const west = roomId(0, 0, 0);
        const east = roomId(0, 0, end);
        for (const p of parts) {
          b.box(roomId(0, 0, p), 0, i.spec, px(p), -W, i.pair ? (p === 0 ? 'Kitchen and dining' : 'Living') : 'Great room');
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
          const run = b.kitchen(west, 10, 'N', ['fridge', 'stove', ...(i.pair ? [] : (['counterMedium'] as const)), 'sink', 'dishwasher']);
          // room for the bins between the counter and the table (wizard-bins.ts)
          const hall = hallId(0, 0, 0);
          if (corner === 'island') kitchenRow(b, hall);
          if (corner === 'books') readingCorner(b, hall);
          // where wings come in at the west: an island with room to walk past it
          if (table !== null && corner !== 'island' && !stairAbove) kitchenIsland(b, hall, 2650);
          if (table !== null) b.dining(hall, table - b.room(hall).minX, 579);
          else b.dining(west, run + 150 + BINS_MM, 579);
        }
        b.livingEnd(east, 'E');
        b.opening(east, 'N', FRONT_DOOR_X, 'door');
        b.opening(west, 'N', -L / 2 + 3100, 'window');
        b.opening(east, 'N', b.room(east).maxX - 1670, 'largeWindow');
        return;
      }
      const units = floor.units.filter((u) => u.wing === w);
      for (const p of parts) {
        if (!units.some((u) => u.part === p)) {
          // no container alongside: windows on the outer side too
          b.opening(hallId(f, w, p), 'N', px(p) + (i.pair ? 0 : -3000), 'window');
          if (!i.pair) b.opening(hallId(f, w, p), 'N', 3000, 'window');
          continue;
        }
        const box = roomId(f, w, p);
        const { rooms } = l.placed.get(key(f, w, p))!;
        b.box(box, f, i.spec, px(p), -W, wingName(rooms));
        b.join(box, hallId(f, w, p));
        const r = b.room(box);
        const e = b.ext(box);
        const { lengths, open } = stretches(rooms, r.maxX - r.minX, wider > 0);
        const wallY = e.maxY + wider;
        // a hall that ends in another one: the rooms are closed off from it
        if (wider)
          for (const [free, x, part] of [['W', e.minX, 0], ['E', e.maxX, end]] as const) if (!wing.free.includes(free) && p === part && rooms.length) b.wall(b.levelOf(box), x, e.maxY, x, wallY);
        // with the suite at the east end, what stays open is at the other
        const before = open && suiteAt === 'E' ? open + WALL_T : 0;
        let a = r.minX + before;
        let x1 = before ? a - WALL_T / 2 : e.minX;
        if (before && rooms.length > 1) b.wall(b.levelOf(box), x1, e.minY, x1, wallY);
        rooms.forEach((room, k) => {
          if (room.type === 'suite') {
            const host = { b, box: (_: number, row: number) => (row < 0 ? box : hallId(f, w, 0)), outside: (_f: number, _r: number, side: 'N' | 'S') => side === 'N', closed: [] };
            mainSuite(new Band(host, f, suiteAt!, -1, 2, true, L / 2), BAND, false, SUITE_DOOR);
            if (suiteAt === 'W') {
              x1 = -L / 2 + BAND;
              a = x1 + WALL_T / 2;
            }
            return;
          }
          const last = k === rooms.length - 1 && !(open && !before);
          const nextSuite = rooms[k + 1]?.type === 'suite';
          const z = last ? r.maxX : a + lengths[k]!;
          const x2 = last ? e.maxX : nextSuite ? L / 2 - BAND : z + WALL_T / 2;
          hallRoom(b, box, a, nextSuite ? x2 - WALL_T / 2 : z, x1, x2, room, wider);
          if (!last && !nextSuite) b.wall(b.levelOf(box), x2, e.minY, x2, wallY);
          a = z + WALL_T;
          x1 = x2;
        });
        if (open) {
          const at = before ? 0 : a - r.minX;
          if (open >= LOUNGE_MM && !lounge.has(f)) {
            lounge.add(f);
            b.living(box, at + 10, 'N', false);
          }
          b.opening(box, 'N', r.minX + at + open / 2, 'window');
        }
      }
    });
    // stairs on the inner side of the first and second halls
    if (w < l.floors.length - 1) {
      const h = b.room(hallId(w, w, 0));
      b.stair(b.lvl(w), true, { ...STAIR, minY: h.maxY - 910, maxY: h.maxY - 10 }, 'E', risers);
    }
    turn(b, before, wing);
  });

  // halls that meet: joined where a container of one touches a container of the other
  l.floors.forEach((floor, f) => {
    for (const [v, w] of links) {
      if (!floor.halls.includes(v) || !floor.halls.includes(w)) continue;
      for (const p of parts) for (const q of parts) if (touching(b, hallId(f, v, p), hallId(f, w, q))) b.join(hallId(f, v, p), hallId(f, w, q));
    }
  });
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
