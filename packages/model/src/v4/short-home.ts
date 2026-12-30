/**
 * Six 20′ containers, three rows of two end to end: kitchen, living and dining in front, a main suite behind one end and
 * a second bedroom behind the other, a bathroom with the laundry beside it. Every door is in the living rooms: no hall.
 */
import { FURNITURE_DEFS } from './catalog.js';
import { Band, mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';
import { WIZARD_STYLES } from './wizard.js';

const ROW = 2438;
const LONG = 6058;
const END = 160;
const SIDE = 125;
/** the bathroom with the laundry, from the outside of the end wall */
const BATH = 2700;

function shortHome(): Design {
  const b = new SampleBuilder('Two-bedroom home of 20′ containers');
  const labels = { W: ['Kitchen', 'Main suite', 'Main suite, garden side'], E: ['Living room', 'Dining and bath', 'Bedroom'] } as const;
  for (const end of ['W', 'E'] as const) for (const row of [0, 1, 2]) b.box(`${end}${row}`, 0, '20hc', end === 'W' ? -LONG / 2 : LONG / 2, row * ROW, labels[end][row]);
  for (const [a, c] of [['W0', 'E0'], ['W0', 'W1'], ['W1', 'W2'], ['E0', 'E1'], ['E1', 'E2']] as const) b.join(a, c);
  const side = (end: 'W' | 'E', row: number, rows: number) =>
    new Band({ b, box: (_, r) => `${end}${r}`, outside: (_, r, s) => (r === 0 && s === 'N') || (r === 2 && s === 'S'), closed: [] }, 0, end, row, rows, false, LONG);

  const suite = side('W', 1, 2);
  mainSuite(suite, LONG, true);
  // from the kitchen's end into the suite, past its closets
  suite.door(suite.wall(0, 0, LONG, 0), 5250);

  const bath = side('E', 1, 1);
  bath.wall(0, 0, BATH, 0);
  bath.door(bath.wall(BATH, 0, BATH, ROW), 1253, 762);
  bath.put('shower', 'in', END, SIDE);
  bath.put('toilet', 'down', 1240, SIDE);
  bath.put('vanitySmall', 'down', 1950, SIDE);
  // out of the way from the door to the shower
  bath.put('washer', 'up', 1140, ROW - SIDE - 762);
  bath.put('dryer', 'up', 1851, ROW - SIDE - 762);
  const room = side('E', 2, 1);
  // past the table
  room.door(room.wall(0, 0, LONG, 0), 3140, 762);
  const bed = FURNITURE_DEFS.bedQueen;
  room.put('bedQueen', 'in', END, ROW - SIDE - bed.widthMm);
  room.put('nightstand', 'in', END, SIDE);
  room.put('dresser', 'up', 3350, ROW - SIDE - FURNITURE_DEFS.dresser.widthMm);
  room.put('closet', 'out', LONG - END - 610, 600);
  room.sideWindow(true, 2100, 'largeWindow');

  b.kitchen('W0', 10, 'N', ['fridge', 'counterMedium', 'stove', 'counterMedium', 'sink', 'dishwasher']);
  b.opening('W0', 'N', -1330, 'window');
  b.opening('E0', 'N', 1000, 'door');
  b.opening('E0', 'N', 4700, 'largeWindow');
  const living = side('E', 0, 1);
  living.put('tvStand', 'in', END, 500);
  living.put('coffeeTable', 'in', END + 1250, 650);
  // short enough to walk past
  living.put('loveseat', 'out', END + 2250, 250);
  b.diningAtWall('E1', 480, 'S');
  b.outdoor(b.lvl(0), 'deck', { minX: -600, maxX: 3000, minY: -ROW / 2 - 1829, maxY: -ROW / 2 });
  b.tag(['W0', 'E0', 'E1'], 'living', 'Kitchen, living and dining');
  b.tag(['W1', 'W2'], 'bedroom', 'Main suite');
  b.tag(['E2'], 'bedroom', 'Bedroom');
  b.finishAll(WIZARD_STYLES.natural.finishes);
  b.ground('grass');
  return b.d;
}

export const SHORT_HOME: SampleDesign = { id: 'short-container-home', name: 'Two-bedroom home of 20′ containers', description:
    'Six short high cubes, easier to bring to a tight lot, in pairs end to end: kitchen, living and dining, a main suite with its own bathroom, a second bedroom, and a bathroom with the laundry. No hall.', build: shortHome };
