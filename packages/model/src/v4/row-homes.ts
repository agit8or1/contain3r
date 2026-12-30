/**
 * Homes of 40′ containers side by side with a narrow hall between two bands of rooms (owner request 2026-12-29:
 * "still too much wasted space on designs", "no master bedrooms"). Rooms are drawn from kits that take the whole
 * band from the end wall to the hall: a main suite, a bedroom with a bath or closet of its own, a theater.
 */
import { FURNITURE_DEFS, type FurnitureType, type OpeningType } from './catalog.js';
import { SampleBuilder } from './samples.js';
import type { Finishes } from './finishes.js';
import type { SpaceUse } from './types.js';
import { facing, kitchenRow } from './wizard-rooms.js';

const ROW = 2438;
/** half the length of a 40′ container */
const HALF = 6096;
/** from the outside of an end wall, or a long side, to where things stand: clear of the usual finishes */
const END = 160;
const SIDE = 125;
/** the same from the middle of an interior wall */
const IN = 61;
/** the walls of the hall, from its middle: 4′ 1″ clear between them */
const HALL_X = 680;
/** the hall's wall, from the outside of the end wall */
export const BAND = HALF - HALL_X;
/** clear length of the room on the hall side of a row that is divided */
const INNER = 2300;
/** the main suite: its bathroom's clear width, and how far from the wall behind the bed it starts */
const BATH_W = 1980;
const BATH_FROM = 1856;

type Front = 'out' | 'in' | 'up' | 'down';
type End = 'W' | 'E';

/**
 * A stretch of rows at one end, measured the same way at either end: `u` from the outside of the end wall towards the
 * hall, `v` across the rows, from their north side or, with `flip`, from their south side.
 */
interface Host {
  b: SampleBuilder;
  box(floor: number, row: number): string;
  outside(floor: number, row: number, side: 'N' | 'S'): boolean;
  closed: Closed[];
}
export class Band {
  constructor(
    readonly h: Host,
    readonly floor: number,
    readonly end: End,
    readonly row: number,
    readonly rows: number,
    readonly flip = false,
    readonly half = HALF,
  ) {}
  x(u: number) {
    return this.end === 'W' ? u - this.half : this.half - u;
  }
  y(v: number) {
    const top = this.row * ROW - ROW / 2;
    return this.flip ? top + this.rows * ROW - v : top + v;
  }
  private front(f: Front) {
    if (f === 'out' || f === 'in') return (f === 'out') === (this.end === 'W') ? 'W' : 'E';
    return (f === 'up') !== this.flip ? 'N' : 'S';
  }
  /** a piece of furniture with its corner nearest the end wall and the first long side at `u`, `v`; negative: from `to` */
  put(type: FurnitureType, front: Front, u: number, v: number) {
    const rot = facing(type, this.front(front));
    const s = SampleBuilder.furnSize(type, rot);
    const b = this.h.b;
    b.add({ id: b.next(type), levelId: b.lvl(this.floor), kind: 'furniture', type, cx: Math.round(this.x(u + s.x / 2)), cy: Math.round(this.y(v + s.y / 2)), rot });
  }
  wall(u1: number, v1: number, u2: number, v2: number) {
    const b = this.h.b;
    return b.wall(b.lvl(this.floor), Math.round(this.x(u1)), Math.round(this.y(v1)), Math.round(this.x(u2)), Math.round(this.y(v2)));
  }
  /** a door `at` mm from the wall's first point */
  door(wall: string, at: number, width = 864, type: OpeningType = 'pocketDoor') {
    this.h.b.wallDoor(wall, at, 'N', width, type);
  }
  /** a window in the end wall, `v` across the rows */
  endWindow(v: number, type: OpeningType = 'window') {
    const y = this.y(v);
    this.h.b.opening(this.h.box(this.floor, Math.round(y / ROW)), this.end, y, type);
  }
  /** a window in the long side at `v` = 0, or at the far side, where that is an outside wall */
  sideWindow(far: boolean, u: number, type: OpeningType = 'window') {
    const south = far !== this.flip;
    const row = south ? this.row + this.rows - 1 : this.row;
    if (!this.h.outside(this.floor, row, south ? 'S' : 'N')) return;
    this.h.b.opening(this.h.box(this.floor, row), south ? 'S' : 'N', this.x(u), type);
  }
  /** the steel between two rows stays from the end wall to `u`; with a door, a wall of studs takes its place */
  close(v: number, u: number, doorAt?: number, width = 762) {
    this.h.closed.push({ floor: this.floor, row: Math.round((this.y(v) + ROW / 2) / ROW), end: this.end, u, steel: doorAt === undefined });
    if (doorAt === undefined) return;
    this.door(this.wall(0, v, u, v), doorAt, width);
  }
}

