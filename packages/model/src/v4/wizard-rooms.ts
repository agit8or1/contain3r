/**
 * Rooms of the design wizard (owner request 2026-12-22: "type of bedroom, type of bathroom"): the
 * kinds of room, their names, and how each is furnished in the two places the wizard puts rooms:
 * the end of a container behind a cross wall (side-by-side homes, wizard.ts) and a stretch of a
 * container beside a hall (shaped homes, wizard-shapes.ts).
 */
import { WINDOW_CLEAR_MM } from './clearances.js';
import { FURNITURE_DEFS, type FurnitureType } from './catalog.js';
import { furnitureFront, type At, type SampleBuilder, PAST_TOILET, TOILET_BACK, TOILET_SIDE } from './samples.js';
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
  walkIn: { label: 'Walk-in shower and double vanity', name: 'Walk-in shower bathroom' },
  wet: { label: 'Wet room: freestanding tub beside an open shower', name: 'Wet room' },
  family: { label: 'Family: bathtub, separate shower, double vanity', name: 'Family bathroom' },
  sauna: { label: 'Sauna bath: sauna and a shower 4 or 5 ft wide', name: 'Sauna bathroom' },
  openFloor: { label: 'Open floor: large level shower, clear space to turn', name: 'Open-floor shower room' },
  half: { label: 'Half bath: toilet and sink', name: 'Half bath' },
} as const;
export type BathroomType = keyof typeof BATHROOM_TYPES;

/** Sizes of a bathroom (owner request 2026-12-22: "bathrooms need sizes"). Large: across two containers side by side, or a longer room beside a hall. */
export const BATHROOM_SIZES = {
  small: { label: 'Small' },
  standard: { label: 'Standard' },
  large: { label: 'Large' },
} as const;
export type BathroomSize = keyof typeof BATHROOM_SIZES;

/** the door of a sauna bathroom at the end of a container, 30 in wide: clear of the toilet at the south wall */
export const SAUNA_DOOR = 0.416;

/** An item and where it starts, mm from the far end of the room. */
type Put = readonly [FurnitureType, number];
interface BathPlan {
  /** clear length the room needs */
  len: number;
  /** along the outer (north) wall, and along the other one */
  n: readonly Put[];
  s: readonly Put[];
  /** at the end of a container, where the door is in the cross wall: other places, and the door's place along that wall (0 north … 1 south) */
  end?: { n: BathPlan['n']; s: BathPlan['s']; door?: number };
  /** beside a hall, where the room is no wider than its container: other places */
  narrow?: { n: BathPlan['n']; s: BathPlan['s'] };
}
const largePlan = (a: FurnitureType, extra?: FurnitureType): BathPlan => ({ len: 4700, n: [[a, 10], ['vanityDouble', 1850], ['toilet', 3500]], s: extra ? [[extra, 1950]] : [] });
/**
 * Bathrooms drawn from a list of fixtures. Those not listed here at a size are the kits of the
 * samples (standard full, shower, spa and half) or are not offered (small rooms for large fixtures).
 */
