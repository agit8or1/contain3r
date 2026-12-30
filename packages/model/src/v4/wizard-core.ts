/**
 * Five 40′ containers side by side with three bedrooms, two baths, a laundry and a theater (owner's directive of
 * 2026-12-30, section 6): the front two for kitchen, living and dining, behind them one short hall with the rooms with
 * water in the middle of the home, the main suite west of them, the theater and two bedrooms east.
 * Lengths in mm, x from the middle of the containers, rows from the front.
 */
import { CONTAINER_SPECS, type SpecId } from './specs.js';
import { FURNITURE_DEFS } from './catalog.js';
import type { SampleBuilder } from './samples.js';
import { facing, suite, theaterRow } from './wizard-rooms.js';

export const CORE_ROWS = 5;
/** the wall of the suite, the two sides of the hall, and the wall of the theater */
const SUITE_X = -2280;
const HALL_W = -60;
const HALL_E = 1140;
const THEATER_X = 2400;
const GAP = 50;
const LEAF = 762;

/** what the plan of rooms is called in the wizard's list */
export const CORE_ROOMS = ['main suite with a king bed, a bathroom and a dressing room', 'bedroom with a twin bed and a desk', 'bedroom with a queen bed', 'bathroom with a tub', 'laundry', 'storage room', 'theater'] as const;

