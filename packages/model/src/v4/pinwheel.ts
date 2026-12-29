/**
 * The pinwheel home: four wings of two 40′ containers round a courtyard, each a quarter turn from the one before.
 * Drawn anew (owner request 2026-12-29): a hall in one wing only, and a main suite with its own bathroom.
 */
import type { FurnitureType, OpeningType } from './catalog.js';
import { Band, mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';
import { facing } from './wizard-rooms.js';

const ROW = 2438;
const FAR = 2 * ROW;
/** from the middle of the courtyard to the outside of a wing, and the length of a wing */
const OUT = 8534;
const LONG = 12192;
const END = 160;
const SIDE = 125;
const IN = 61;
const SIDES = ['N', 'E', 'S', 'W'] as const;
type Front = 'out' | 'in' | 'up' | 'down';

/**
 * A wing, `turn` quarter turns clockwise from the north one. `u` runs along it from its free end, or with `back` from the
 * end at the next wing; `v` across it from the outside, or with `back` from the courtyard.
 */
class Wing extends Band {
  constructor(readonly b: SampleBuilder, readonly turn: number, readonly back = false, readonly leaf: OpeningType = 'pocketDoor') {
    super({ b, box: () => '', outside: () => true, closed: [] }, 0, 'W', 0, 2);
  }
  /** a point of the wing on the plan */
  at(u: number, v: number): [number, number] {
    let [x, y] = [this.back ? LONG - OUT - u : u - OUT, this.back ? -OUT + FAR - v : v - OUT];
    for (let k = 0; k < this.turn; k++) [x, y] = [-y, x];
    return [Math.round(x), Math.round(y)];
  }
  private side(f: Front) {
    const plain = f === 'up' ? 0 : f === 'down' ? 2 : f === 'out' ? 3 : 1;
    return SIDES[(plain + this.turn + (this.back ? 2 : 0)) % 4]!;
  }
  private boxAt(v: number) {
    return `${'nesw'[this.turn]}${v < ROW !== this.back ? 'a' : 'b'}`;
  }
  override put(type: FurnitureType, front: Front, u: number, v: number) {
    const flat = SampleBuilder.furnSize(type, facing(type, SIDES[front === 'up' ? 0 : front === 'down' ? 2 : front === 'out' ? 3 : 1]!));
    const [cx, cy] = this.at(u + flat.x / 2, v + flat.y / 2);
    this.b.add({ id: this.b.next(type), levelId: this.b.lvl(0), kind: 'furniture', type, cx, cy, rot: facing(type, this.side(front)) });
  }
  override wall(u1: number, v1: number, u2: number, v2: number) {
    return this.b.wall(this.b.lvl(0), ...this.at(u1, v1), ...this.at(u2, v2));
  }
  override door(wall: string, at: number, width = 864, type = width === 864 ? this.leaf : 'pocketDoor') {
    super.door(wall, at, width, type);
  }
  /** an opening in the outside wall (`up`: the first long side, `down`: the other, `out`: the end) */
  open(side: 'up' | 'down' | 'out', along: number, type: OpeningType) {
    const [u, v] = side === 'out' ? [0, along] : [along, side === 'up' ? 0 : FAR];
    const [x, y] = this.at(u, v);
    const s = this.side(side);
    this.b.opening(this.boxAt(side === 'down' ? FAR - 1 : side === 'up' ? 1 : along), s, s === 'N' || s === 'S' ? x : y, type);
  }
  override endWindow(v: number, type: OpeningType = 'window') {
    // the end at the next wing is an inside wall
    if (!this.back) this.open('out', v, type);
  }
  override sideWindow(far: boolean, u: number, type: OpeningType = 'window') {
    this.open(far ? 'down' : 'up', u, type);
  }
}

/** the wall of the hall in the west wing, from the outside: 3′ 9″ clear beside it */
const HALL_V = FAR - 1310;
/** from the free end of the west wing: the bedroom across its end, then bathroom, bedroom and laundry beside the hall */
const CORNER = 3650;
const BATH_TO = CORNER + 2400;
const BED_TO = BATH_TO + 3660;
/** the main suite, from the end of the east wing, and the theater, from the free end of the south one */
const SUITE = 5416;
const THEATER = 5900;
/** beside the front door, from the free end of the north wing: the guest toilet and the pantry */
const GUEST = 9450;
const PANTRY = GUEST + 1350;

function pinwheelEight(): Design {
  const b = new SampleBuilder('Pinwheel courtyard home (eight 40′ high cubes)');
  b.box('na', 0, '40hc', -ROW, -3 * ROW, 'Kitchen');
  b.box('nb', 0, '40hc', -ROW, -2 * ROW, 'Dining');
  b.boxNS('ea', 0, '40hc', 3 * ROW, -ROW, 'Living room and main suite');
  b.boxNS('eb', 0, '40hc', 2 * ROW, -ROW, 'Living room and main suite, courtyard side');
  b.box('sa', 0, '40hc', ROW, 3 * ROW, 'Theater and study');
  b.box('sb', 0, '40hc', ROW, 2 * ROW, 'Theater and study, courtyard side');
  b.boxNS('wa', 0, '40hc', -3 * ROW, ROW, 'Bedrooms');
  b.boxNS('wb', 0, '40hc', -2 * ROW, ROW, 'Bedrooms and hall');
  for (const [a, c] of [['na', 'nb'], ['ea', 'eb'], ['sa', 'sb'], ['wa', 'wb'], ['nb', 'eb'], ['sb', 'wb'], ['wb', 'nb']] as const) b.join(a, c);
  b.outdoor(b.lvl(0), 'patio', { minX: -3658, maxX: 3658, minY: -3658, maxY: 3658 });

  // north: the kitchen in the corner with an island before it, the table by the garden door
  const n = new Wing(b, 0);
  b.opening('na', 'N', 250, 'door');
  b.opening('na', 'N', -3650, 'window');
  b.opening('nb', 'S', 300, 'slidingDoor');
  b.kitchen('na', 10, 'N', ['fridge', 'counter', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  n.put('island', 'up', 1700, 2350);
  for (const k of [0, 1, 2]) n.put('barStool', 'up', 1800 + 550 * k, 3290);
  b.dining('nb', 5900, 540);
  // at its end, by the front door: a toilet for guests, and a pantry
  n.wall(PANTRY, 0, PANTRY, ROW);
  n.wall(GUEST, 0, GUEST, ROW);
  const shut = n.wall(GUEST, ROW, LONG, ROW);
  n.door(shut, 700, 711, 'door');
  n.door(shut, PANTRY - GUEST + 750, 711, 'door');
  n.put('toilet', 'down', GUEST + IN + 130, SIDE);
  n.put('vanitySmall', 'out', PANTRY - IN - 460, SIDE + 900);
  n.put('storageShelves', 'out', LONG - END - 460, SIDE);

  // east: the living room, and past it the main suite
  const e = new Wing(b, 1);
  e.put('tvStand', 'in', END, 1700);
  e.put('coffeeTable', 'in', END + 1350, 1900);
  e.put('sofa', 'out', END + 2450, 1400);
  e.put('armchair', 'down', END + 620, SIDE);
  e.put('bookshelf', 'down', 4300, SIDE);
  e.put('armchair', 'down', 5350, SIDE);
  e.open('up', 2950, 'picWindow');
  e.open('down', 5900, 'window');
  // a leaf, not a pocket: the pipes of the basins are in that wall
  mainSuite(new Wing(b, 1, true, 'door'), SUITE);

  // west: a hall along the courtyard to two bedrooms, their bathroom and the laundry
  const w = new Wing(b, 3);
  w.door(w.wall(CORNER, 0, CORNER, FAR), FAR - 620);
  w.put('nightstand', 'in', END, 1130);
  w.put('bedQueen', 'in', END, 1670);
  w.put('nightstand', 'in', END, 3214);
  w.put('closet', 'out', CORNER - IN - 610, SIDE);
  w.put('dresser', 'out', CORNER - IN - 518, SIDE + 1540);
  w.sideWindow(false, 1900);
  w.endWindow(4200);
  // the study is beyond it, with its door at the end of the hall, opening into it
  b.wallDoor(w.wall(ROW, FAR, 2 * ROW, FAR), 1830, 'S', 762);
  w.wall(LONG, ROW, LONG, HALL_V); // and the kitchen beyond this one
  const hall = w.wall(CORNER, HALL_V, LONG, HALL_V);
  w.wall(BATH_TO, 0, BATH_TO, HALL_V);
  w.wall(BED_TO, 0, BED_TO, HALL_V);
  w.door(hall, 750, 762);
  w.door(hall, BED_TO - CORNER - 1200);
  w.door(hall, BED_TO - CORNER + 1700, 762);
  w.put('bathtub', 'down', CORNER + IN + 300, SIDE);
  w.put('toilet', 'out', BATH_TO - IN - 762, 1200);
  w.put('vanity', 'out', BATH_TO - IN - 610, 2060);
  w.put('nightstand', 'in', BATH_TO + IN, 400);
  w.put('bedQueen', 'in', BATH_TO + IN, 950);
  w.put('closet', 'out', BED_TO - IN - 610, SIDE);
  w.put('dresser', 'out', BED_TO - IN - 518, SIDE + 1540);
  w.sideWindow(false, BATH_TO + 1700);
  for (const [k, t] of (['dryer', 'washer', 'waterHeater'] as const).entries()) w.put(t, 'down', BED_TO + IN + 720 * k, SIDE);
  w.open('down', 8500, 'slidingDoor');

  // south: a study with a view of the courtyard on the way to the theater, which has no window
  const s = new Wing(b, 2);
  s.door(s.wall(THEATER, 0, THEATER, FAR), FAR - 620);
  s.put('theaterScreen', 'in', END, 480);
  for (const u of [2700, 4300]) {
    s.put('theaterSeats', 'out', u, SIDE);
    s.put('armchair', 'out', u, SIDE + 2448);
  }
  for (const u of [6300, 8300]) {
    s.put('desk', 'down', u, SIDE);
    s.put('officeChair', 'up', u + 350, SIDE + 850);
  }
  s.put('bookshelf', 'down', 10200, SIDE);
  s.put('loveseat', 'out', LONG - END - 914, 900);
  s.open('up', 7100, 'largeWindow');
  s.open('down', 8800, 'slidingDoor');

  b.tag(['na', 'nb'], 'living', 'Kitchen and dining');
  b.tag(['ea', 'eb'], 'living', 'Living room and main suite');
  b.tag(['sa', 'sb'], 'living', 'Study and theater');
  b.tag(['wa', 'wb'], 'bedroom', 'Bedrooms');
  b.finishAll({ exterior: { id: 'painted-steel', color: '#3c4a3e' }, floor: { id: 'hardwood' }, roof: { id: 'standing-seam', color: '#2b2f33' } });
  b.ground('grass');
  return b.d;
}

export const PINWHEEL: SampleDesign = { id: 'pinwheel-eight', name: 'Pinwheel courtyard home (8 containers)', description:
    'Eight 40′ high cubes (about 2,600 sf) as a pinwheel square round a 24 × 24 ft courtyard: a kitchen with an island and dining, a living room with the main suite past it, two bedrooms and a bathroom along one hall, a study, a home theater, a pantry and a toilet for guests.', build: pinwheelEight };