/** What a stretch of rows at one end holds, from north to south. */
/** `row`: in this row and not after the one before it, for a room in the rows of the living room */
export type Kit = { row?: number } & (
  | { kit: 'suite'; flip?: boolean }
  | { kit: 'bedroom'; bed: FurnitureType }
  | { kit: 'bedroomAndMore'; bed: FurnitureType; inner: 'bath' | 'laundry' | 'study'; outer: 'bath' | 'closet'; flip?: boolean }
  | { kit: 'theater'; rows: 2 | 3 }
  | { kit: 'spa' }
  | { kit: 'gym' }
  | { kit: 'bathLaundryEnd' }
  | { kit: 'sitting' });
const ROWS: Readonly<Record<Kit['kit'], number>> = { suite: 2, bedroom: 1, bedroomAndMore: 2, theater: 2, spa: 2, gym: 2, bathLaundryEnd: 1, sitting: 1 };
const rowsOf = (k: Kit) => ('rows' in k ? k.rows : ROWS[k.kit]);

const deep = (t: FurnitureType) => Math.min(FURNITURE_DEFS[t].widthMm, FURNITURE_DEFS[t].depthMm);
const across = (t: FurnitureType) => Math.max(FURNITURE_DEFS[t].widthMm, FURNITURE_DEFS[t].depthMm);

/**
 * The main suite, two rows: past the closets into a bedroom with a king bed and a place to sit; a bathroom with a large
 * shower across its end, two basins and a toilet. `u0`: the wall towards the hall, or the end of a short container
 * (`through`: entered from the row before it instead). `doorAt`: the door in the hall's wall is this near the bed's side,
 * where a hall runs along it; then the closets stand in the bedroom.
 */
export function mainSuite(a: Band, u0 = BAND, through = false, doorAt?: number) {
  const far = 2 * ROW;
  const part = u0 - (through ? END : 51) - BATH_W - 51;
  if (!through) a.door(a.wall(u0, 0, u0, far), doorAt ?? 1187);
  a.door(a.wall(part, BATH_FROM, u0, BATH_FROM), 680, 762);
  a.wall(part, BATH_FROM, part, far);
  // the bed against the first long side, a nightstand at either side, then the closets
  let u = END;
  // the way past the bed to its far side: a longer suite gives it more room, the usual one keeps it for the way past its foot
  const aisle = 50 + Math.min(120, Math.max(0, u0 - BAND));
  for (const [t, gap] of [['nightstand', aisle], ['bedKing', 10], ['nightstand', 60], ['closet', 0]] as const) {
    if (t === 'closet' && doorAt !== undefined) continue;
    a.put(t, 'down', u, SIDE);
    u += (t === 'closet' ? across(t) : FURNITURE_DEFS[t].widthMm) + gap;
  }
  const tall = doorAt === undefined ? 'dresser' : 'closet';
  a.put(tall, 'out', part - IN - FURNITURE_DEFS[tall].widthMm, 3050);
  if (doorAt === undefined) a.put('armchair', 'up', END + 200, far - SIDE - 914);
  else {
    // in the corner, the chair past the floor its drawers need
    const front = far - SIDE - deep('dresser');
    a.put('dresser', 'up', END, front);
    a.put('armchair', 'in', END, front - 640 - 914);
  }
  // the bathroom
  const inside = u0 - (through ? END + 10 : IN);
  a.put('showerLarge', 'up', inside - across('showerLarge'), far - SIDE - FURNITURE_DEFS.showerLarge.depthMm);
  a.put('vanityDouble', 'out', inside - FURNITURE_DEFS.vanityDouble.depthMm, far - SIDE - FURNITURE_DEFS.showerLarge.depthMm - 6 - across('vanityDouble'));
  // clear of the steel frame where the two containers meet
  a.put('toilet', 'in', part + IN, ROW + 107 + 381 - 259 + 20);
  a.endWindow(ROW * 1.5, 'largeWindow');
  a.sideWindow(true, 1900);
}