const BATH_PLANS: Readonly<Record<BathroomType, Partial<Record<BathroomSize, BathPlan>>>> = {
  full: { small: { len: 2200, n: [['bathtub', 10]], s: [['toilet', TOILET_SIDE], ['vanity', PAST_TOILET]] }, large: /* @__PURE__ */ largePlan('tubFreestanding') },
  shower: { small: { len: 2000, n: [['toilet', TOILET_SIDE], ['vanity', PAST_TOILET]], s: [['shower', 10]] }, large: /* @__PURE__ */ largePlan('showerLarge') },
  spa: { large: /* @__PURE__ */ largePlan('showerLarge', 'tubFreestanding') },
  walkIn: {
    small: { len: 2200, n: [['showerWalkIn', 10]], s: [['toilet', TOILET_SIDE], ['vanity', PAST_TOILET]] },
    standard: { len: 3870, n: [['showerLarge', 10], ['vanityDouble', 1850]], s: [['toilet', 2400]], end: { n: [['showerLarge', 10], ['vanityDouble', 1850]], s: [['toilet', 2330]] } },
    large: /* @__PURE__ */ largePlan('showerLarge'),
  },
  wet: { standard: { len: 3350, n: [['showerWalkIn', 10], ['vanityDouble', 1544]], s: [['tubFreestanding', 10], ['toilet', 1850]] }, large: /* @__PURE__ */ largePlan('showerLarge', 'tubFreestanding') },
  family: { standard: { len: 3150, n: [['bathtub', 10], ['vanityDouble', 1544]], s: [['shower', 10], ['toilet', 1100]] }, large: /* @__PURE__ */ largePlan('showerLarge', 'bathtub') },
  sauna: {
    standard: {
      len: 3720,
      n: [['sauna', 10], ['showerWalkIn', 1544], ['vanitySmall', 3078]],
      s: [['toilet', 1670]],
      // in one container: a toilet across from a shower would leave 21 in of way to the sauna, so it stands past a shorter one
      end: { n: [['sauna', 10], ['showerMedium', 1544]], s: [['vanitySmall', 1670], ['toilet', 2940]], door: SAUNA_DOOR },
      narrow: { n: [['sauna', 10], ['showerMedium', 1544], ['toilet', 2870]], s: [['vanitySmall', 1670]] },
    },
    large: /* @__PURE__ */ largePlan('showerLarge', 'sauna'),
  },
  openFloor: { standard: { len: 3870, n: [['showerLarge', 10], ['vanity', 1850]], s: [['toilet', 2400]], end: { n: [['showerLarge', 10], ['vanity', 1850]], s: [['toilet', 2330]] } }, large: /* @__PURE__ */ largePlan('showerLarge') },
  half: { small: { len: 1300, n: [['toilet', TOILET_SIDE]], s: [['vanity', 10]] } },
};
/** The sizes a kind of bathroom comes in, smallest first. */
export const bathroomSizes = (t: BathroomType): BathroomSize[] =>
  (Object.keys(BATHROOM_SIZES) as BathroomSize[]).filter((s) => s === 'standard' || BATH_PLANS[t][s]);
const bathPlan = (r: RoomSpec): BathPlan | undefined => (isBathroom(r.type) ? BATH_PLANS[r.type][r.size ?? 'standard'] : undefined);
/** a bathroom across two containers side by side */
export const isLargeBath = (r: RoomSpec) => isBathroom(r.type) && r.size === 'large';
/** the clear length of a small bathroom; null for a room of the usual length */
export const smallLength = (r: RoomSpec): number | null => (r.size === 'small' ? (bathPlan(r)?.len ?? null) : null);
const bathRot = (t: FurnitureType): Rotation => (t === 'vanity' || t === 'bathtub' ? 90 : 0);

/** between the counters and an island: a person with the oven open (livability.ts looks for as much) */
const AISLE_MM = 1067;
/** Large open rooms (owner request 2026-12-22: "large open area spaces … large living room/home theater room"). */
export const BIG_ROOMS = {
  theater: { label: 'Home theater', about: 'a screen, seats facing it and no windows' },
  studio: { label: 'Open room, left empty', about: 'for a gym, games, music or a workshop' },
} as const;
export type BigRoom = keyof typeof BIG_ROOMS;

/** 'familyRoom' and 'kitchen': an open sitting room or large kitchen beside a hall, without a wall towards it */
/** 'suite': the main bedroom across two containers and a bathroom of its own in the next one */
export type RoomType = BedroomType | BathroomType | BigRoom | 'suite' | 'familyRoom' | 'kitchen' | 'study' | 'laundry' | 'dressing' | 'storeroom';
export interface RoomSpec {
  /** a bathroom with the washer and dryer in it: only in a room deeper than a container is wide */
  laundry?: true;
  type: RoomType;
  /** bathrooms: standard when missing */
  size?: BathroomSize;
  /** the first bedroom */
  main?: boolean;
  /** a bedroom across both containers at the end of a wing, where the hall stops at its door */
  across?: true;
}

export const isBedroom = (t: RoomType): t is BedroomType => Object.hasOwn(BEDROOM_TYPES, t);
export const isBathroom = (t: RoomType): t is BathroomType => Object.hasOwn(BATHROOM_TYPES, t);

