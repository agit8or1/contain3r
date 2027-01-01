/**
 * The pinwheel home drawn again after a review of its plans (owner, 2026-12-31): the same eight containers, courtyard and
 * rooms, with room to walk, sit and cook. Three ways to build it; the first drawing stays in the list as it is (pinwheel.ts).
 */
import type { FurnitureType, OpeningType } from './catalog.js';
import { presetDesign } from './insulation.js';
import { BED_TO, END, FAR, HALL_V, IN, LONG, ROW, SIDE, SUITE, Wing, boxes, pinwheelEight, west } from './pinwheel.js';
import { starterFoundation } from './foundation.js';
import { starterRoofing } from './roofing.js';
import { mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';
import { starterWeatherproofing } from './weatherproofing.js';

/** the theater, from the free end of the south wing: two rows with more than 3 ft between them and behind the second */
const THEATER = 6500;
const ROWS = [2560, 4510] as const;
/** from the free end of the north wing: the toilet for guests, wide enough to stand its toilet beside the door, and the pantry */
const GUEST = 9200;
const PANTRY = 10850;
/** openings between two containers end below the top rail: a strip of the wall stays over them */
const HEAD_MM = 2440;
/** the wall between the kitchen and the entry hall, from the free end of the north wing */
const FOYER = 6380;

type Way = 'usable' | 'steel' | 'energy' | 'rooms';
const NAMES: Readonly<Record<Way, string>> = {
  usable: 'Pinwheel courtyard home A: easier to live in',
  steel: 'Pinwheel courtyard home B: less steel cut',
  energy: 'Pinwheel courtyard home C: laid out for less energy and upkeep',
  rooms: 'Pinwheel courtyard home F: entry hall, gallery and a theater of its own',
};

/** a wing whose bedroom has a window large enough for the size of the room */
class BrightWing extends Wing {
  override sideWindow(far: boolean, u: number, type: OpeningType = 'largeWindow') {
    super.sideWindow(far, u, type);
  }
  /** the armchair beside the window, not before it */
  override put(type: FurnitureType, front: Parameters<Wing['put']>[1], u: number, v: number) {
    super.put(type, front, u, type === 'armchair' ? v - 1000 : v);
  }
}

/** the suite with a second closet in place of the armchair */
class ClosetWing extends BrightWing {
  override put(type: FurnitureType, front: Parameters<Wing['put']>[1], u: number, v: number) {
    if (type === 'armchair') super.put('closet', 'in', END, FAR - SIDE - 1524);
    else super.put(type, front, u, v);
  }
}

function pinwheelAgain(way: Way): Design {
  const steel = way === 'steel';
  const rooms = way === 'rooms';
  const plain = way === 'energy' || rooms;
  const b = new SampleBuilder(NAMES[way]);
  boxes(b, 0, ['Kitchen and dining', 'Living room and main suite', 'Theater and study', 'Bedrooms'], !steel);
  b.outdoor(b.lvl(0), 'patio', { minX: -3658, maxX: 3658, minY: -3658, maxY: 3658 });
  const n = new Wing(b, 0);
  const e = new Wing(b, 1);
  const s = new Wing(b, 2);
  if (steel) {
    // one opening in each wing, as long as its open rooms and no longer; round the small rooms the containers keep their walls
    between(b, n, 'n', END - 35, GUEST - IN);
    between(b, e, 'e', END - 35, LONG - END + 35);
    between(b, s, 's', END - 35, LONG - END + 35);
    const w = new Wing(b, 3);
    between(b, w, 'w', END - 35, BED_TO - IN);
    through(b, w, 'w', BED_TO + 1500, 762);
    // from wing to wing: as wide as one walks there, and a door to the study
    b.join('nb', 'eb', { offsetMm: 60, widthMm: 2318, sillMm: 0, headMm: HEAD_MM });
    b.join('wb', 'nb', { offsetMm: ROW - 1310, widthMm: 1250, sillMm: 0, headMm: HEAD_MM });
    b.opening('wb', 'E', 4266, 'door', 762);
  }

  // north: refrigerator, sink and stove close together with a counter after each, the front door past the end of the run
  b.opening('na', 'N', (rooms ? 7040 : 6950) - 8534, 'door');
  b.opening('na', 'N', 2120 - 8534, 'window');
  b.opening('nb', 'S', 300, 'slidingDoor');
  b.kitchen('na', 10, 'N', ['fridge', 'counterSmall', 'sink', 'dishwasher', 'counterMedium', 'stove', 'counterMedium']);
  n.put('island', 'up', 1700, 2080);
  for (const k of [0, 1, 2]) n.put('barStool', 'up', 1800 + 550 * k, 3020);
  // the table where one can walk behind every chair
  b.dining('nb', 5900, -120);
  n.wall(PANTRY, 0, PANTRY, ROW);
  n.wall(GUEST, 0, GUEST, ROW);
  // the toilet beside the door, not across from it
  if (steel) {
    through(b, n, 'n', GUEST + 1180, 711);
    through(b, n, 'n', PANTRY + 650, 711);
  } else {
    const shut = n.wall(GUEST, ROW, LONG, ROW);
    n.door(shut, 1180, 711, 'pocketDoor');
    n.door(shut, PANTRY - GUEST + 650, 711, 'door');
  }
  n.put('toilet', 'in', GUEST + IN, 1400);
  n.put('vanitySmall', 'in', GUEST + IN, 400);
  n.put('storageShelves', 'out', LONG - END - 460, SIDE);
  // one comes into a hall, not into the kitchen: a wall at the end of the counters hides them from the door
  if (rooms) n.wall(FOYER, 0, FOYER, 1500);
  // coats beside the front door
  n.put('closet', 'down', 7540, SIDE);
  // the bins past the pantry, away from the door
  n.put('trashBins', 'in', END, 3000);

  // east: the living room, and past it the main suite
  e.put('tvStand', 'in', END, 1700);
  e.put('coffeeTable', 'in', END + 1350, 1900);
  e.put('sofa', 'out', END + 2450, 1400);
  e.put('armchair', 'down', END + 620, SIDE);
  e.put('bookshelf', 'down', 4300, SIDE);
  e.put('armchair', 'down', 5350, SIDE);
  e.open('up', 2950, way === 'usable' ? 'picWindow' : 'largeWindow');
  e.open('down', 5900, 'window');
  mainSuite(new (rooms ? ClosetWing : BrightWing)(b, 1, true, 'door'), SUITE);

  west(b, 0, steel, true);
  // what has no other place: shelves across from the washer
  if (rooms) new Wing(b, 3).put('storageShelves', 'in', BED_TO + IN, 2100);

  // south: the desks have the window at their side; the theater behind them
  // a leaf where the gallery meets that wall: a pocket would leave nothing to fasten it to
  s.door(s.wall(THEATER, 0, THEATER, FAR), FAR - 620, 864, rooms ? 'door' : 'pocketDoor');
  // a gallery along the courtyard leads to the theater, and the study has a door of its own
  if (rooms) s.door(s.wall(THEATER, HALL_V, LONG, HALL_V), 3600);
  s.put('theaterScreen', 'in', END, 480);
  for (const u of ROWS) {
    s.put('theaterSeats', 'out', u, SIDE);
    s.put('armchair', 'out', u, SIDE + 2448);
  }
  for (const v of [150, 1700]) {
    s.put('desk', 'in', THEATER + IN, v);
    s.put('officeChair', 'out', THEATER + IN + 850, v + 457);
  }
  s.put('bookshelf', 'down', rooms ? 9900 : 10200, SIDE);
  s.put('loveseat', 'out', LONG - END - 914, 900);
  s.open('up', 7300, 'largeWindow');
  s.open('down', 8800, 'slidingDoor');

  b.tag(['na', 'nb'], 'living', 'Kitchen and dining');
  b.tag(['ea', 'eb'], 'living', 'Living room and main suite');
  b.tag(['sa', 'sb'], 'living', 'Study and theater');
  b.tag(['wa', 'wb'], 'bedroom', 'Bedrooms');
  b.finishAll({
    exterior: plain ? { id: 'fibre-cement', color: '#d9d5c7' } : { id: 'painted-steel', color: '#3c4a3e' },
    floor: { id: plain ? 'laminate' : 'hardwood' },
    roof: plain ? { id: 'standing-seam', color: '#d7d9d6' } : { id: 'membrane' },
  });
  b.ground('grass');
  const d = b.d;
  // what the first drawing left open and the program can work with: a starting point for the people who decide it
  d.insulation = presetDesign('A');
  d.roofing = plain ? { ...starterRoofing(), system: 'standing-seam', config: 'shed', pitchIn12: 1, overhangIn: 18 } : { ...starterRoofing(), pitchIn12: 0.25 };
  d.weatherproofing = { ...starterWeatherproofing(), drainage: { roof: true, courtyards: true } };
  d.foundation = { ...starterFoundation(), shareCorners: true, moisture: { groundCover: true } };
  return d;
}

/** One opening through the two steel walls between the containers of a wing, `from` its free end `to` there, up to HEAD_MM. */
function between(b: SampleBuilder, w: Wing, k: string, from: number, to: number) {
  const [x0, y0] = w.at(0, ROW);
  const [x1, y1] = w.at(LONG, ROW);
  const along = (u: number) => { const [x, y] = w.at(u, ROW); return y0 === y1 ? x - Math.min(x0, x1) : y - Math.min(y0, y1); };
  const [p, q] = [along(from), along(to)];
  b.join(`${k}a`, `${k}b`, { offsetMm: Math.min(p, q), widthMm: Math.abs(q - p), sillMm: 0, headMm: HEAD_MM });
}
/** A door through both walls between the containers of a wing: one opening in a shared wall cuts both. */
function through(b: SampleBuilder, w: Wing, k: string, u: number, width: number) {
  const [x, y] = w.at(u, ROW);
  const side = w.side('down');
  b.opening(`${k}a`, side, side === 'N' || side === 'S' ? x : y, 'door', width);
}

const SAME = 'The eight containers, courtyard and rooms of the pinwheel home, drawn again: over 3 ft between the rows of the theater, room behind every dining chair, a short way from refrigerator to sink to stove, coats by the front door, a guest toilet out of sight, desks with the window at their side and a larger window in the main bedroom.';
export const PINWHEEL_VARIANTS: readonly SampleDesign[] = [
  { id: 'pinwheel-eight-corrected', name: 'Pinwheel courtyard home, corrected', description: 'The first drawing of the pinwheel home with only what its review found put right: the same eight containers, courtyard, rooms and cuts between them. The rows of the theater, the dining table, the order of the kitchen, the desks, the guest toilet and one door stand better.', build: () => pinwheelEight(true) },
  { id: 'pinwheel-eight-a', name: NAMES.usable, description: SAME, build: () => pinwheelAgain('usable') },
  { id: 'pinwheel-eight-b', name: NAMES.steel, description: `${SAME} The containers keep their walls round the guest toilet, pantry and laundry and at both ends of the hall, and a strip of steel over every wide opening.`, build: () => pinwheelAgain('steel') },
  { id: 'pinwheel-eight-c', name: NAMES.energy, description: `${SAME} With less glass in the outside walls, a sloped metal roof that reaches past the walls, and siding that needs no paint for rust.`, build: () => pinwheelAgain('energy') },
  { id: 'pinwheel-eight-f', name: NAMES.rooms, description: 'Home C with its rooms put right: an entry hall that hides the kitchen from the front door, a gallery along the courtyard so that nobody walks through the study to the theater, and a study with a door to close.', build: () => pinwheelAgain('rooms') },
];