/**
 * A bedroom across both rows at the end of a wing: the hall stops at its door. The bed stands with its head against the
 * wall towards the next room and looks at the end window; closet and dresser along the first long side, past the door.
 * `u0`: that wall, from the outside of the end wall.
 */
export function endBedroom(a: Band, u0: number, beds: readonly FurnitureType[], doorAt: number, desk = false) {
  const far = 2 * ROW;
  a.door(a.wall(u0, 0, u0, far), doorAt);
  const stand = FURNITURE_DEFS.nightstand;
  // the room is the whole wing: the wall behind the bed is the end of the container, with its steel
  const behind = u0 > 2 * a.half - 60 ? END : IN;
  let v = far - SIDE;
  const against = (t: FurnitureType) => {
    v -= FURNITURE_DEFS[t].widthMm;
    a.put(t, 'out', u0 - behind - FURNITURE_DEFS[t].depthMm, v);
    v -= 10;
  };
  // two beds share the nightstand between them
  if (beds.length === 1) {
    against('nightstand');
    // wide enough to walk in beside the bed
    v -= 120;
  }
  beds.forEach((t, k) => {
    if (k) against('nightstand');
    against(t);
  });
  if (beds.length === 1 && v - stand.widthMm > doorAt + 500) against('nightstand');
  let u = u0 - IN - PAST_DOOR;
  for (const t of ['closet', 'dresser'] as const) {
    u -= across(t);
    if (u < END) break;
    a.put(t, 'down', u, SIDE);
    u -= 20;
  }
  // to work at beside the window
  if (desk) {
    a.put('desk', 'in', END, 880);
    a.put('officeChair', 'out', END + deep('desk') + 150, 880 + 450);
  }
  a.endWindow(far - SIDE - 1500, 'largeWindow');
  // in a long room the bed is far from that window: one beside it as well
  if (u0 > LONG_BEDROOM) a.sideWindow(true, u0 - 2900);
}
const LONG_BEDROOM = 5200;
/** floor inside the door of a room, before things stand along the wall */
const PAST_DOOR = 950;

/** a bedroom one row wide: the bed at the end wall, then a closet and a desk along the same side */
function bedroom(a: Band, v: number, bed: FurnitureType, u0 = BAND) {
  const bottom = v + ROW - SIDE;
  const along = Math.max(FURNITURE_DEFS[bed].depthMm, 0);
  a.door(a.wall(u0, v, u0, v + ROW), 500);
  // beside a wide bed; a narrow one leaves only the place under the window for it, out of reach of the bed
  if (bed !== 'bedTwin') a.put('nightstand', 'in', END, v + SIDE);
  a.put(bed, 'in', END, bottom - FURNITURE_DEFS[bed].widthMm);
  let u = END + along + 20;
  a.put('closet', 'up', u, bottom - FURNITURE_DEFS.closet.widthMm);
  u += across('closet') + 20;
  if (u + across('desk') < u0 - IN) {
    a.put('desk', 'up', u, bottom - FURNITURE_DEFS.desk.widthMm);
    a.put('officeChair', 'down', u + 457, bottom - FURNITURE_DEFS.desk.widthMm - FURNITURE_DEFS.officeChair.depthMm);
  }
  a.endWindow(v + 640);
}