export function roomName(r: RoomSpec): string {
  if (isBedroom(r.type)) return `${r.main ? 'Main bedroom' : 'Bedroom'} (${BEDROOM_TYPES[r.type].name})`;
  if (isBathroom(r.type)) {
    const n: string = `${BATHROOM_TYPES[r.type].name}${r.laundry ? ' with laundry' : ''}`;
    return r.size && r.size !== 'standard' ? `${BATHROOM_SIZES[r.size].label} ${n[0]!.toLowerCase()}${n.slice(1)}` : n;
  }
  if (r.type === 'suite') return 'Main suite: king bedroom with its own bathroom';
  if (r.type === 'theater') return 'Home theater';
  if (r.type === 'studio') return 'Open room';
  if (r.type === 'familyRoom') return 'Large family room';
  if (r.type === 'kitchen') return 'Large kitchen';
  if (r.type === 'dressing') return 'Dressing room';
  if (r.type === 'storeroom') return 'Pantry and storage';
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
    b.furn(box, 'theaterScreen', facing('theaterScreen', 'S'), far(GAP + 305), GAP, true);
    return;
  }
  // one row of seats in each container, clear of the frame between them; the last row needs no way past it
  b.furn(box, 'theaterSeats', facing('theaterSeats', 'N'), far(GAP), [GAP], true);
  if (row === rows - 1) b.furn(box, 'armchair', facing('armchair', 'N'), far(2 * GAP + FURNITURE_DEFS.theaterSeats.widthMm), [GAP], true);
}

/** books and a seat at the west end of a container that is open to the room beside it */
export function readingCorner(b: SampleBuilder, west: string) {
  b.furn(west, 'bookshelf', 90, GAP, 100);
  b.furn(west, 'bookshelf', 90, GAP, 1050);
  b.furn(west, 'armchair', facing('armchair', 'W'), 1500, 500, true);
}
/** a place to read at the east end of a container, by its window: two armchairs with a table between them, and books */
export function readingEnd(b: SampleBuilder, east: string) {
  for (const y of [GAP, 2 * GAP + 924]) b.furn(east, 'bookshelf', 90, [GAP], y);
  b.furn(east, 'armchair', facing('armchair', 'S'), [1100], 60, true);
  b.furn(east, 'nightstand', facing('nightstand', 'S'), [2030], 60, true);
  b.furn(east, 'armchair', facing('armchair', 'S'), [2570], 60, true);
}
/** The second container of a large living room: a sofa and a television across from it, chairs beside; books and a seat at the other end. */
export function livingRow(b: SampleBuilder, east: string, west: string, row: number, kitchen = false) {
  if (row === 1) {
    b.furn(east, 'tvStand', 90, [GAP], 350);
    b.furn(east, 'coffeeTable', 90, [1350], 500);
    b.furn(east, 'sofa', facing('sofa', 'E'), [2450], GAP, true);
    if (kitchen) return; // the west end is the large kitchen's
    readingCorner(b, west);
    return;
  }
  // further rows: a second sitting group, then a long table; the rest stays open floor
  if (row === 2) {
    b.furn(east, 'loveseat', facing('loveseat', 'W'), [GAP], 350, true);
    b.furn(east, 'coffeeTable', 90, [1350], 500);
    b.furn(east, 'loveseat', facing('loveseat', 'E'), [2450], 350, true);
    return;
  }
  // over the joint to the container before it, which is open there: a way past the chairs on either side
  const y0 = 79;
  b.furn(west, 'diningTable6', 90, 700, y0);
  for (const x of [850, 1500, 2150]) for (const y of [y0 - 457 - GAP, y0 + 1067 + GAP]) b.furn(west, 'diningChair', 0, x, y);
}

/** The second container of a large kitchen: an island with stools facing the counters, two pantries and a counter at the west end. */
export const kitchenIsland = (b: SampleBuilder, box: string, at: number) => b.furn(box, 'island', 0, at, 300);
/** two pantries at the west end of the container beside the kitchen */
export function pantries(b: SampleBuilder, west: string) {
  for (const y of [GAP, 2 * GAP + 914]) b.furn(west, 'pantry', facing('pantry', 'E'), GAP, y, true);
}
export function kitchenRow(b: SampleBuilder, west: string) {
  pantries(b, west);
  b.furn(west, 'island', 0, 1650, 300);
  const w = FURNITURE_DEFS.island;
  for (const k of [0.2, 0.5, 0.8]) b.furn(west, 'barStool', facing('barStool', 'N'), 1650 + Math.max(w.widthMm, w.depthMm) * k - 198, 300 + Math.min(w.widthMm, w.depthMm) + 60, true);
}