/** The rooms and their furniture, in containers `boxes` that stand side by side, front to back; not joined yet. */
export function coreHome(b: SampleBuilder, boxes: readonly string[], spec: SpecId, frontDoorX: number) {
  const [r0, r1, r2, r3, r4] = boxes as [string, string, string, string, string];
  const g = b.lvl(0);
  const { minX: west, maxX: east } = b.ext(r0);
  const north = (box: string) => b.ext(box).minY;
  const south = (box: string) => b.ext(box).maxY;
  const middle = (box: string) => (north(box) + south(box)) / 2;
  // steel is cut only where one walks through or a room goes on
  const cut = (a: string, z: string, from: number, to: number) => b.join(a, z, { offsetMm: Math.round(from - west), widthMm: Math.round(to - from), sillMm: 0, headMm: CONTAINER_SPECS[spec].interior.heightMm });
  cut(r0, r1, west + 1200, THEATER_X - GAP);
  cut(r1, r2, HALL_W + GAP, east);
  cut(r2, r3, SUITE_X - 1250, HALL_E - GAP);
  cut(r3, r4, west, HALL_E - GAP);
  /** from the west face of the lining, as `furn` counts */
  const at = (x: number) => x - b.room(r0).minX;

  // kitchen along the front, the table for five past the front door
  b.kitchen(r0, 10, 'N', ['pantry', 'fridge', 'counterMedium', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  b.opening(r0, 'N', -1300, 'window');
  b.opening(r0, 'N', frontDoorX, 'door');
  b.opening(r0, 'E', middle(r0) + 500, 'window');
  b.furn(r0, 'trashBins', 0, [3430], GAP);
  b.furn(r0, 'diningTable6', 90, [800], GAP);
  for (const x of [950, 1550, 2150]) b.furn(r0, 'diningChair', 0, [x], 1127, true);
  for (const x of [2950, 330]) b.furn(r0, 'diningChair', 90, [x], 355);
  // living room across from the kitchen: the television at the end wall, the armchairs facing it, the sofa between them along the wall
  b.furn(r1, 'tvStand', facing('tvStand', 'E'), GAP, 360, true);
  b.furn(r1, 'sofa', facing('sofa', 'N'), 1450, [GAP], true);
  b.furn(r1, 'coffeeTable', 0, 1900, [1400]);
  for (const y of [GAP, 1020]) b.furn(r1, 'armchair', facing('armchair', 'W'), 3800, y, true);

  // theater: the screen in the second container, the seats in the third
  b.partition(r1, THEATER_X, 'E', undefined, 0.5, 'pocketDoor');
  b.wall(g, THEATER_X, north(r2), THEATER_X, south(r2));
  theaterRow(b, r1, 'E', 0, 2);
  theaterRow(b, r2, 'E', 1, 2);
  // a storage room between it and the hall; the steel before it is cut for the theater
  b.wall(g, HALL_E, north(r2), THEATER_X, north(r2));
  b.wallDoor(b.wall(g, HALL_E, north(r2), HALL_E, south(r2)), 1219, 'N', LEAF, 'pocketDoor');
  b.furn(r2, 'storageShelves', facing('storageShelves', 'W'), at(THEATER_X) - 51 - 470, 900, true);

  // the west side of the hall: laundry, shared bathroom, and the dressing room one enters the suite through
  for (const [box, y] of [[r2, 1500], [r3, 1370], [r4, 700]] as const) b.wallDoor(b.wall(g, HALL_W, north(box), HALL_W, south(box)), y, 'S', LEAF, 'pocketDoor');
  b.opening(r4, 'S', (HALL_W + HALL_E) / 2, 'door');
  const had = new Set(Object.keys(b.d.entities));
  suite(b, [r2, r3, r4], 'W', SUITE_X, true);
  // its door is in the dressing room, not in the bathroom beside the hall
  const crossing = (e: { x1: number; x2: number }) => e.x1 === SUITE_X && e.x2 === SUITE_X;
  for (const [id, e] of Object.entries(b.d.entities)) {
    if (had.has(id) || e.kind !== 'opening' || e.hostId === null) continue;
    const host = b.d.entities[e.hostId];
    if (host?.kind === 'wall' && crossing(host)) delete b.d.entities[id];
  }
  const last = Object.values(b.d.entities).find((e) => e.kind === 'wall' && crossing(e) && Math.min(e.y1, e.y2) === north(r4))!;
  b.wallDoor(last.id, 700, 'S', LEAF, 'pocketDoor');
  for (const box of [r3, r4]) b.opening(box, 'W', middle(box), 'window');
  for (const box of [r3, r4]) b.wall(g, SUITE_X, north(box), HALL_W, north(box));
  b.furn(r4, 'closet', 90, at(SUITE_X) + 100, [GAP]);
  b.furn(r2, 'washer', facing('washer', 'E'), at(SUITE_X) + 70, 60, true);
  b.furn(r2, 'dryer', facing('dryer', 'E'), at(SUITE_X) + 70, 770, true);
  b.furn(r2, 'waterHeater', 0, at(SUITE_X) + 70, [60]);
  b.furn(r3, 'bathtub', facing('bathtub', 'S'), at(SUITE_X) + 70, 60, true);
  b.furn(r3, 'toilet', facing('toilet', 'N'), at(SUITE_X) + 260, [70], true);
  b.furn(r3, 'vanitySmall', facing('vanitySmall', 'N'), at(SUITE_X) + 1050, [70], true);

  // the two bedrooms; the door of the last one is clear of the open back door
  b.partition(r3, HALL_E, 'E', undefined, 0.5, 'pocketDoor', LEAF);
  b.partition(r4, HALL_E, 'E', undefined, 0.42, 'pocketDoor', LEAF);
  b.furn(r3, 'bedTwin', facing('bedTwin', 'S'), [600], GAP, true);
  b.furn(r3, 'nightstand', facing('nightstand', 'S'), [GAP], GAP, true);
  b.furn(r3, 'desk', facing('desk', 'S'), [2150], GAP, true);
  b.furn(r3, 'closet', facing('closet', 'N'), [650 + FURNITURE_DEFS.bedTwin.widthMm], [GAP], true);
  b.opening(r3, 'E', middle(r3) + 300, 'window');
  b.furn(r4, 'bedQueen', facing('bedQueen', 'W'), [GAP], GAP, true);
  b.furn(r4, 'nightstand', facing('nightstand', 'W'), [GAP], [GAP], true);
  b.furn(r4, 'closet', facing('closet', 'S'), [2200], GAP, true);
  b.opening(r4, 'S', 3500, 'window');
}