/** a tub or a shower across the end of a small bathroom, a basin on one side and a toilet on the other; from `u1` to `u2` */
function smallBath(a: Band, u1: number, u2: number, tub: boolean) {
  a.put(tub ? 'bathtub' : 'showerWalkIn', 'in', u1, SIDE);
  const past = u1 + (tub ? 762 : 914) + 20;
  a.put('vanity', 'down', Math.min(past, u2 - across('vanity')), SIDE);
  a.put('toilet', 'up', past + 125, ROW - IN - 762);
}

/** one row divided: a room on the hall side, and beyond it the bedroom's own bathroom or closet; the bedroom in the next row */
function bedroomAndMore(a: Band, k: Kit & { kit: 'bedroomAndMore' }) {
  const mid = BAND - 51 - INNER - 51;
  a.door(a.wall(BAND, 0, BAND, ROW), 1253, 762);
  a.wall(mid, 0, mid, ROW);
  // its door: past the shower and the toilet, or beside the closets
  a.close(ROW, BAND, k.outer === 'bath' ? 1700 : 2400);
  const [u1, u2] = [mid + IN, BAND - IN];
  if (k.inner === 'bath') smallBath(a, u1, u2, true);
  else if (k.inner === 'laundry') {
    a.put('washer', 'down', u1, SIDE);
    a.put('dryer', 'down', u1 + 711, SIDE);
    a.put('waterHeater', 'down', u1 + 1432, SIDE);
  } else {
    a.put('desk', 'in', u1, SIDE);
    a.put('officeChair', 'out', u1 + 900, SIDE + 450);
    a.put('bookshelf', 'down', u2 - across('bookshelf'), SIDE);
  }
  if (k.outer === 'bath') {
    a.put('showerWalkIn', 'in', END, SIDE);
    a.put('toilet', 'down', 1640, SIDE);
    a.put('vanity', 'out', mid - IN - 610, 1050);
  } else {
    a.put('closet', 'down', END, SIDE);
    a.put('dresser', 'up', END, ROW - IN - 518);
    a.put('closet', 'out', mid - IN - 610, SIDE);
  }
  bedroom(a, ROW, k.bed);
}

function theater(a: Band, rows: number) {
  const far = rows * ROW;
  a.door(a.wall(BAND, 0, BAND, far), 1500);
  a.put('theaterScreen', 'down', END + 750, SIDE);
  const seats = FURNITURE_DEFS.theaterSeats;
  for (let r = rows; r > 1; r--) {
    const v = r === rows ? far - SIDE - seats.depthMm : r * ROW - SIDE - seats.depthMm;
    a.put('armchair', 'up', END, v);
    a.put('theaterSeats', 'up', END + 924, v);
    a.put('armchair', 'up', END + 934 + seats.widthMm, v);
  }
}

/** a bathroom two rows wide to spend time in: sauna and shower side by side, a tub at the window, a place to rest */
function spa(a: Band) {
  const far = 2 * ROW;
  a.door(a.wall(BAND, 0, BAND, far), 1900);
  a.put('sauna', 'down', END, SIDE);
  a.put('showerLarge', 'down', END + 1524 + 60, SIDE);
  a.put('toilet', 'down', BAND - IN - 130 - 518, SIDE);
  a.put('tubFreestanding', 'in', END + 150, far - SIDE - 150 - across('tubFreestanding'));
  a.put('vanityDouble', 'up', 2000, far - SIDE - FURNITURE_DEFS.vanityDouble.depthMm);
  a.put('loveseat', 'up', 3740, far - SIDE - 914);
  a.endWindow(ROW * 1.5);
  a.sideWindow(true, 2762);
}