/** One of the two containers of a large bathroom at the end of the rows; the first has the door. */
export function largeBathRow(b: SampleBuilder, box: string, end: 'W' | 'E', r: RoomSpec, row: number) {
  const p = bathPlan(r)!;
  const far = (n: number): At => (end === 'E' ? [n] : n);
  if (row === 0) for (const [t, u] of p.n.filter(([t]) => t !== 'toilet')) b.furn(box, t, bathRot(t), far(u), GAP);
  else {
    for (const [t] of p.s) b.furn(box, t, bathRot(t), far(GAP), [GAP]);
    b.furn(box, 'toilet', 0, far(2300), [GAP]);
  }
}

/** containers side by side that the main suite takes: two for the bedroom, one for its bathroom */
export const SUITE_ROWS = 3;
/**
 * The main suite at the `end` of three containers side by side, `boxes` from north to south, its cross wall at `wallX`.
 * The bathroom is in the last of them, or in the first with `bathFirst`; its only door leads into the bedroom. The bed
 * stands against the wall farthest from the bathroom, clear of the windows in the end wall.
 */
export function suite(b: SampleBuilder, boxes: readonly string[], end: 'W' | 'E', wallX: number, bathFirst: boolean) {
  const [bath, mid, far] = (bathFirst ? boxes : [...boxes].reverse()) as [string, string, string];
  // from the end wall, and from the wall a thing stands against: north or south
  const x = (n: number): At => (end === 'E' ? [n] : n);
  const outer = (n: number, north: boolean): At => (north ? n : [n]);
  const cross = (box: string) => b.wall(b.levelOf(box), wallX, b.ext(box).minY, wallX, b.ext(box).maxY);
  // into the bedroom from the hall, in the container beside the bathroom: past the foot of the bed
  b.partition(mid, wallX, end, undefined, 0.5, 'pocketDoor');
  cross(far);
  cross(bath);
  const e = b.ext(bath);
  const [x1, x2] = end === 'E' ? [wallX, e.maxX] : [e.minX, wallX];
  const between = b.sideWall(bath, bathFirst ? 'S' : 'N', x1, x2);
  b.wallDoor(between, end === 'E' ? SUITE_BATH_DOOR : x2 - x1 - SUITE_BATH_DOOR, 'N', 762, 'pocketDoor');

  // the bedroom
  const into = bathFirst ? 'N' : 'S';
  b.furn(far, 'nightstand', facing('nightstand', into), x(GAP), outer(GAP, !bathFirst), true);
  b.furn(far, 'bedKing', facing('bedKing', into), x(700), outer(GAP, !bathFirst), true); // wide enough to walk in beside it
  b.furn(far, 'nightstand', facing('nightstand', into), x(710 + FURNITURE_DEFS.bedKing.widthMm), outer(GAP, !bathFirst), true);
  const closet = Math.max(FURNITURE_DEFS.closet.widthMm, FURNITURE_DEFS.closet.depthMm);
  const clear = (end === 'E' ? b.room(bath).maxX - wallX : wallX - b.room(bath).minX) - 51;
  for (let at = GAP; at + closet + GAP <= clear - SUITE_BATH_DOOR - 381; at += closet + GAP) b.furn(mid, 'closet', facing('closet', bathFirst ? 'S' : 'N'), x(at), outer(GAP + 51, bathFirst), true);

  // its bathroom: the shower across the end, then two basins and the toilet along the outer wall. Basins are less deep
  // than a toilet, so one can step out of the shower beside them
  const face = bathFirst ? 'S' : 'N';
  b.furn(bath, 'showerLarge', facing('showerLarge', end === 'E' ? 'W' : 'E'), x(LINING), outer(LINING, bathFirst), true);
  const past = LINING + FURNITURE_DEFS.showerLarge.depthMm + GAP;
  b.furn(bath, 'vanityDouble', facing('vanityDouble', face), x(past), outer(LINING, bathFirst), true);
  b.furn(bath, 'toilet', facing('toilet', face), x(past + FURNITURE_DEFS.vanityDouble.widthMm + TOILET_SIDE + GAP), outer(LINING, bathFirst), true);
}
/** how far the usual finishes of the outside walls come in: what stands against them is not moved when they are chosen */
const LINING = 70;
/** the suite's cross wall stands this much farther into the hall than those of other rooms: its bathroom needs the length */
export const SUITE_WIDER_MM = 120;
/** the middle of the bathroom's door, from the cross wall */
const SUITE_BATH_DOOR = 600;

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
  const plan = bathPlan(r);
  if (plan && r.size !== 'large') {
    const e = plan.end ?? plan;
    b.partition(box, x, end, undefined, plan.end?.door ?? 0.5, 'pocketDoor', plan.end?.door ? 762 : undefined);
    for (const [t, u] of e.n) b.furn(box, t, bathRot(t), far(u), t === 'toilet' ? TOILET_BACK : GAP);
    for (const [t, u] of e.s) b.furn(box, t, bathRot(t), far(u), [t === 'toilet' ? TOILET_BACK : GAP]);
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
      {
        const len = b.partition(box, x, end, undefined, 0.5, 'pocketDoor');
        b.furn(box, 'toilet', 0, far(TOILET_SIDE), TOILET_BACK);
        if (len >= PAST_TOILET + 1219 + GAP) b.furn(box, 'vanity', 90, far(PAST_TOILET), GAP);
        else b.furn(box, 'vanitySmall', 180, far(PAST_TOILET), GAP);
      }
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
  shower: 2000,
  spa: 2950,
  half: 2000,
  walkIn: 3870,
  wet: 3350,
  family: 3150,
  sauna: 3720,
  openFloor: 3870,
  study: 2700,
  laundry: 1950,
  // most of a 20′ container
  theater: 5600,
  studio: 5600,
  suite: 5230,
  dressing: 1800,
  storeroom: 1800,
  familyRoom: 5600,
  kitchen: 5600,
};
/** what a washer and a dryer against the end wall add to a bathroom, with floor to stand at them */
const LAUNDRY_IN_BATH = 1000;
/** clear length of a room beside a hall, at its size */
export const cellMin = (r: RoomSpec): number =>
  (r.size === 'large' ? (bathPlan(r)?.len ?? CELL_MIN[r.type]) : CELL_MIN[r.type]) + (r.laundry ? LAUNDRY_IN_BATH : 0);
