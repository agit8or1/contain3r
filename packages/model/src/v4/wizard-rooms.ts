/**
 * Rooms of the design wizard (owner request 2026-12-22: "type of bedroom, type of bathroom"): the
 * kinds of room, their names, and how each is furnished in the two places the wizard puts rooms:
 * the end of a container behind a cross wall (side-by-side homes, wizard.ts) and a stretch of a
 * container beside a hall (shaped homes, wizard-shapes.ts).
 */
import { WINDOW_CLEAR_MM } from './clearances.js';
import { FURNITURE_DEFS, type FurnitureType } from './catalog.js';
import { furnitureFront, type At, type SampleBuilder } from './samples.js';
import type { Rotation } from './types.js';

export const BEDROOM_TYPES = {
  king: { label: 'King bed', name: 'king' },
  queen: { label: 'Queen bed', name: 'queen' },
  twin: { label: 'Twin bed', name: 'twin' },
  twoTwins: { label: 'Two twin beds', name: 'two twins' },
  queenDesk: { label: 'Queen bed and desk', name: 'queen and desk' },
} as const;
export type BedroomType = keyof typeof BEDROOM_TYPES;

export const BATHROOM_TYPES = {
  full: { label: 'Full: bathtub', name: 'Bathroom' },
  shower: { label: 'Shower room', name: 'Shower room' },
  spa: { label: 'Spa: bathtub and shower', name: 'Spa bathroom' },
  half: { label: 'Half bath: toilet and sink', name: 'Half bath' },
} as const;
export type BathroomType = keyof typeof BATHROOM_TYPES;

/** Large open rooms (owner request 2026-12-22: "large open area spaces … large living room/home theater room"). */
export const BIG_ROOMS = {
  theater: { label: 'Home theater', about: 'a screen, seats facing it and no windows' },
  studio: { label: 'Open room, left empty', about: 'for a gym, games, music or a workshop' },
} as const;
export type BigRoom = keyof typeof BIG_ROOMS;

/** 'family': an open sitting room beside a hall, without a wall towards it */
export type RoomType = BedroomType | BathroomType | BigRoom | 'family' | 'study' | 'laundry';
export interface RoomSpec {
  type: RoomType;
  /** the first bedroom */
  main?: boolean;
}

export const isBedroom = (t: RoomType): t is BedroomType => Object.hasOwn(BEDROOM_TYPES, t);
export const isBathroom = (t: RoomType): t is BathroomType => Object.hasOwn(BATHROOM_TYPES, t);

export function roomName(r: RoomSpec): string {
  if (isBedroom(r.type)) return `${r.main ? 'Main bedroom' : 'Bedroom'} (${BEDROOM_TYPES[r.type].name})`;
  if (isBathroom(r.type)) return BATHROOM_TYPES[r.type].name;
  if (r.type === 'theater') return 'Home theater';
  if (r.type === 'studio') return 'Open room';
  if (r.type === 'family') return 'Large family room';
  return r.type === 'study' ? 'Study' : 'Laundry';
}

/** Gap kept between furniture and walls or other furniture (samples.ts). */
const GAP = 10;

/** the rotation that turns an item's front to a side of the plan */
export function facing(type: FurnitureType, side: 'N' | 'E' | 'S' | 'W'): Rotation {
  const want = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[side];
  return ([0, 90, 180, 270] as const).find((r) => {
    const f = furnitureFront(type, r);
    return f.x === want[0] && f.y === want[1];
  })!;
}

/** Furnish the screen row of a theater, or one of its rows of seats, at the `end` of a container. */
export function theaterRow(b: SampleBuilder, box: string, end: 'W' | 'E', row: number, rows: number) {
  // against the outside wall; the way past the seats is along the cross wall with the door
  const far = (n: number): At => (end === 'E' ? [n] : n);
  if (row === 0) {
    b.furn(box, 'tvStand', facing('tvStand', 'S'), far(GAP + 305), GAP, true);
    return;
  }
  // one row of seats in each container, clear of the frame between them; the last row needs no way past it
  b.furn(box, 'sofa', facing('sofa', 'N'), far(GAP), [GAP], true);
  if (row === rows - 1) b.furn(box, 'armchair', facing('armchair', 'N'), far(2 * GAP + FURNITURE_DEFS.sofa.widthMm), [GAP], true);
}