/** its wall towards the living room, from the outside of the end wall */
const LAUNDRY_BATH = 3580;
/** a bathroom with the laundry in it at the end of the living room's row */
function bathLaundryEnd(a: Band) {
  const u0 = LAUNDRY_BATH;
  a.door(a.wall(u0, 0, u0, ROW), 1253, 762);
  a.put('showerWalkIn', 'in', END, SIDE);
  a.put('toilet', 'down', 1640, SIDE);
  a.put('vanity', 'down', u0 - IN - across('vanity'), SIDE);
  a.put('washer', 'up', 1700, ROW - SIDE - 762);
  a.put('dryer', 'up', 2411, ROW - SIDE - 762);
}

/**
 * Two 40′ containers and two 20′ ones south of their west end, in an L: no hall at all. Kitchen, dining and living west,
 * a bedroom and a bathroom with the laundry at the east end; the main suite is the wing, entered from the living room.
 */
export function lHome(name: string, finishes: Finishes) {
  const h = new RowHome({ name, rows: 4, floors: [{ W: [], E: [] }], open: 2, finishes });
  const { b } = h;
  b.box(h.box(0, 0), 0, '40hc', 0, 0, 'Kitchen, dining, bath');
  b.box(h.box(0, 1), 0, '40hc', 0, ROW, 'Living, bedroom');
  const wing = -HALF + 6058 / 2;
  for (const r of [2, 3]) b.box(h.box(0, r), 0, '20hc', wing, r * ROW, 'Main suite');
  for (const r of [1, 2, 3]) b.join(h.box(0, r - 1), h.box(0, r));
  bathLaundryEnd(new Band(h, 0, 'E', 0, 1));
  bedroom(new Band(h, 0, 'E', 1, 1), 0, 'bedQueen');
  b.keepSteel(h.box(0, 0), h.box(0, 1), 'E', HALL_X);
  const w = new Band(h, 0, 'W', 2, 2);
  mainSuite(w, 6058, true);
  // from the living room into the suite, past its closets
  w.close(0, 6058, 5250, 864);
  b.kitchen(h.box(0, 0), 10, 'N', ['fridge', 'counterMedium', 'stove', 'sink', 'dishwasher']);
  b.dining(h.box(0, 0), 3600, 1960);
  const l = new Band(h, 0, 'W', 1, 1);
  l.put('tvStand', 'in', END, 457);
  l.put('coffeeTable', 'in', END + 1300, 610);
  l.put('loveseat', 'out', END + 2300, 457);
  b.opening(h.box(0, 0), 'N', 150, 'door');
  b.opening(h.box(0, 0), 'N', -4400, 'window');
  b.opening(h.box(0, 1), 'S', 2600, 'window');
  b.opening(h.box(0, 2), 'E', 1.5 * ROW + 1290, 'door');
  b.outdoor(b.lvl(0), 'deck', { minX: -38, maxX: 5000, minY: 1.5 * ROW, maxY: 1.5 * ROW + 3048 });
  b.outdoor(b.lvl(0), 'deck', { minX: -1500, maxX: 1300, minY: -ROW / 2 - 1829, maxY: -ROW / 2 });
  b.tag([0, 1, 2, 3].map((r) => h.box(0, r)), 'living', 'Home');
  b.finishAll(finishes);
  b.ground('grass');
  return b.d;
}

/** the bedrooms of the home without a hall, from the end wall to the middle of their inner wall */
const CORNER_ROOM = 4450;
/**
 * Four 40′ containers side by side without any hall (planned for a wheelchair): behind the living rooms a bedroom at
 * either end and one large bathroom with the laundry between them, each with its door in the living room. Beside each bed,
 * before the closet and in the middle of the bathroom there is a circle of five feet to turn in.
 */
