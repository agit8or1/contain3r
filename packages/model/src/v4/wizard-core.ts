/**
 * Three to six 40′ containers side by side with rooms sized by what they are for (owner's directive of 2026-12-30, section 6):
 * the front two for kitchen, living and dining, behind them one short hall with the rooms with water in the middle of
 * the home, the main suite west of them, bedrooms and perhaps a theater east.
 * Lengths in mm, x from the middle of the containers, rows from the front.
 */
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import { FURNITURE_DEFS } from './catalog.js';
import { SampleBuilder, type At } from './samples.js';
import { facing, suite, theaterRow } from './wizard-rooms.js';

export const CORE_ROWS = [3, 4, 5, 6] as const;
/** the wall of the suite, the two sides of the hall, and the wall of the theater */
const SUITE_X = -2280;
const HALL_W = -60;
const HALL_E = 1140;
const THEATER_X = 2400;
const GAP = 50;
const LEAF = 762;

/** the small rooms between the main suite and the hall, one to a container */
export type CoreCell = 'laundry' | 'full' | 'shower' | 'storeroom';
export interface CorePlan {
  /** beside the hall in the third and the fourth container; the dressing room is in the last one */
  cells: readonly [CoreCell, CoreCell];
  /** a theater in the second and the third container; without it the living room is as long as the home */
  theater: boolean;
  /** east of the hall, front to back: the last two containers, and the third where no theater is */
  beds: readonly ('queen' | 'twin')[];
  /** what is entered from the living room at its end, where no theater is */
  front: 'laundry' | null;
  /** a sixth container behind the living room: open to it, and a small room beside the hall */
  nook: CoreCell | null;
  /** four containers: the shared bathroom and this room stand beside the living room */
  four?: 'laundry' | 'storeroom';
  /** three containers: one bathroom, and this room beside the kitchen */
  three?: 'laundry' | 'storeroom';
}
export interface CoreAsk {
  beds: readonly ('queen' | 'twin')[];
  baths: readonly ('full' | 'shower')[];
  theater: boolean;
  laundry: boolean;
}
/** The plan for the rooms asked for besides the main suite; null where they do not fit, or leave a place without a use. */
export function corePlan(a: CoreAsk, rows: number): CorePlan | null {
  if (rows === 3) return !a.theater && a.beds.length === 1 && a.baths.length === 1 ? { three: a.laundry ? 'laundry' : 'storeroom', cells: [a.baths[0]!, a.laundry ? 'laundry' : 'storeroom'], theater: false, beds: a.beds, front: null, nook: null } : null;
  if (rows === 4) return !a.theater && a.beds.length === 2 && a.baths.length === 1 ? { four: a.laundry ? 'laundry' : 'storeroom', cells: [a.baths[0]!, a.laundry ? 'laundry' : 'storeroom'], theater: false, beds: a.beds, front: null, nook: null } : null;
  if (rows === 6) {
    const small: CoreCell[] = [...(a.laundry ? ['laundry' as const] : []), ...a.baths];
    if (small.length === 2) small.unshift('storeroom');
    return a.theater && a.beds.length === 3 && small.length === 3 ? { nook: small[0]!, cells: [small[1]!, small[2]!], theater: true, beds: a.beds, front: null } : null;
  }
  if (a.beds.length !== (a.theater ? 2 : 3)) return null;
  const small: CoreCell[] = [...(a.laundry ? ['laundry' as const] : []), ...a.baths];
  if (small.length === 1) small.unshift('storeroom');
  if (small.length === 2) return { cells: [small[0]!, small[1]!], theater: a.theater, beds: a.beds, front: null, nook: null };
  if (small.length === 3 && a.laundry && !a.theater) return { cells: [small[1]!, small[2]!], theater: false, beds: a.beds, front: 'laundry', nook: null };
  return null;
}
/** what the rooms are called in the wizard's list */
export const coreRooms = (p: CorePlan): string[] => p.three ? ['main bedroom with a king bed', `bedroom with a ${p.beds[0]} bed`, p.cells[0] === 'shower' ? 'shower room' : 'bathroom with a tub', p.three === 'laundry' ? 'laundry with storage' : 'storage room'] : [
  p.four ? 'main suite with a king bed, a shower room and a dressing room' : 'main suite with a king bed, a bathroom and a dressing room',
  ...p.beds.map((t) => `bedroom with a ${t} bed`),
  ...[...(p.nook ? [p.nook] : []), ...p.cells].map((c) => ({ laundry: 'laundry', full: 'bathroom with a tub', shower: 'shower room', storeroom: 'storage room' })[c]),
  ...(p.front ? ['laundry with a pantry'] : []),
  ...(p.theater ? ['theater', 'storage room'] : []),
];

