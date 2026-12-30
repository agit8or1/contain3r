/**
 * The courtyard homes of six and of ten containers: six round a 24 × 40 ft courtyard, and in the larger one two and two more over the north and the south
 * wing. Drawn anew (owner request 2026-12-29): bedrooms over the whole depth of a wing's end, what they share between
 * them beside the stair, and a main suite.
 */
import { FURNITURE_DEFS, type FurnitureType } from './catalog.js';
import { Band, endBedroom, mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';
import { facing } from './wizard-rooms.js';

const ROW = 2438;
const HALF = 6096;
/** the outside of the north and south wings; the same wings' walls at the courtyard are at HALF */
const FAR = HALF + 2 * ROW;
const MID = HALF + ROW;
const END = 125;
/** the same at an end wall, clear of the usual finishes */
const LINED = 160;
const IN = 61;
/** from the outside of the end wall: a bedroom, the longer one over the main suite, and the one past the south stair */
const ROOM = 3650;
const LONG_ROOM = 4446;
const SHORT_ROOM = 3016;
const SUITE = 5416;
/** where the hall upstairs meets the bedrooms, from the wall at the courtyard */
const DOOR_AT = 1714;

/** its wide door is a leaf: the pipes of the basins are in the wall a pocket would need */
class Leaves extends Band {
  override door(wall: string, at: number, width = 864) {
    super.door(wall, at, width, width === 864 ? 'door' : 'pocketDoor');
  }
}

const deep = (t: FurnitureType) => Math.min(FURNITURE_DEFS[t].widthMm, FURNITURE_DEFS[t].depthMm);
function pieces(b: SampleBuilder) {
  /** a piece with its north-west corner at `x`, `y`, its front to `to` */
  const put = (level: string, type: FurnitureType, to: 'N' | 'E' | 'S' | 'W', x: number, y: number) => {
    const rot = facing(type, to);
    const s = SampleBuilder.furnSize(type, rot);
    b.add({ id: b.next(type), levelId: level, kind: 'furniture', type, cx: Math.round(x + s.x / 2), cy: Math.round(y + s.y / 2), rot });
  };
  const host = {
    b,
    box: (floor: number, row: number) => `${row < 0 ? 'n' : 's'}${floor ? 'u' : ''}${Math.abs(row) === 4 ? 1 : 2}`,
    outside: (floor: number, row: number, side: 'N' | 'S') => (row === -4 ? side === 'N' : row === 4 ? side === 'S' : floor === 1),
    closed: [],
  };
  return { put, host };
}

/** kitchen with an island, dining and living */
function northWing(b: SampleBuilder) {
  const g = b.lvl(0);
  const { put } = pieces(b);
  // north: kitchen with an island, the table before the stair, the living room by the garden door
  b.opening('n1', 'N', 550, 'door');
  b.opening('n1', 'N', -1450, 'window');
  b.opening('n1', 'N', 4650, 'largeWindow');
  b.opening('n2', 'E', -7315, 'window');
  b.opening('n2', 'S', 2550, 'slidingDoor');
  b.kitchen('n1', 10, 'N', ['fridge', 'counterMedium', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  put(g, 'island', 'N', -5400, -FAR + 1800);
  for (const k of [0, 1, 2]) put(g, 'barStool', 'N', -5300 + 550 * k, -FAR + 2740);
  b.dining('n1', 3600, 1860);
  put(g, 'tvStand', 'W', HALF - LINED - deep('tvStand'), -10350);
  put(g, 'coffeeTable', 'W', 4300, -10200);
  put(g, 'sofa', 'E', 2700, -10400);
  put(g, 'armchair', 'N', 4100, -8300);
}

/** a bathroom and a bedroom; before them a study, or the laundry and pantry */
function westWing(b: SampleBuilder, study: boolean) {
  const g = b.lvl(0);
  const { put } = pieces(b);
  // west: a place to read and work, a bathroom beside the way to the guest room
  b.opening('w', 'E', -4900, 'slidingDoor');
  if (study) b.opening('w', 'W', -4500, 'window');
  if (study) {
    put(g, 'bookshelf', 'E', -HALF + END, -5900);
    // against the bathroom's wall: the way past to the guest room stays free
    put(g, 'desk', 'N', -HALF + END, -2900 - IN - deep('desk'));
    put(g, 'officeChair', 'S', -HALF + END + 400, -2900 - IN - deep('desk') - 15 - FURNITURE_DEFS.officeChair.depthMm);
  } else {
    // laundry and food beside the kitchen, all at the outside wall
    let y = -5900;
    for (const t of ['pantry', 'washer', 'dryer'] as const) {
      put(g, t, 'E', -HALF + END, y);
      y += FURNITURE_DEFS[t].widthMm + 10;
    }
  }
  const [bathN, bathS, bathX] = [-2900, 300, -4600];
  b.wall(g, -HALF, bathN, bathX, bathN);
  const wet = b.wall(g, bathX, bathN, bathX, bathS);
  b.wallDoor(wet, 2680, 'N', 711, 'pocketDoor');
  const room = b.wall(g, -HALF, bathS, -HALF + ROW, bathS);
  b.wallDoor(room, 1960, 'S', 762);
  put(g, 'shower', 'S', -HALF + END, bathN + IN);
  put(g, 'toilet', 'E', -HALF + END, bathN + 1680);
  put(g, 'vanitySmall', 'E', -HALF + END, bathN + 2480);
  b.opening('w', 'W', 1000, 'window');
  put(g, 'dresser', 'E', -HALF + END, 1750);
  put(g, 'closet', 'W', -HALF + ROW - END - 610, 1750);
  put(g, 'nightstand', 'N', -HALF + END, HALF - LINED - deep('nightstand'));
  put(g, 'bedQueen', 'N', -HALF + END + FURNITURE_DEFS.nightstand.widthMm + 60, HALF - LINED - FURNITURE_DEFS.bedQueen.depthMm);
}

function gallery(b: SampleBuilder) {
  const g = b.lvl(0);
  const { put } = pieces(b);
  // east: a gallery along the courtyard with desks, books and a seat
  b.opening('e', 'W', 0, 'slidingDoor');
  for (const y of [-4400, 3300]) b.opening('e', 'E', y, 'window');
  for (const y of [-5100, 2600]) {
    put(g, 'desk', 'W', HALF - END - deep('desk'), y);
    put(g, 'officeChair', 'E', HALF - END - deep('desk') - 15 - FURNITURE_DEFS.officeChair.depthMm, y + 350);
  }
  for (const y of [-3300, -2350, 1500]) put(g, 'bookshelf', 'W', HALF - END - deep('bookshelf'), y);
  put(g, 'loveseat', 'W', HALF - END - FURNITURE_DEFS.loveseat.depthMm, -900);
}

/** The six boxes round the courtyard alone: three bedrooms, two baths. */
function courtyardSix(): Design {
  const b = new SampleBuilder('Courtyard home (six 40′ high cubes)');
  b.box('n1', 0, '40hc', 0, -9753, 'Kitchen and living');
  b.box('n2', 0, '40hc', 0, -7315, 'Dining and living');
  b.boxNS('w', 0, '40hc', -4877, 0, 'Guest room, bath and laundry');
  b.boxNS('e', 0, '40hc', 4877, 0, 'Study gallery');
  b.box('s2', 0, '40hc', 0, 7315, 'Main suite, bedroom and family room');
  b.box('s1', 0, '40hc', 0, 9753, 'Main suite, bedroom and family room, garden side');
  for (const [a, c] of [['n1', 'n2'], ['n2', 'w'], ['n2', 'e'], ['s1', 's2'], ['e', 's2']] as const) b.join(a, c);
  const g = b.lvl(0);
  b.outdoor(g, 'deck', { minX: -3658, maxX: 3658, minY: -6096, maxY: 6096 });
  const { put, host } = pieces(b);
  northWing(b);
  westWing(b, false);
  gallery(b);

  // south: the family room where the gallery arrives, a bedroom, and the main suite at the end of the hall
  mainSuite(new ClearWindow(host, 0, 'W', 3, 2), SUITE, false, 640);
  const [x0, x1, y0] = [-HALF + SUITE, 2900, HALF + 1330];
  b.wallDoor(b.wall(g, x0, y0, x1, y0), 3000, 'S', 864);
  b.wall(g, x1, y0, x1, FAR);
  let y = FAR - END;
  for (const t of ['nightstand', 'bedQueen', 'nightstand'] as const) {
    y -= FURNITURE_DEFS[t].widthMm;
    put(g, t, 'E', x0 + IN, y);
    y -= 10;
  }
  put(g, 'closet', 'W', x1 - IN - deep('closet'), 9250);
  b.opening('s1', 'S', 900, 'window');
  b.opening('s2', 'N', 600, 'largeWindow');
  put(g, 'tvStand', 'E', x1 + IN, 8500);
  put(g, 'coffeeTable', 'E', 4000, 8650);
  put(g, 'sofa', 'W', HALF - LINED - FURNITURE_DEFS.sofa.depthMm, 8180);
  b.opening('s1', 'S', 4700, 'largeWindow');

  b.tag(['n1', 'n2', 'e'], 'living', 'Kitchen, dining and living');
  b.tag(['s1', 's2'], 'bedroom', 'Main suite, bedroom and family room');
  b.tag(['w'], 'bedroom', 'Guest room');
  b.finishAll({ exterior: { id: 'stucco', color: '#efe6d8' }, floor: { id: 'tile-porcelain' }, roof: { id: 'membrane' } });
  b.finish(['w', 'e'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('grass');
  return b.d;
}

/** the dresser stands at the garden wall in place of a chair: the windows are at the end, and the way from the door stays free */
class ClearWindow extends Band {
  override put(type: FurnitureType, front: 'up' | 'down' | 'in' | 'out', u: number, v: number) {
    if (type === 'dresser') super.put(type, 'up', 200, 2 * ROW - LINED - deep('dresser'));
    else if (type !== 'armchair') super.put(type, front, u, v);
  }
  /** no second window: the dresser is there */
  override sideWindow() {}
}

function courtyardTen(): Design {
  const b = new SampleBuilder('Two-storey courtyard home (ten 40′ high cubes)', ['Ground', 'Upper']);
  b.box('n1', 0, '40hc', 0, -9753, 'Kitchen and living');
  b.box('n2', 0, '40hc', 0, -7315, 'Dining and living');
  b.boxNS('w', 0, '40hc', -4877, 0, 'Guest room and study');
  b.boxNS('e', 0, '40hc', 4877, 0, 'Study gallery');
  b.box('s2', 0, '40hc', 0, 7315, 'Family room and main suite');
  b.box('s1', 0, '40hc', 0, 9753, 'Family room and main suite, garden side');
  b.box('nu1', 1, '40hc', 0, -9753, 'Upper north: bedrooms');
  b.box('nu2', 1, '40hc', 0, -7315, 'Upper north: bedrooms and stair');
  b.box('su2', 1, '40hc', 0, 7315, 'Upper south: bedrooms and stair');
  b.box('su1', 1, '40hc', 0, 9753, 'Upper south: bedrooms');
  for (const [a, c] of [['n1', 'n2'], ['n2', 'w'], ['n2', 'e'], ['s1', 's2'], ['e', 's2'], ['nu1', 'nu2'], ['su1', 'su2']] as const) b.join(a, c);
  const [g, u] = [b.lvl(0), b.lvl(1)];
  b.outdoor(g, 'deck', { minX: -3658, maxX: 3658, minY: -6096, maxY: 6096 });
  const { put, host } = pieces(b);

  // the stairs, along the walls at the courtyard: north from the dining room, south from the family room
  b.stair(g, true, { minX: -2300, maxX: 1358, minY: -HALF - END - 914, maxY: -HALF - END }, 'E');
  b.stair(g, true, { minX: -620, maxX: 3038, minY: HALF + END, maxY: HALF + END + 914 }, 'W');

  northWing(b);
  westWing(b, true);
  gallery(b);

  // south: the family room, and the main suite
  mainSuite(new Leaves(host, 0, 'W', 3, 2, true), SUITE);
  put(g, 'tvStand', 'N', 1300, FAR - END - deep('tvStand'));
  put(g, 'coffeeTable', 'N', 1500, 9550);
  put(g, 'sofa', 'S', 1000, 8330);
  put(g, 'armchair', 'W', 4000, 8900);
  put(g, 'bookshelf', 'W', HALF - LINED - deep('bookshelf'), 7200);
  b.opening('s1', 'S', 4400, 'largeWindow');
  b.opening('s1', 'E', 9753, 'window');

  // upstairs, north: a bedroom across either end, a bathroom and a lounge between them
  const north = (end: 'W' | 'E') => new Band(host, 1, end, -4, 2, true);
  endBedroom(north('W'), ROOM, ['bedQueen'], DOOR_AT);
  endBedroom(north('E'), ROOM, ['bedQueen'], DOOR_AT);
  bath(-HALF + ROOM, -1);
  put(u, 'loveseat', 'S', 500, -FAR + END);
  put(u, 'bookshelf', 'W', HALF - ROOM - IN - deep('bookshelf'), -10500);
  b.opening('nu1', 'N', 1300, 'window');
  b.opening('nu2', 'S', 0, 'largeWindow');

  // upstairs, south: a king bedroom, one past the stair, a bathroom and the laundry between them
  endBedroom(new Band(host, 1, 'W', 3, 2), LONG_ROOM, ['bedKing'], DOOR_AT);
  bath(-HALF + LONG_ROOM, 1);
  const laundryX = -HALF + LONG_ROOM + BATH;
  b.wallDoor(b.wall(u, laundryX, MID, HALF - SHORT_ROOM, MID), 1300, 'S', 762, 'pocketDoor');
  for (const [k, t] of (['dryer', 'washer', 'waterHeater'] as const).entries()) put(u, t, 'N', laundryX + IN + 720 * k, FAR - END - FURNITURE_DEFS[t].depthMm);
  b.opening('su2', 'N', 1200, 'largeWindow');
  const x = HALF - SHORT_ROOM;
  b.wallDoor(b.wall(u, x, HALF, x, FAR), DOOR_AT, 'N', 864);
  let y = FAR - END;
  for (const t of ['nightstand', 'bedQueen', 'nightstand'] as const) {
    y -= FURNITURE_DEFS[t].widthMm;
    put(u, t, 'W', HALF - END - 35 - FURNITURE_DEFS[t].depthMm, y);
    y -= 10;
  }
  put(u, 'closet', 'S', HALF - END - 1524 - 35, HALF + END);
  b.opening('su2', 'E', 7600, 'window');

  /** a bathroom between the hall upstairs and the outside wall, from `x0` eastwards; `s`: -1 north, 1 south */
  function bath(x0: number, s: -1 | 1) {
    const x1 = x0 + BATH;
    const hall = b.wall(u, x0, s * MID, x1, s * MID);
    b.wall(u, x1, s * MID, x1, s * FAR);
    b.wallDoor(hall, 1230, s < 0 ? 'N' : 'S', 762, 'pocketDoor');
    const to = s < 0 ? 'S' : 'N';
    const at = (d: number) => (s < 0 ? -FAR + END : FAR - END - d);
    put(u, 'bathtub', 'E', x0 + IN, at(1524));
    put(u, 'toilet', to, x0 + IN + 762 + 200, at(FURNITURE_DEFS.toilet.depthMm));
    // past the toilet, so that one stands before it
    put(u, 'vanity', 'W', x1 - IN - deep('vanity'), at(1219) - s * 900);
  }

  b.tag(['n1', 'n2', 'e'], 'living', 'Kitchen, dining and living');
  b.tag(['s1', 's2'], 'living', 'Family room and main suite');
  b.tag(['w'], 'bedroom', 'Guest room');
  b.tag(['nu1', 'nu2'], 'bedroom', 'Upper north');
  b.tag(['su1', 'su2'], 'bedroom', 'Upper south');
  b.finishAll({ exterior: { id: 'fibre-cement', color: '#d9d3c7' }, floor: { id: 'vinyl-plank' }, roof: { id: 'membrane' } });
  b.finish(['w', 'e'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.finish(['nu1', 'su1'], { floor: { id: 'carpet' } });
  b.ground('grass');
  return b.d;
}
/** a bathroom upstairs, between the middles of its walls */
const BATH = 2420;

export const COURTYARD_TEN: SampleDesign = { id: 'courtyard-ten', name: 'Two-storey courtyard home (10 containers)', description:
    'Ten 40′ high cubes: six round a 24 × 40 ft courtyard and four upstairs over the north and south wings (about 3,200 sf), reached by two interior stairs: a main suite, a guest room and four bedrooms upstairs, four baths, a kitchen with an island, a family room, a study gallery along the courtyard, an office and a lounge.', build: courtyardTen };

export const COURTYARD_SIX: SampleDesign = { id: 'courtyard-six', name: 'Courtyard home (6 containers)', description:
    'Six 40′ high cubes (about 1,900 sf) round a 24 × 40 ft courtyard deck: kitchen with an island, dining and living to the north, a guest room, bath and laundry to the west, a study gallery to the east, and the main suite, a bedroom and the family room to the south.', build: courtyardSix };