/** the door's centre, measured from the room's far (east) end, and its width; a pocket door in a bedroom, where a leaf would meet the closet beyond the bed */
const doorOf = (t: RoomType): { at: number; width: number; pocket: boolean } =>
  t === 'full' ? { at: 440, width: 762, pocket: true } : isBathroom(t) || t === 'laundry' || t === 'dressing' || t === 'storeroom' || isBedroom(t) ? { at: 500, width: 864, pocket: true } : { at: 600, width: 864, pocket: false };

/**
 * Furnish a stretch of a container from `a` to `z` (clear x), the hall along its south side: a wall
 * along the hall with a door near the east end, furniture from the west end and the north wall.
 * `x1`, `x2`: the ends of that wall. `wider`: how far the room reaches into the container of the hall.
 */
export function hallRoom(b: SampleBuilder, box: string, a: number, z: number, x1: number, x2: number, r: RoomSpec, wider = 0) {
  // the inside of the wall along the hall, from where it is in a room as wide as its container
  const more = wider ? wider - 51 + b.ext(box).maxY - b.room(box).maxY : 0;
  const S = (n: number): At => [n - more];
  if (r.type !== 'familyRoom' && r.type !== 'kitchen') {
    const y = b.ext(box).maxY + wider;
    const w = b.wall(b.levelOf(box), x1, y, x2, y);
    const d = doorOf(r.type);
    b.wallDoor(w, z - d.at - x1, 'N', d.width, d.pocket ? 'pocketDoor' : 'door');
  }
  const at = (n: number) => a - b.room(box).minX + n;
  const bed = (t: 'bedKing' | 'bedQueen' | 'bedTwin') => {
    b.furn(box, t, 90, at(GAP), GAP);
    const wide = Math.min(FURNITURE_DEFS[t].widthMm, FURNITURE_DEFS[t].depthMm);
    if (wider) {
      b.furn(box, 'nightstand', 90, at(GAP), 2 * GAP + wide);
      b.furn(box, 'dresser', facing('dresser', 'N'), at(3 * GAP + FURNITURE_DEFS.nightstand.widthMm), S(GAP), true);
    } else if (t !== 'bedKing') b.furn(box, 'nightstand', 0, at(GAP), [GAP]);
  };
  // beyond the bed's foot: a closet, turned to leave wall for the window
  const closet = (bedLen: number) => b.furn(box, 'closet', 0, at(2 * GAP + bedLen), GAP);
  if (r.laundry && wider) ['washer', 'dryer'].forEach((t, k) => b.furn(box, t as FurnitureType, facing(t as FurnitureType, 'W'), at(z - a - GAP - 762), 760 + 711 * k, true));
  // beside a hall the kits of the small and standard rooms are the same: they are as short as they go
  const plan = r.size === 'small' ? BATH_PLANS[r.type as BathroomType].standard : bathPlan(r);
  if (plan) {
    const on = (!wider && plan.narrow) || plan;
    for (const [t, u] of on.n) b.furn(box, t, bathRot(t), at(u), t === 'toilet' ? TOILET_BACK : GAP);
    for (const [t, u] of on.s) b.furn(box, t, bathRot(t), at(u), S(t === 'toilet' ? TOILET_BACK : GAP));
    return;
  }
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
      b.furn(box, 'bedTwin', 90, at(GAP), S(GAP));
      b.furn(box, 'closet', facing('closet', 'W'), at(z - a - GAP - 610), GAP, true); // in the far corner, open to the room: both beds are walked to
      break;
    case 'queenDesk':
      bed('bedQueen');
      b.furn(box, 'desk', 0, at(2 * GAP + 2043), GAP);
      break;
    case 'full':
      b.furn(box, 'bathtub', 0, at(GAP), GAP);
      b.furn(box, 'vanity', 90, at(2 * GAP + 762), GAP);
      // in a deeper room beyond the frame where the two containers meet, which would be in front of its usual place
      if (wider) b.furn(box, 'toilet', facing('toilet', 'E'), at(GAP), S(270), true);
      else b.furn(box, 'toilet', 0, at(GAP + 762 + TOILET_SIDE), S(GAP));
      break;
    case 'shower':
      b.furn(box, 'toilet', 0, at(TOILET_SIDE), TOILET_BACK);
      b.furn(box, 'shower', 0, at(GAP), S(GAP));
      b.furn(box, 'vanity', 90, at(PAST_TOILET), GAP);
      break;
    case 'half':
      b.furn(box, 'toilet', 0, at(TOILET_SIDE), TOILET_BACK);
      b.furn(box, 'vanity', 90, at(PAST_TOILET), GAP);
      break;
    case 'spa':
      b.furn(box, 'bathtub', 90, at(GAP), GAP);
      b.furn(box, 'shower', 0, at(GAP), S(GAP));
      b.furn(box, 'vanity', 90, at(2 * GAP + 1524), GAP);
      b.furn(box, 'toilet', 0, at(GAP + 914 + 300), S(GAP));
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
      b.furn(box, 'waterHeater', 0, at(GAP), S(GAP));
      break;
    case 'dressing':
      // closets along one wall
      for (const y of [GAP, S(GAP)]) b.furn(box, 'closet', facing('closet', 'E'), at(GAP), y, true);
      break;
    case 'storeroom':
      // near the kitchen: provisions, shelves for the house, the water heater
      for (const y of [GAP, 2 * GAP + 914]) b.furn(box, 'pantry', facing('pantry', 'E'), at(GAP), y, true);
      b.furn(box, 'storageShelves', facing('storageShelves', 'E'), at(GAP), 3 * GAP + 1828, true);
      break;
    case 'theater':
      // the screen on the end wall, two rows facing it, the way in along the hall side
      b.furn(box, 'tvStand', 90, at(GAP), GAP);
      for (const x of [2300, 3500]) b.furn(box, 'loveseat', facing('loveseat', 'W'), at(x), GAP, true);
      break;
    case 'kitchen': {
      const end = b.kitchen(box, a - b.room(box).minX + GAP, 'N', ['fridge', 'stove', 'sink', 'dishwasher']);
      b.furn(box, 'pantry', 0, end, GAP);
      // room to stand between it and the stove: it reaches over the joint into the hall, which is open to the kitchen
      b.furn(box, 'island', 0, at(1400), GAP + 762 + AISLE_MM);
      break;
    }
    case 'familyRoom':
      b.furn(box, 'tvStand', 90, at(GAP), GAP);
      b.furn(box, 'coffeeTable', 90, at(1500), GAP + 700);
      b.furn(box, 'sofa', facing('sofa', 'W'), at(2600), GAP, true);
      break;
  }
  if (isBedroom(r.type) || r.type === 'study') b.opening(box, 'N', a + 1150, 'window');
  if (r.type === 'studio' || r.type === 'familyRoom') for (const k of [0.3, 0.7]) b.opening(box, 'N', a + (z - a) * k, 'window');
}