const mid = (b: SampleBuilder, box: string) => (b.ext(box).minY + b.ext(box).maxY) / 2;
function kitchenFront(b: SampleBuilder, r0: string, frontDoorX: number) {
  // kitchen along the front
  b.kitchen(r0, 10, 'N', ['pantry', 'fridge', 'counterMedium', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  b.opening(r0, 'N', -1300, 'window');
  b.opening(r0, 'N', frontDoorX, 'door');
}
/** the table for five past the front door, and a living room one container deep */
function livingFront(b: SampleBuilder, r0: string, r1: string, wall = GAP) {
  b.opening(r0, 'E', mid(b, r0) + 500, 'window');
  b.furn(r0, 'trashBins', 0, [3430], GAP);
  b.furn(r0, 'diningTable6', 90, [800], wall);
  for (const x of [950, 1550, 2150]) b.furn(r0, 'diningChair', 0, [x], 1077 + wall, true);
  for (const x of [2950, 330]) b.furn(r0, 'diningChair', 90, [x], 355);
  livingGroup(b, r1);
}
function livingGroup(b: SampleBuilder, r1: string) {
  // living room across from the kitchen: the sofa faces the television at the end wall, the armchairs stand along the wall between them
  b.furn(r1, 'tvStand', facing('tvStand', 'E'), GAP, 360, true);
  for (const x of [1250, 2180]) b.furn(r1, 'armchair', facing('armchair', 'N'), x, [GAP], true);
  b.furn(r1, 'coffeeTable', 0, 1650, 60);
  b.furn(r1, 'sofa', facing('sofa', 'W'), 3420, 60, true);
}
/** The bedrooms at one `end` of the home beside the hall, whose wall is at `x`, front to back; the last one is at the back of the home. */
function eastBedrooms(b: SampleBuilder, boxes: readonly string[], types: readonly ('queen' | 'twin')[], end: 'W' | 'E' = 'E', x = HALL_E) {
  const far = (n: number): At => (end === 'E' ? [n] : n);
  const away = end === 'E' ? 'W' : 'E';
  // bed, closet and desk along one side, the way in and to the window along the other
  boxes.forEach((box, k) => {
    const bed = types[k] === 'queen' ? 'bedQueen' : 'bedTwin';
    b.partition(box, x, end, undefined, 0.42, 'pocketDoor', LEAF);
    const long = Math.max(FURNITURE_DEFS[bed].widthMm, FURNITURE_DEFS[bed].depthMm);
    b.furn(box, bed, facing(bed, away), far(10), 10, true);
    // beside the pillow; next to a twin bed there is still a way to the window and the window itself
    const wide = Math.min(FURNITURE_DEFS[bed].widthMm, FURNITURE_DEFS[bed].depthMm);
    b.furn(box, 'nightstand', facing('nightstand', away), far(10), 20 + wide, true);
    b.furn(box, 'closet', facing('closet', 'S'), far(20 + long), 10, true);
    // beside the way in, clear of the way past the closet
    if (bed === 'bedTwin') b.furn(box, 'desk', facing('desk', 'N'), far(end === 'E' ? 3180 : 3060), [10], true);
    // in the last container the long wall has room for a wide window; elsewhere the end wall is the only one outside
    if (k === boxes.length - 1) b.opening(box, 'S', end === 'E' ? 3500 : -3500, 'window');
    else b.opening(box, end, mid(b, box) + 700, 'window');
  });
}

/** A bathroom of 53 sq ft; `x`: a place counted from the wall across from its door. */
function bathCell(b: SampleBuilder, box: string, cell: 'full' | 'shower', x: (n: number) => At) {
  if (cell === 'full') b.furn(box, 'bathtub', facing('bathtub', 'S'), x(70), 60, true);
  else b.furn(box, 'shower', facing('shower', 'S'), x(70), 60, true);
  // before a shower, which is deeper than a tub, stands what is less deep
  const [toilet, basin] = cell === 'full' ? [260, 1050] : [1060, 260];
  b.furn(box, 'toilet', facing('toilet', 'N'), x(toilet), [70], true);
  b.furn(box, 'vanitySmall', facing('vanitySmall', 'N'), x(basin), [70], true);
}

/** A living room two containers deep: the sofa faces the television, a table for six stands across from the kitchen, books and two seats at the front. */
function deepLiving(b: SampleBuilder, r0: string, r1: string, extra: string) {
  const { minX } = b.room(r0);
  b.opening(r0, 'E', (b.ext(r0).minY + b.ext(r0).maxY) / 2, 'window');
  for (const x of [10, 934]) b.furn(r0, 'bookshelf', facing('bookshelf', 'N'), [x], [10], true);
  for (const x of [1020, 2490]) b.furn(r0, 'armchair', facing('armchair', 'S'), [x], 60, true);
  b.furn(r0, 'nightstand', facing('nightstand', 'S'), [1950], 60, true);
  b.furn(r0, 'trashBins', 0, [3430], GAP);
  b.furn(extra, 'tvStand', facing('tvStand', 'E'), GAP, 360, true);
  b.opening(r1, 'W', (b.ext(r1).minY + b.ext(r1).maxY) / 2, 'window');
  b.furn(extra, 'coffeeTable', 90, 1500, 510);
  b.furn(extra, 'sofa', facing('sofa', 'W'), Math.round(SUITE_X - minX - 51 - FURNITURE_DEFS.sofa.depthMm - 20), 40, true);
  for (const x of [1100, 2060]) b.furn(r1, 'armchair', facing('armchair', 'S'), x, [300], true);
  // near the kitchen: one can sit down on both sides, and pass behind
  const [x0, y0] = [3700, 80];
  b.furn(r1, 'diningTable6', 90, x0, y0);
  for (const x of [150, 800, 1450]) for (const y of [y0 - 457 - 10, y0 + 1067 + 10]) b.furn(r1, 'diningChair', 0, x0 + x, y);
}

/** The rooms and their furniture, in containers `boxes` that stand side by side, front to back; not joined yet. */
export function coreHome(b: SampleBuilder, boxes: readonly string[], spec: SpecId, frontDoorX: number, plan: CorePlan) {
  if (plan.three) return coreThree(b, boxes, spec, frontDoorX, plan, plan.three);
  if (plan.four) return coreFour(b, boxes, spec, frontDoorX, plan, plan.four);
  // `extra`: the sixth container, third from the front; the main suite and its small rooms are always in the last three
  const [r0, r1] = boxes as [string, string];
  const extra = plan.nook ? boxes[2]! : null;
  const [r2, r3, r4] = boxes.slice(-3) as [string, string, string];
  /** the second container of the theater */
  const seats = extra ?? r2;
  const g = b.lvl(0);
  const { minX: west, maxX: east } = b.ext(r0);
  const north = (box: string) => b.ext(box).minY;
  const south = (box: string) => b.ext(box).maxY;
  const middle = (box: string) => (north(box) + south(box)) / 2;
  // steel is cut only where one walks through or a room goes on
  const cut = (a: string, z: string, from: number, to: number) => b.join(a, z, { offsetMm: Math.round(from - west), widthMm: Math.round(to - from), sillMm: 0, headMm: CONTAINER_SPECS[spec].interior.heightMm });
  cut(r0, r1, west + 1200, plan.theater || plan.front ? THEATER_X - GAP : east - 1200);
  if (extra) {
    cut(r1, extra, west + 1200, east);
    cut(extra, r2, HALL_W + GAP, HALL_E - GAP);
  } else cut(r1, r2, HALL_W + GAP, plan.theater ? east : HALL_E - GAP);
  cut(r2, r3, SUITE_X - 1250, HALL_E - GAP);
  cut(r3, r4, west, HALL_E - GAP);
  /** from the west face of the lining, as `furn` counts */
  const at = (x: number) => x - b.room(r0).minX;

  kitchenFront(b, r0, frontDoorX);
  if (extra) deepLiving(b, r0, r1, extra);
  else livingFront(b, r0, r1);

  if (plan.theater) {
    // theater: the screen in the second container, the seats in the third
    b.partition(r1, THEATER_X, 'E', undefined, 0.5, 'pocketDoor');
    b.wall(g, THEATER_X, north(seats), THEATER_X, south(seats));
    theaterRow(b, r1, 'E', 0, 2);
    theaterRow(b, seats, 'E', 1, 2);
    // a storage room between it and the hall; the steel before it is cut for the theater
    b.wall(g, HALL_E, north(seats), THEATER_X, north(seats));
    b.wallDoor(b.wall(g, HALL_E, north(seats), HALL_E, south(seats)), 1219, 'N', LEAF, 'pocketDoor');
    b.furn(seats, 'storageShelves', facing('storageShelves', 'W'), at(THEATER_X) - 51 - 470, 900, true);
  } else if (plan.front) {
    // laundry and pantry beside the living room, the machines away from the bedroom behind it
    b.partition(r1, THEATER_X, 'E', undefined, 0.5, 'pocketDoor', LEAF);
    b.furn(r1, 'washer', facing('washer', 'S'), [60], 60, true);
    b.furn(r1, 'dryer', facing('dryer', 'S'), [770], 60, true);
    b.furn(r1, 'waterHeater', 0, [1480], 60);
    b.furn(r1, 'pantry', facing('pantry', 'N'), [60], [GAP], true);
    b.furn(r1, 'storageShelves', facing('storageShelves', 'N'), [70 + 914], [GAP], true);
  } else {
    // a second place to sit at the other end of the living room
    b.furn(r1, 'loveseat', facing('loveseat', 'W'), [GAP], 350, true);
    b.furn(r1, 'coffeeTable', 90, [1350], 500);
    b.furn(r1, 'loveseat', facing('loveseat', 'E'), [2450], 350, true);
    b.opening(r1, 'E', middle(r1), 'window');
  }

  // the west side of the hall: laundry, shared bathroom, and the dressing room one enters the suite through
  const doorAt = (c: CoreCell) => (c === 'laundry' ? 1500 : c === 'shower' ? 1000 : 1370);
  for (const [box, y] of [[r2, doorAt(plan.cells[0])], [r3, doorAt(plan.cells[1])], [r4, 700]] as const) b.wallDoor(b.wall(g, HALL_W, north(box), HALL_W, south(box)), y, 'S', LEAF, 'pocketDoor');
  b.opening(r4, 'S', (HALL_W + HALL_E) / 2, 'door');
  if (extra) {
    // the small room beside the hall, closed off where the steel before it is cut
    b.wallDoor(b.wall(g, HALL_W, north(extra), HALL_W, south(extra)), doorAt(plan.nook!), 'S', LEAF, 'pocketDoor');
    b.wall(g, SUITE_X, north(extra), HALL_W, north(extra));
    b.wall(g, SUITE_X, north(extra), SUITE_X, south(extra));
  }
  const had = new Set(Object.keys(b.d.entities));
  suite(b, [r2, r3, r4], 'W', SUITE_X, true);
  // its door is in the dressing room, not in the bathroom beside the hall
  const crossing = (e: { x1: number; x2: number }) => e.x1 === SUITE_X && e.x2 === SUITE_X;
  for (const [id, e] of Object.entries(b.d.entities)) {
    if (had.has(id) || e.kind !== 'opening' || e.hostId === null) continue;
    const host = b.d.entities[e.hostId];
    if (host?.kind === 'wall' && crossing(host)) delete b.d.entities[id];
  }
  const inner = Object.values(b.d.entities).find((e) => e.kind === 'wall' && crossing(e) && Math.min(e.y1, e.y2) === north(r4))!;
  b.wallDoor(inner.id, 700, 'S', LEAF, 'pocketDoor');
  for (const box of [r3, r4]) b.opening(box, 'W', middle(box), 'window');
  for (const box of [r3, r4]) b.wall(g, SUITE_X, north(box), HALL_W, north(box));
  b.furn(r4, 'closet', 90, at(SUITE_X) + 100, [GAP]);
  const x0 = at(SUITE_X);
  const small: [string, CoreCell][] = [...(extra ? [[extra, plan.nook!] as [string, CoreCell]] : []), [r2, plan.cells[0]], [r3, plan.cells[1]]];
  small.forEach(([box, cell]) => {
    if (cell === 'laundry') {
      b.furn(box, 'washer', facing('washer', 'E'), x0 + 70, 60, true);
      b.furn(box, 'dryer', facing('dryer', 'E'), x0 + 70, 770, true);
      b.furn(box, 'waterHeater', 0, x0 + 70, [60]);
    } else if (cell === 'storeroom') {
      b.furn(box, 'storageShelves', facing('storageShelves', 'E'), x0 + 70, GAP, true);
      b.furn(box, 'storageShelves', facing('storageShelves', 'N'), x0 + 70, [GAP], true);
    } else {
      bathCell(b, box, cell, (n) => x0 + n);
    }
  });

  eastBedrooms(b, plan.theater && !extra ? [r3, r4] : [r2, r3, r4], plan.beds);
}

/**
 * Four containers: two rows are left behind the living room. The main bedroom takes both at the west side, its shower
 * room and its dressing room stand between it and the hall. The shared bathroom is beside the mouth of the hall, and
 * laundry or storage past it, with a door from the dining place.
 */
function coreFour(b: SampleBuilder, boxes: readonly string[], spec: SpecId, frontDoorX: number, plan: CorePlan, room: 'laundry' | 'storeroom') {
  const [r0, r1, r2, r3] = boxes as [string, string, string, string];
  const g = b.lvl(0);
  const { minX: west, maxX: east } = b.ext(r0);
  const north = (box: string) => b.ext(box).minY;
  const south = (box: string) => b.ext(box).maxY;
  const at = (x: number) => x - b.room(r0).minX;
  const cut = (a: string, z: string, from: number, to: number) => b.join(a, z, { offsetMm: Math.round(from - west), widthMm: Math.round(to - from), sillMm: 0, headMm: CONTAINER_SPECS[spec].interior.heightMm });
  cut(r0, r1, west + 1200, east);
  cut(r1, r2, HALL_W + GAP, HALL_E - GAP);
  cut(r2, r3, west, HALL_E - GAP);
  kitchenFront(b, r0, frontDoorX);
  livingFront(b, r0, r1, 10); // the way to the room past the bathroom is behind the chairs

  // beside the living room: the shared bathroom, and the room past it
  const PAST = 4210;
  b.partition(r1, THEATER_X, 'E', undefined, plan.cells[0] === 'shower' ? 0.41 : 0.56, 'pocketDoor', LEAF);
  b.wall(g, PAST, north(r1), PAST, south(r1));
  b.wallDoor(b.wall(g, THEATER_X, north(r1), east, north(r1)), 5560 - THEATER_X, 'S', LEAF, 'pocketDoor');
  bathCell(b, r1, plan.cells[0] === 'shower' ? 'shower' : 'full', (n) => [b.room(r1).maxX - PAST + 51 + n]);
  if (room === 'laundry') {
    b.furn(r1, 'washer', facing('washer', 'N'), [60], [60], true);
    b.furn(r1, 'dryer', facing('dryer', 'N'), [770], [60], true);
    b.furn(r1, 'waterHeater', 0, [910], 60);
  } else {
    b.furn(r1, 'storageShelves', facing('storageShelves', 'N'), [GAP], [GAP], true);
  }

  // the main bedroom, its shower room and the dressing room it is entered through
  b.wallDoor(b.wall(g, SUITE_X, north(r2), SUITE_X, south(r2)), 1370, 'S', LEAF, 'pocketDoor');
  b.wall(g, HALL_W, north(r2), HALL_W, south(r2));
  b.wall(g, SUITE_X, north(r3), HALL_W, north(r3));
  for (const x of [SUITE_X, HALL_W]) b.wallDoor(b.wall(g, x, north(r3), x, south(r3)), 700, 'S', LEAF, 'pocketDoor');
  const x1 = at(HALL_W);
  const fromHall = (w: number, n: number) => x1 - 51 - n - w;
  // the shower along the wall of the hall, toilet and basin across from each other beside it
  const shower = FURNITURE_DEFS.showerWalkIn;
  b.furn(r2, 'showerWalkIn', facing('showerWalkIn', 'W'), fromHall(Math.min(shower.widthMm, shower.depthMm), 20), 380, true);
  b.furn(r2, 'toilet', facing('toilet', 'S'), fromHall(508, 1110), 70, true);
  b.furn(r2, 'vanitySmall', facing('vanitySmall', 'N'), fromHall(FURNITURE_DEFS.vanitySmall.widthMm, 1045), [70], true);
  b.furn(r3, 'closet', 90, at(SUITE_X) + 100, [GAP]);
  const king = FURNITURE_DEFS.bedKing.widthMm;
  b.furn(r3, 'nightstand', facing('nightstand', 'N'), 10, [10], true);
  b.furn(r3, 'bedKing', facing('bedKing', 'N'), 700, [10], true);
  b.furn(r3, 'nightstand', facing('nightstand', 'N'), 710 + king, [10], true);
  for (const x of [61, 71 + 1524]) b.furn(r2, 'closet', facing('closet', 'S'), x, 61, true);
  for (const box of [r2, r3]) b.opening(box, 'W', mid(b, box), 'window');
  b.opening(r3, 'S', (HALL_W + HALL_E) / 2, 'door');
  eastBedrooms(b, [r2, r3], plan.beds);
}

/**
 * Three containers, two bedrooms, one bathroom: the main bedroom takes the last two at the east side and is entered from
 * the living room; behind it a short hall leads to the bathroom, the second bedroom and the back door. Laundry and
 * storage are beside the kitchen.
 */
function coreThree(b: SampleBuilder, boxes: readonly string[], spec: SpecId, frontDoorX: number, plan: CorePlan, room: 'laundry' | 'storeroom') {
  const [r0, r1, r2] = boxes as [string, string, string];
  const g = b.lvl(0);
  const { minX: west, maxX: east } = b.ext(r0);
  const north = (box: string) => b.ext(box).minY;
  const south = (box: string) => b.ext(box).maxY;
  const [WEST, EAST] = [-1250, -50];
  const cut = (a: string, z: string, from: number, to: number) => b.join(a, z, { offsetMm: Math.round(from - west), widthMm: Math.round(to - from), sillMm: 0, headMm: CONTAINER_SPECS[spec].interior.heightMm });
  cut(r0, r1, west + 1200, THEATER_X - GAP);
  cut(r1, r2, WEST + GAP, east);
  kitchenFront(b, r0, frontDoorX);
  livingGroup(b, r1);
  // between the armchairs and the door of the main bedroom
  const TABLE_X = 5700;
  b.furn(r1, 'diningTable4', 90, TABLE_X, 80);
  const table = SampleBuilder.furnSize('diningTable4', 90);
  for (const x of [0.25, 0.75]) for (const y of [80 - 467, 80 + table.y + 10]) b.furn(r1, 'diningChair', 0, TABLE_X + table.x * x - 229, y);

  // beside the kitchen: laundry and what is kept, or storage alone
  b.partition(r0, THEATER_X, 'E', undefined, 0.5, 'pocketDoor', LEAF);
  b.furn(r0, 'closet', facing('closet', 'S'), [GAP], GAP, true);
  b.furn(r0, 'trashBins', 0, [2870], GAP); // just inside the door from the kitchen
  if (room === 'laundry') {
    b.furn(r0, 'washer', facing('washer', 'N'), [60], [60], true);
    b.furn(r0, 'dryer', facing('dryer', 'N'), [770], [60], true);
    b.furn(r0, 'waterHeater', 0, [1480], [60]);
  } else for (const x of [GAP, GAP + 1229]) b.furn(r0, 'storageShelves', facing('storageShelves', 'N'), [x], [GAP], true);

  // the main bedroom over both containers
  b.partition(r1, THEATER_X, 'E', undefined, 0.5, 'pocketDoor', LEAF);
  b.wall(g, THEATER_X, north(r2), THEATER_X, south(r2));
  b.wall(g, EAST, north(r2), THEATER_X, north(r2));
  const king = FURNITURE_DEFS.bedKing.widthMm;
  b.furn(r2, 'nightstand', facing('nightstand', 'N'), [10], [10], true);
  b.furn(r2, 'bedKing', facing('bedKing', 'N'), [700], [10], true);
  b.furn(r2, 'nightstand', facing('nightstand', 'N'), [710 + king], [10], true);
  for (const x of [61, 71 + 1524]) b.furn(r1, 'closet', facing('closet', 'S'), [x], 61, true);
  for (const box of [r1, r2]) b.opening(box, 'E', mid(b, box), 'window');

  // the bathroom, against the wall of the main bedroom, and the second bedroom
  b.wallDoor(b.wall(g, EAST, north(r2), EAST, south(r2)), 720, 'S', LEAF, 'pocketDoor');
  bathCell(b, r2, plan.cells[0] === 'shower' ? 'shower' : 'full', (n) => [b.room(r2).maxX - THEATER_X + n]);
  b.opening(r2, 'S', (WEST + EAST) / 2, 'door');
  eastBedrooms(b, [r2], plan.beds, 'W', WEST);
}
