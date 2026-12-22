/**
 * Rooms of the design wizard (owner request 2026-12-22: "type of bedroom, type of bathroom"): the
 * kinds of room, their names, and how each is furnished in the two places the wizard puts rooms:
 * the end of a container behind a cross wall (side-by-side homes, wizard.ts) and a stretch of a
 * container beside a hall (shaped homes, wizard-shapes.ts).
 */
import { WINDOW_CLEAR_MM } from './clearances.js';
import type { At, SampleBuilder } from './samples.js';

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

export type RoomType = BedroomType | BathroomType | 'study' | 'laundry';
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
  return r.type === 'study' ? 'Study' : 'Laundry';
}

/** Gap kept between furniture and walls or other furniture (samples.ts). */
const GAP = 10;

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
  const w = b.sideWall(box, 'S', x1, x2);
  const d = doorOf(r.type);
  b.wallDoor(w, z - d.at - x1, 'N', d.width, d.pocket ? 'pocketDoor' : 'door');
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
  }
  if (isBedroom(r.type) || r.type === 'study') b.opening(box, 'N', a + 1150, 'window');
}