/** The second container of a large living room: a sofa and a television across from it, chairs beside; books and a seat at the other end. */
export function livingRow(b: SampleBuilder, east: string, west: string, row: number) {
  if (row === 1) {
    b.furn(east, 'tvStand', 90, [GAP], 350);
    b.furn(east, 'coffeeTable', 90, [1350], 500);
    b.furn(east, 'sofa', facing('sofa', 'E'), [2450], GAP, true);
    b.furn(west, 'bookshelf', 90, GAP, 100);
    b.furn(west, 'bookshelf', 90, GAP, 1050);
    b.furn(west, 'armchair', facing('armchair', 'W'), 1500, 500, true);
    return;
  }
  // further rows: a second sitting group, then a long table; the rest stays open floor
  if (row === 2) {
    b.furn(east, 'loveseat', facing('loveseat', 'W'), [GAP], 350, true);
    b.furn(east, 'coffeeTable', 90, [1350], 500);
    b.furn(east, 'loveseat', facing('loveseat', 'E'), [2450], 350, true);
    return;
  }
  b.furn(west, 'diningTable6', 90, 700, 579);
  for (const x of [850, 1500, 2150]) for (const y of [579 - 457 - GAP, 579 + 1067 + GAP]) b.furn(west, 'diningChair', 0, x, y);
}

/* ------------------------------------------------------------------ at the end of a container */

/**
 * Furnish the end of a container behind a cross wall at `x` with a door onto the hall. With
 * `endWindowOnly` (neighbours on both long sides) beds that fill the end wall stand clear of its window.
 */
export function endRoom(b: SampleBuilder, box: string, x: number, end: 'W' | 'E', r: RoomSpec, endWindowOnly = false) {
  const far = (n: number): At => (end === 'E' ? [n] : n);
  if (endWindowOnly && (r.type === 'king' || r.type === 'twoTwins')) {
    b.partition(box, x, end, undefined, 0.5, 'pocketDoor');
    b.furn(box, r.type === 'king' ? 'bedKing' : 'bedTwin', 90, far(WINDOW_CLEAR_MM + GAP), GAP);
    if (r.type === 'twoTwins') b.furn(box, 'bedTwin', 90, far(WINDOW_CLEAR_MM + GAP), [GAP]);
    return;
  }
  switch (r.type) {
    case 'king':
      return b.bedroom(box, x, end, 'bedKing');
    case 'queen':
      return b.bedroom(box, x, end, 'bedQueen');
    case 'twin':
      return b.bedroom(box, x, end, 'bedTwin');
    case 'twoTwins':
      b.partition(box, x, end);
      b.furn(box, 'bedTwin', 90, far(GAP), GAP);
      b.furn(box, 'bedTwin', 90, far(GAP), [GAP]);
      return;
    case 'queenDesk':
      // a pocket door: the desk stands where a leaf would swing
      b.partition(box, x, end, undefined, 0.5, 'pocketDoor');
      b.furn(box, 'bedQueen', 90, far(GAP), GAP);
      b.furn(box, 'nightstand', 0, far(GAP), [GAP]);
      b.furn(box, 'desk', 0, far(2 * GAP + 2043), GAP);
      return;
    case 'full':
      return b.fullBath(box, x, end);
    case 'shower':
      return b.bathroom(box, x, end, undefined, 'pocketDoor');
    case 'spa':
      b.partition(box, x, end, undefined, 0.5, 'pocketDoor');
      b.furn(box, 'bathtub', 90, far(GAP), GAP);
      b.furn(box, 'shower', 0, far(GAP), [GAP]);
      b.furn(box, 'vanity', 90, far(2 * GAP + 1524), GAP);
      b.furn(box, 'toilet', 0, far(GAP + 914 + 300), [GAP]);
      return;
    case 'half':
      b.partition(box, x, end, undefined, 0.5, 'pocketDoor');
      b.furn(box, 'toilet', 0, far(GAP), GAP);
      b.furn(box, 'vanity', 90, far(2 * GAP + 518 + 20), GAP);
      return;
    case 'study':
      return b.study(box, x, end);
    case 'laundry':
      return b.laundryRoom(box, x, end);
  }
}

/* ------------------------------------------------------------------ beside a hall */

/** Shortest clear length (mm) of a room beside a hall. Two bedrooms and two baths fit a 40′ container, one of each a 20′. */
export const CELL_MIN: Readonly<Record<RoomType, number>> = {
  king: 3400,
  queen: 3400,
  twin: 3300,
  twoTwins: 3300,
  queenDesk: 3400,
  full: 2250,
  shower: 1950,
  spa: 2950,
  half: 1950,
  study: 2700,
  laundry: 1950,
  // most of a 20′ container
  theater: 5600,
  studio: 5600,
  family: 5600,
};
/** the door's centre, measured from the room's far (east) end, and its width; a pocket door in a bedroom, where a leaf would meet the closet beyond the bed */
const doorOf = (t: RoomType): { at: number; width: number; pocket: boolean } =>
  isBathroom(t) || t === 'laundry' || isBedroom(t) ? { at: 500, width: 864, pocket: true } : { at: 600, width: 864, pocket: false };

