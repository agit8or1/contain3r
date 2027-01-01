/**
 * The pinwheel home: four wings of two 40′ containers round a courtyard, each a quarter turn from the one before.
 * Drawn anew (owner request 2026-12-29): a hall in one wing only, and a main suite with its own bathroom.
 */
import type { FurnitureType, OpeningType } from './catalog.js';
import { Band, mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';
import { facing } from './wizard-rooms.js';

export const ROW = 2438;
export const FAR = 2 * ROW;
/** from the middle of the courtyard to the outside of a wing, and the length of a wing */
const OUT = 8534;
export const LONG = 12192;
export const END = 160;
export const SIDE = 125;
export const IN = 61;
const SIDES = ['N', 'E', 'S', 'W'] as const;
type Front = 'out' | 'in' | 'up' | 'down';

/**
 * A wing, `turn` quarter turns clockwise from the north one. `u` runs along it from its free end, or with `back` from the
 * end at the next wing; `v` across it from the outside, or with `back` from the courtyard.
 */
export class Wing extends Band {
  constructor(readonly b: SampleBuilder, readonly turn: number, readonly back = false, readonly leaf: OpeningType = 'pocketDoor', readonly storey = 0) {
    super({ b, box: () => '', outside: () => true, closed: [] }, 0, 'W', 0, 2);
  }
  /** a point of the wing on the plan */
  at(u: number, v: number): [number, number] {
    let [x, y] = [this.back ? LONG - OUT - u : u - OUT, this.back ? -OUT + FAR - v : v - OUT];
    for (let k = 0; k < this.turn; k++) [x, y] = [-y, x];
    return [Math.round(x), Math.round(y)];
  }
  side(f: Front) {
    const plain = f === 'up' ? 0 : f === 'down' ? 2 : f === 'out' ? 3 : 1;
    return SIDES[(plain + this.turn + (this.back ? 2 : 0)) % 4]!;
  }
  private boxAt(v: number) {
    return `${'nesw'[this.turn]}${v < ROW !== this.back ? 'a' : 'b'}${this.storey ? 'u' : ''}`;
  }
  override put(type: FurnitureType, front: Front, u: number, v: number) {
    const flat = SampleBuilder.furnSize(type, facing(type, SIDES[front === 'up' ? 0 : front === 'down' ? 2 : front === 'out' ? 3 : 1]!));
    const [cx, cy] = this.at(u + flat.x / 2, v + flat.y / 2);
    this.b.add({ id: this.b.next(type), levelId: this.b.lvl(this.storey), kind: 'furniture', type, cx, cy, rot: facing(type, this.side(front)) });
  }
  override wall(u1: number, v1: number, u2: number, v2: number) {
    return this.b.wall(this.b.lvl(this.storey), ...this.at(u1, v1), ...this.at(u2, v2));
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
export const HALL_V = FAR - 1310;
/** from the free end of the west wing: the bedroom across its end, then bathroom, bedroom and laundry beside the hall */
export const CORNER = 3650;
export const BATH_TO = CORNER + 2400;
export const BED_TO = BATH_TO + 3660;
/** the main suite, from the end of the east wing, and the theater, from the free end of the south one */
export const SUITE = 5416;
const THEATER = 5900;
/** beside the front door, from the free end of the north wing: the guest toilet and the pantry */
const GUEST = 9450;
const PANTRY = GUEST + 1350;

/** The eight containers of a storey, joined where one walks through. */
export function boxes(b: SampleBuilder, storey: number, names: readonly [string, string, string, string], joined = true) {
  const id = (k: string) => (storey ? `${k}u` : k);
  const [n, e, s, w] = names;
  b.box(id('na'), storey, '40hc', -ROW, -7315, n);
  b.box(id('nb'), storey, '40hc', -ROW, -2 * ROW, 'North wing, yard side');
  b.boxNS(id('ea'), storey, '40hc', 7315, -ROW, e);
  b.boxNS(id('eb'), storey, '40hc', 2 * ROW, -ROW, 'East wing, yard side');
  b.box(id('sa'), storey, '40hc', ROW, 7315, s);
  b.box(id('sb'), storey, '40hc', ROW, 2 * ROW, 'South wing, yard side');
  b.boxNS(id('wa'), storey, '40hc', -7315, ROW, w);
  b.boxNS(id('wb'), storey, '40hc', -2 * ROW, ROW, 'West wing, yard side');
  if (joined) for (const [a, c] of [['na', 'nb'], ['ea', 'eb'], ['sa', 'sb'], ['wa', 'wb'], ['nb', 'eb'], ['sb', 'wb'], ['wb', 'nb']] as const) b.join(id(a), id(c));
}

/**
 * `corrected`: the same home with only what its review found put right (owner's directive of 2027-01-01, section 99,
 * version A): the same walls and roofs, furniture and a few openings in better places.
 */
export function pinwheelEight(corrected = false): Design {
  const b = new SampleBuilder(corrected ? 'Pinwheel courtyard home, corrected' : 'Pinwheel courtyard home (eight 40′ high cubes)');
  ground(b, false, corrected);
  b.finishAll({ exterior: { id: 'painted-steel', color: '#3c4a3e' }, floor: { id: 'hardwood' }, roof: { id: 'standing-seam', color: '#2b2f33' } });
  b.ground('grass');
  return b.d;
}

/** The home of eight containers, or the ground floor of the one of sixteen: with the stairs in the living room and the study. */
function ground(b: SampleBuilder, stairs = false, corrected = false) {
  // the toilet for guests, a hand wider: its toilet then stands beside the door and not across from it
  const guest = corrected ? 9200 : GUEST;
  boxes(b, 0, ['Kitchen and dining', 'Living room and main suite', 'Theater and study', 'Bedrooms']);
  b.outdoor(b.lvl(0), 'patio', { minX: -3658, maxX: 3658, minY: -3658, maxY: 3658 });

  // north: the kitchen in the corner with an island before it, the table by the garden door
  const n = new Wing(b, 0);
  b.opening('na', 'N', corrected ? -50 : 250, 'door');
  // past the longer run of the kitchen, where nothing stands before it
  b.opening('na', 'N', corrected ? 7380 - OUT : -3650, 'window');
  b.opening('nb', 'S', 300, 'slidingDoor');
  b.kitchen('na', 10, 'N', corrected ? ['fridge', 'counterSmall', 'sink', 'dishwasher', 'counterMedium', 'stove', 'counterMedium'] : ['fridge', 'counter', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  const island = corrected ? 2080 : 2350;
  n.put('island', 'up', 1700, island);
  for (const k of [0, 1, 2]) n.put('barStool', 'up', 1800 + 550 * k, island + 940);
  b.dining('nb', 5900, corrected ? -120 : 540);
  // at its end, by the front door: a toilet for guests, and a pantry
  n.wall(PANTRY, 0, PANTRY, ROW);
  n.wall(guest, 0, guest, ROW);
  const shut = n.wall(guest, ROW, LONG, ROW);
  if (corrected) n.door(shut, 1180, 711, 'pocketDoor');
  else n.door(shut, 700, 711, 'door');
  n.door(shut, PANTRY - guest + 750, 711, 'door');
  if (corrected) {
    n.put('toilet', 'in', guest + IN, 1400);
    n.put('vanitySmall', 'in', guest + IN, 400);
  } else {
    n.put('toilet', 'down', guest + IN + 130, SIDE);
    n.put('vanitySmall', 'out', PANTRY - IN - 460, SIDE + 900);
  }
  n.put('storageShelves', 'out', LONG - END - 460, SIDE);

  // east: the living room, and past it the main suite
  const e = new Wing(b, 1);
  e.put('tvStand', 'in', END, 1700);
  e.put('coffeeTable', 'in', END + 1350, 1900);
  e.put('sofa', 'out', END + 2450, 1400);
  if (stairs) {
    flight(b, e, EAST_STAIR, 'S');
    e.open('up', 6200, 'window');
  } else {
    e.put('armchair', 'down', END + 620, SIDE);
    e.put('bookshelf', 'down', 4300, SIDE);
    e.put('armchair', 'down', 5350, SIDE);
    e.open('up', 2950, 'picWindow');
  }
  e.open('down', 5900, 'window');
  // a leaf, not a pocket: the pipes of the basins are in that wall
  mainSuite(new Wing(b, 1, true, 'door'), SUITE);

  west(b, 0, false, corrected);

  // south: a study with a view of the courtyard on the way to the theater, which has no window
  const s = new Wing(b, 2);
  s.door(s.wall(THEATER, 0, THEATER, FAR), FAR - 620);
  s.put('theaterScreen', 'in', END, 480);
  for (const u of corrected ? [2560, 4310] : [2700, 4300]) {
    s.put('theaterSeats', 'out', u, SIDE);
    s.put('armchair', 'out', u, SIDE + 2448);
  }
  if (stairs) {
    flight(b, s, SOUTH_STAIR, 'E');
    s.put('desk', 'in', THEATER + IN, 1500);
    s.put('officeChair', 'out', THEATER + IN + 850, 1850);
    s.put('bookshelf', 'up', 7000, FAR - SIDE - 305);
    s.put('loveseat', 'out', LONG - END - 914, 2000);
    s.open('up', 11300, 'window');
    s.open('down', 9500, 'slidingDoor');
  } else {
    if (corrected)
      // the window at the side of whoever sits there, not behind
      for (const v of [150, 1700]) {
        s.put('desk', 'in', THEATER + IN, v);
        s.put('officeChair', 'out', THEATER + IN + 850, v + 457);
      }
    else
      for (const u of [6300, 8300]) {
        s.put('desk', 'down', u, SIDE);
        s.put('officeChair', 'up', u + 350, SIDE + 850);
      }
    s.put('bookshelf', 'down', 10200, SIDE);
    s.put('loveseat', 'out', LONG - END - 914, 900);
    s.open('up', 7100, 'largeWindow');
    s.open('down', 8800, 'slidingDoor');
  }

  b.tag(['na', 'nb'], 'living', 'Kitchen and dining');
  b.tag(['ea', 'eb'], 'living', 'Living room and main suite');
  b.tag(['sa', 'sb'], 'living', 'Study and theater');
  b.tag(['wa', 'wb'], 'bedroom', 'Bedrooms');
}

/**
 * A hall along the courtyard to two bedrooms, their bathroom and the laundry, upstairs a store room. `steel`: the containers
 * keep their walls round the laundry and at the ends of the hall, and the caller opens them (pinwheel-variants.ts).
 * `leaf`: a hinged door to the corner bedroom, for the wall of the hall ends where a pocket would be.
 */
export function west(b: SampleBuilder, storey: number, steel = false, leaf = false) {
  const w = new Wing(b, 3, false, 'pocketDoor', storey);
  if (leaf) b.wallDoor(w.wall(CORNER, 0, CORNER, FAR), FAR - 620, 'S', 864);
  else w.door(w.wall(CORNER, 0, CORNER, FAR), FAR - 620);
  w.put('nightstand', 'in', END, 1130);
  w.put('bedQueen', 'in', END, 1670);
  w.put('nightstand', 'in', END, 3214);
  w.put('closet', 'out', CORNER - IN - 610, SIDE);
  w.put('dresser', 'out', CORNER - IN - 518, SIDE + 1540);
  w.sideWindow(false, 1900);
  w.endWindow(4200);
  // the study is beyond it, with its door at the end of the hall, opening into it
  if (!steel) {
    b.wallDoor(w.wall(ROW, FAR, 2 * ROW, FAR), 1830, 'S', 762);
    w.wall(LONG, ROW, LONG, HALL_V); // and the kitchen beyond this one
  }
  const hall = w.wall(CORNER, HALL_V, steel ? BED_TO : LONG, HALL_V);
  w.wall(BATH_TO, 0, BATH_TO, HALL_V);
  w.wall(BED_TO, 0, BED_TO, HALL_V);
  w.door(hall, 750, 762);
  w.door(hall, BED_TO - CORNER - 1200);
  if (!steel) w.door(hall, BED_TO - CORNER + 1700, 762);
  w.put('bathtub', 'down', CORNER + IN + 300, SIDE);
  w.put('toilet', 'out', BATH_TO - IN - 762, 1200);
  w.put('vanity', 'out', BATH_TO - IN - 610, 2060);
  w.put('nightstand', 'in', BATH_TO + IN, 400);
  w.put('bedQueen', 'in', BATH_TO + IN, 950);
  w.put('closet', 'out', BED_TO - IN - 610, SIDE);
  w.put('dresser', 'out', BED_TO - IN - 518, SIDE + 1540);
  w.sideWindow(false, BATH_TO + 1700);
  if (storey) {
    // linen and boxes over the laundry
    for (const v of [SIDE, SIDE + 1600]) w.put(v === SIDE ? 'closet' : 'storageShelves', 'in', BED_TO + IN, v);
  } else for (const [k, t] of (['dryer', 'washer', 'waterHeater'] as const).entries()) w.put(t, 'down', BED_TO + IN + 720 * k, SIDE);
  w.open('down', 8500, storey ? 'largeWindow' : 'slidingDoor');
}

/** the stairs of the home of sixteen containers, from the free ends of their wings: along the outside wall, where no wing is entered */
const EAST_STAIR = 1700;
const SOUTH_STAIR = 7600;
const FLIGHT = 3658;
function flight(b: SampleBuilder, w: Wing, from: number, up: 'S' | 'E') {
  const [x1, y1] = w.at(from, SIDE);
  const [x2, y2] = w.at(from + FLIGHT, SIDE + 914);
  b.stair(b.lvl(0), true, { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minY: Math.min(y1, y2), maxY: Math.max(y1, y2) }, up);
}

/** the office upstairs, from the free end of the north wing */
const OFFICE = 3500;

function pinwheelSixteen(): Design {
  const b = new SampleBuilder('Two-storey pinwheel courtyard home (sixteen 40′ high cubes)', ['Ground', 'Upper']);
  ground(b, true);
  boxes(b, 1, ['Family room and office', 'Lounge and suite', 'Gym and suite', 'Bedrooms']);

  // east: a lounge at the head of the stair, and a suite over the main one
  const e = new Wing(b, 1, false, 'pocketDoor', 1);
  e.put('sofa', 'down', 2000, 1300);
  e.put('coffeeTable', 'down', 2400, 2500);
  e.put('armchair', 'in', END, 2300);
  e.put('bookshelf', 'in', END, SIDE);
  e.endWindow(3700);
  e.open('up', 6200, 'window');
  e.open('down', 5900, 'window');
  mainSuite(new Wing(b, 1, true, 'door', 1), SUITE);

  // north: the family room, and an office at its end
  const n = new Wing(b, 0, false, 'pocketDoor', 1);
  n.door(n.wall(OFFICE, 0, OFFICE, FAR), 2700);
  n.put('desk', 'in', END, 500);
  n.put('officeChair', 'out', END + 850, 850);
  n.put('desk', 'in', END, 2700);
  n.put('officeChair', 'out', END + 850, 3050);
  n.put('bookshelf', 'down', 1700, SIDE);
  n.sideWindow(false, 1000);
  n.endWindow(1300);
  n.put('tvStand', 'in', OFFICE + IN, 400);
  n.put('coffeeTable', 'in', OFFICE + 1500, 650);
  n.put('sofa', 'out', OFFICE + 2600, 200);
  b.dining('nbu', 8300, 300);
  n.put('bookshelf', 'down', 8000, SIDE);
  n.put('armchair', 'down', 9400, SIDE);
  n.put('bookshelf', 'down', 10700, SIDE);
  n.sideWindow(false, 5200, 'largeWindow');
  n.sideWindow(false, 7450, 'window');
  n.open('down', 10700, 'largeWindow');

  west(b, 1);

  // south: the gym at the head of the other stair, and a suite for guests at the free end
  const s = new Wing(b, 2, false, 'door', 1);
  mainSuite(s, SUITE);
  // the floor in the middle stays free for exercise
  s.put('storageShelves', 'in', SUITE + IN, 1900);
  s.put('storageShelves', 'up', 6900, FAR - SIDE - 457);
  s.put('loveseat', 'out', LONG - END - 914, 1700);
  s.open('up', 11300, 'window');
  s.open('down', 9300, 'largeWindow');

  b.tag(['nau', 'nbu', 'eau', 'ebu', 'sau', 'sbu'], 'living', 'Upper floor');
  b.tag(['wau', 'wbu'], 'bedroom', 'Upper bedrooms');
  b.finishAll({ exterior: { id: 'painted-steel', color: '#e8e4dc' }, floor: { id: 'laminate' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

export const PINWHEEL: SampleDesign = { id: 'pinwheel-eight', name: 'Pinwheel courtyard home (8 containers)', description:
    'Eight 40′ high cubes (about 2,600 sf) as a pinwheel square round a 24 × 24 ft courtyard: a kitchen with an island and dining, a living room with the main suite past it, two bedrooms and a bathroom along one hall, a study, a home theater, a pantry and a toilet for guests.', build: () => pinwheelEight() };
export const PINWHEEL_SIXTEEN: SampleDesign = { id: 'pinwheel-sixteen', name: 'Two-storey pinwheel courtyard home (16 containers)', description:
    'The pinwheel home on two storeys: sixteen 40′ high cubes, about 5,100 sf, seven bedrooms, three of them suites with their own bathroom, five baths and a toilet for guests, a theater, a study, an office, a family room and a room for exercise, with two interior stairs. Large spans and stacked joins need an engineer.', build: pinwheelSixteen };