export const openPlan = (name: string, finishes: Finishes): RowHomeSpec => ({
  name,
  rows: 4,
  open: 2,
  floors: [{ W: [], E: [] }],
  finishes,
  noBack: true,
  more: (h) => {
    const { b } = h;
    const far = 2 * ROW;
    for (const [end, bed] of [['W', 'bedKing'], ['E', 'bedQueen']] as const) {
      const a = new Band(h, 0, end, 2, 2);
      a.wall(CORNER_ROOM, 0, CORNER_ROOM, far);
      a.close(0, CORNER_ROOM, 3930, 914);
      const v = far - SIDE - 540 - FURNITURE_DEFS[bed].widthMm;
      a.put('nightstand', 'in', END, v + FURNITURE_DEFS[bed].widthMm + 10);
      a.put(bed, 'in', END, v);
      a.put('nightstand', 'in', END, v - 10 - FURNITURE_DEFS.nightstand.widthMm);
      a.put('closet', 'out', CORNER_ROOM - IN - deep('closet'), 1700);
      a.put('dresser', 'out', CORNER_ROOM - IN - deep('dresser'), 1700 + across('closet') + 20);
      a.endWindow(1000);
      // out to the deck without a step
      b.opening(h.box(0, 3), 'S', a.x(2950), 'door');
    }
    const bath = new Band(h, 0, 'W', 2, 2);
    const [w, e] = [CORNER_ROOM + IN, 2 * HALF - CORNER_ROOM - IN];
    const north = bath.wall(CORNER_ROOM, 0, 2 * HALF - CORNER_ROOM, 0);
    bath.door(north, HALF - CORNER_ROOM, 914);
    bath.put('showerLarge', 'in', w, far - SIDE - across('showerLarge'));
    bath.put('vanity', 'in', w, far - SIDE - across('showerLarge') - 100 - across('vanity'));
    // its middle 18 in from the wall beside it
    bath.put('toilet', 'out', e - across('toilet'), IN + 470 - deep('toilet') / 2);
    // at the outside wall: the dryer's duct crosses no beam
    let at = far - SIDE;
    for (const t of ['dryer', 'washer', 'waterHeater'] as const) {
      at -= FURNITURE_DEFS[t].widthMm + 10;
      bath.put(t, 'out', e - FURNITURE_DEFS[t].depthMm, at);
    }
    b.opening(h.box(0, 3), 'S', 0, 'window');
    const back = 3.5 * ROW;
    b.outdoor(b.lvl(0), 'deck', { minX: -4200, maxX: 4200, minY: back, maxY: back + 2440 });
    b.d.access = { level: 'wheelchair' };
  },
});

interface Closed {
  floor: number;
  row: number;
  end: End;
  u: number;
  steel: boolean;
}
export interface RowFloor {
  /** the first row that has a container on this floor */
  first?: number;
  W: readonly Kit[];
  E: readonly Kit[];
  /** a stair up from this floor: in the last row, along its north or south side */
  stair?: 'N' | 'S';
}
export interface RowHomeSpec {
  name: string;
  rows: number;
  floors: readonly RowFloor[];
  /** rows of the ground floor that are kitchen, dining and living */
  open: 1 | 2;
  finishes: Finishes;
  /** what stands behind the living rooms has its own ways out */
  noBack?: true;
  more?: (h: RowHome) => void;
}
const STAIR_LONG = 4000;

export class RowHome {
  readonly b: SampleBuilder;
  readonly closed: Closed[] = [];
  constructor(readonly spec: RowHomeSpec) {
    this.b = new SampleBuilder(spec.name, ['Ground', 'Upper', 'Third'].slice(0, spec.floors.length));
  }
  box(floor: number, row: number) {
    return `f${floor + 1}-r${row + 1}`;
  }
  has(floor: number, row: number) {
    const f = this.spec.floors[floor];
    return !!f && row >= (f.first ?? 0) && row < this.spec.rows;
  }
  outside(floor: number, row: number, side: 'N' | 'S') {
    return !this.has(floor, side === 'N' ? row - 1 : row + 1);
  }
}