/**
 * Furnish a stretch of a container from `a` to `z` (clear x), the hall along its south side: a wall
 * along the hall with a door near the east end, furniture from the west end and the north wall.
 * `x1`, `x2`: the ends of that wall.
 */
export function hallRoom(b: SampleBuilder, box: string, a: number, z: number, x1: number, x2: number, r: RoomSpec) {
  if (r.type !== 'family') {
    const w = b.sideWall(box, 'S', x1, x2);
    const d = doorOf(r.type);
    b.wallDoor(w, z - d.at - x1, 'N', d.width, d.pocket ? 'pocketDoor' : 'door');
  }
  const at = (n: number) => a - b.room(box).minX + n;
  const bed = (t: 'bedKing' | 'bedQueen' | 'bedTwin') => {
    b.furn(box, t, 90, at(GAP), GAP);
    if (t !== 'bedKing') b.furn(box, 'nightstand', 0, at(GAP), [GAP]);
  };
  // beyond the bed's foot: a closet, turned to leave wall for the window
  const closet = (bedLen: number) => b.furn(box, 'closet', 0, at(2 * GAP + bedLen), GAP);
  switch (r.type) {
    case 'king':
      bed('bedKing');
      closet(2043);
      break;
    case 'queen':
      bed('bedQueen');
      closet(2043);
      break;
    case 'twin':
      bed('bedTwin');
      closet(1890);
      break;
    case 'twoTwins':
      b.furn(box, 'bedTwin', 90, at(GAP), GAP);
      b.furn(box, 'bedTwin', 90, at(GAP), [GAP]);
      b.furn(box, 'closet', 0, at(z - a - GAP - 610), GAP); // in the far corner: both beds are walked to
      break;
    case 'queenDesk':
      bed('bedQueen');
      b.furn(box, 'desk', 0, at(2 * GAP + 2043), GAP);
      break;
    case 'full':
      b.furn(box, 'bathtub', 0, at(GAP), GAP);
      b.furn(box, 'vanity', 90, at(2 * GAP + 762), GAP);
      b.furn(box, 'toilet', 0, at(GAP + 762), [GAP]);
      break;
    case 'shower':
      b.furn(box, 'toilet', 0, at(GAP), GAP);
      b.furn(box, 'shower', 0, at(GAP), [GAP]);
      b.furn(box, 'vanity', 90, at(2 * GAP + 518), GAP);
      break;
    case 'half':
      b.furn(box, 'toilet', 0, at(GAP), GAP);
      b.furn(box, 'vanity', 90, at(2 * GAP + 518), GAP);
      break;
    case 'spa':
      b.furn(box, 'bathtub', 90, at(GAP), GAP);
      b.furn(box, 'shower', 0, at(GAP), [GAP]);
      b.furn(box, 'vanity', 90, at(2 * GAP + 1524), GAP);
      b.furn(box, 'toilet', 0, at(GAP + 914 + 300), [GAP]);
      break;
    case 'study':
      b.furn(box, 'filingCab', 0, at(GAP), GAP);
      b.furn(box, 'desk', 0, at(GAP), 640);
      b.furn(box, 'officeChair', 0, at(GAP + 762 + 150), 1100);
      b.furn(box, 'bookshelf', 0, at(GAP + 762 + 150 + 610 + 100), GAP);
      break;
    case 'laundry':
      b.furn(box, 'washer', 90, at(GAP), GAP);
      b.furn(box, 'dryer', 90, at(GAP), GAP + 701 + GAP);
      b.furn(box, 'waterHeater', 0, at(GAP), [GAP]);
      break;
    case 'theater':
      // the screen on the end wall, two rows facing it, the way in along the hall side
      b.furn(box, 'tvStand', 90, at(GAP), GAP);
      for (const x of [2300, 3500]) b.furn(box, 'loveseat', facing('loveseat', 'W'), at(x), GAP, true);
      break;
    case 'family':
      b.furn(box, 'tvStand', 90, at(GAP), GAP);
      b.furn(box, 'coffeeTable', 90, at(1500), GAP + 700);
      b.furn(box, 'sofa', facing('sofa', 'W'), at(2600), GAP, true);
      break;
  }
  if (isBedroom(r.type) || r.type === 'study') b.opening(box, 'N', a + 1150, 'window');
  if (r.type === 'studio' || r.type === 'family') for (const k of [0.3, 0.7]) b.opening(box, 'N', a + (z - a) * k, 'window');
}