const KIT_NAMES: Readonly<Partial<Record<Kit['kit'], string>>> = { suite: 'Main suite', bedroom: 'Bedroom', bedroomAndMore: 'Bedroom', theater: 'Home theater', spa: 'Spa bathroom', gym: 'Gym', bathLaundryEnd: 'Bathroom and laundry', };

export function rowHome(spec: RowHomeSpec) {
  const h = new RowHome(spec);
  const { b } = h;
  const last = spec.rows - 1;
  const at = (f: number, end: End) => {
    let next = Math.max(spec.floors[f]!.first ?? 0, f === 0 ? spec.open : 0);
    return spec.floors[f]![end].map((k) => {
      if (k.row !== undefined) return { k, row: k.row };
      next += rowsOf(k);
      return { k, row: next - rowsOf(k) };
    });
  };
  const placed = spec.floors.flatMap((_, f) => (['W', 'E'] as const).flatMap((end) => at(f, end).map((x) => ({ ...x, f, end }))));
  spec.floors.forEach((fl, f) => {
    for (let r = fl.first ?? 0; r <= last; r++) {
      const names = placed.filter((x) => x.f === f && r >= x.row && r < x.row + rowsOf(x.k)).flatMap((x) => KIT_NAMES[x.k.kit] ?? []);
      const label = f === 0 && r < spec.open ? (r === 0 ? 'Kitchen and living' : 'Dining and living') : [...new Set(names)].join(', ') || 'Landing';
      b.box(h.box(f, r), f, '40hc', 0, r * ROW, label);
      if (r > (fl.first ?? 0)) b.join(h.box(f, r - 1), h.box(f, r));
    }
  });
  for (const { k, row, f, end } of placed) {
    const a = new Band(h, f, end, row, rowsOf(k), 'flip' in k && k.flip);
    if (k.kit === 'sitting') {
      // a second sitting group at the end of a row, open to the hall
      a.put('tvStand', 'in', END, SIDE);
      a.put('coffeeTable', 'in', END + 1300, SIDE + 150);
      a.put('loveseat', 'out', END + 2300, SIDE);
      a.sideWindow(true, 1900);
      continue;
    }
    // the steel to the rows before and behind stays
    if (h.has(f, row - 1)) new Band(h, f, end, row, 1).close(0, k.kit === 'bathLaundryEnd' ? LAUNDRY_BATH : BAND);
    if (h.has(f, row + rowsOf(k))) new Band(h, f, end, row + rowsOf(k), 1).close(0, k.kit === 'bathLaundryEnd' ? LAUNDRY_BATH : BAND);
    if (k.kit === 'suite') mainSuite(a);
    else if (k.kit === 'bedroom') {
      const flipped = new Band(h, f, end, row, 1, h.outside(f, row, 'N') && !h.outside(f, row, 'S'));
      bedroom(flipped, 0, k.bed);
    } else if (k.kit === 'bedroomAndMore') bedroomAndMore(a, k);
    else if (k.kit === 'theater') theater(a, k.rows);
    else if (k.kit === 'spa') spa(a);
    else if (k.kit === 'gym') {
      a.door(a.wall(BAND, 0, BAND, 2 * ROW), 1500);
      a.endWindow(ROW / 2);
      a.endWindow(ROW * 1.5);
      // the floor stays free: a place for what is used on it, and a seat
      a.put('storageShelves', 'out', BAND - IN - deep('storageShelves'), 2 * ROW - SIDE - across('storageShelves'));
      a.put('loveseat', 'down', 3000, SIDE);
    } else if (k.kit === 'bathLaundryEnd') bathLaundryEnd(a);
  }
  // the steel between two rows is cut from the first place that is open to the last: it stays along the longer of two rooms
  for (let f = 0; f < spec.floors.length; f++)
    for (let r = (spec.floors[f]!.first ?? 0) + 1; r <= last; r++)
      for (const end of ['W', 'E'] as const) {
        const here = h.closed.filter((c) => c.floor === f && c.row === r && c.end === end);
        if (here.length && here.every((c) => c.steel)) b.keepSteel(h.box(f, r - 1), h.box(f, r), end, HALF - Math.max(...here.map((c) => c.u)));
      }
  livingRooms(h);
  spec.floors.forEach((fl, f) => {
    if (fl.stair) {
      const y = last * ROW - ROW / 2 + (fl.stair === 'N' ? SIDE : ROW - SIDE - 900);
      b.stair(b.lvl(f), true, fl.stair === 'N' ? { minX: 600, maxX: 600 + STAIR_LONG, minY: y, maxY: y + 900 } : { minX: -600 - STAIR_LONG, maxX: -600, minY: y, maxY: y + 900 }, fl.stair === 'N' ? 'E' : 'W');
    }
    // beside the stairs, and where they arrive
    const landing = new Band(h, f, 'E', last, 1);
    if (fl.stair || spec.floors[f - 1]?.stair) {
      landing.endWindow(ROW / 2);
      landing.sideWindow(true, 3500);
      for (const u of [1650, 2574]) landing.put('bookshelf', 'up', u, ROW - SIDE - 305);
    }
    const ids = Array.from({ length: spec.rows - (fl.first ?? 0) }, (_, i) => h.box(f, (fl.first ?? 0) + i));
    const use: SpaceUse = f === 0 ? 'living' : 'bedroom';
    b.tag(ids, use, spec.floors.length === 1 ? 'Home' : `${['Ground', 'Upper', 'Third'][f]} floor`);
  });
  spec.more?.(h);
  b.finishAll(spec.finishes);
  b.ground('grass');
  return b.d;
}

/** Kitchen west, dining in the middle, one sitting group east; the front door between, the garden door at the end of the hall. */
function livingRooms(h: RowHome) {
  const { b, spec } = h;
  const [one, two] = [h.box(0, 0), h.box(0, 1)];
  b.kitchen(one, 10, 'N');
  b.opening(one, 'N', 1350, 'door');
  b.opening(one, 'N', -3000, 'window');
  const a = new Band(h, 0, 'E', 0, spec.open);
  // a bathroom stands at the end of the second row: the sitting group in the first
  const cut = spec.floors[0]!.E.some((k) => k.row === 1);
  b.opening(one, 'N', cut ? 4300 : 4400, cut ? 'window' : 'largeWindow');
  if (cut) {
    b.livingEnd(one, 'E');
  } else if (spec.open === 2) {
    a.put('tvStand', 'in', END, ROW - across('tvStand') / 2);
    a.put('coffeeTable', 'in', END + 1450, ROW - across('coffeeTable') / 2);
    a.put('sofa', 'out', END + 2450, ROW - across('sofa') / 2);
    a.put('loveseat', 'up', END + 1000, 2 * ROW - SIDE - 914);
    a.put('armchair', 'in', END, 2 * ROW - SIDE - 914);
    a.endWindow(ROW / 2);
  } else b.livingEnd(one, 'E');
  if (spec.open === 2) {
    kitchenRow(b, two);
    b.dining(two, -1500 - b.room(two).minX, 579);
  }
  b.outdoor(b.lvl(0), 'deck', { minX: -480, maxX: 3180, minY: -ROW / 2 - 1829, maxY: -ROW / 2 });
  if (spec.noBack) return;
  const back = (spec.rows - 0.5) * ROW;
  b.opening(h.box(0, spec.rows - 1), 'S', 0, 'door');
  b.outdoor(b.lvl(0), 'deck', { minX: -2438, maxX: 2438, minY: back, maxY: back + 3048 });
}
