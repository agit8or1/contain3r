/**
 * The three-storey home. In a file of its own: it takes its main suite from the kits of row-homes.ts, which are
 * themselves drawn with the builder of samples.ts, so samples.ts may not import them.
 */
import { BAND, Band, mainSuite } from './row-homes.js';
import { SampleBuilder, type SampleDesign } from './samples.js';
import type { Design } from './types.js';

const GAP = 10;

function threeStoreyTower(): Design {
  const b = new SampleBuilder('Three-storey home (six 40′ high cubes)', ['Ground', 'Upper', 'Third']);
  const g = b.lvl(0);
  const u = b.lvl(1);
  b.box('a', 0, '40hc', 0, 0, 'Kitchen and dining');
  b.box('b', 0, '40hc', 0, 2438, 'Living and guest room');
  b.box('c', 1, '40hc', 0, 0, 'Bath and bedroom');
  b.box('d', 1, '40hc', 0, 2438, 'Hall and bedroom');
  b.box('e', 2, '40hc', 0, 0, 'Lounge and main suite');
  b.box('f', 2, '40hc', 0, 2438, 'Lounge and main suite');
  b.join('a', 'b');
  b.join('c', 'd');
  b.join('e', 'f');
  b.opening('a', 'N', 2700, 'door');
  b.opening('a', 'N', -3000, 'window');
  b.opening('b', 'S', 1200, 'slidingDoor');
  b.opening('b', 'S', 4500, 'window');
  b.opening('b', 'W', 2438, 'window');
  b.opening('c', 'N', -5000, 'window');
  b.opening('c', 'N', 4500, 'window');
  b.opening('d', 'S', 4500, 'window');
  b.opening('d', 'S', -2000, 'window');
  b.opening('e', 'N', -2000, 'picWindow');
  b.opening('f', 'S', -2000, 'window');
  // ground: stair 1 in b rising west
  b.kitchen('a', GAP, 'N');
  b.dining('a', 6100, 579);
  b.bathroom('a', 3600, 'E', 'S');
  b.stair(g, true, { minX: -4000, maxX: 0, minY: 2640, maxY: 3540 }, 'W');
  b.furn('b', 'sofa', 90, GAP, GAP);
  b.furn('b', 'armchair', 0, 1452, GAP);
  b.bedroom('b', 2330, 'E', 'bedQueen', 'N', 'pocketDoor');
  // upper: stair 2 in c rising west; powder room, two bedrooms
  b.stair(u, true, { minX: -3500, maxX: 500, minY: -1102, maxY: -202 }, 'W');
  b.bathroom('c', -4340, 'W', 'S');
  b.bedroom('c', 2330, 'E', 'bedQueen', 'S', 'pocketDoor');
  b.bedroom('d', 2330, 'E', 'bedTwin');
  b.furn('c', 'bookshelf', 0, 7300, GAP);
  // the hall is a study and sitting room
  b.furn('d', 'sofa', 90, GAP, GAP);
  b.furn('d', 'desk', 90, 6300, [GAP]);
  b.furn('d', 'officeChair', 0, 6750, [GAP + 762 + 60]);
  // third: the main suite across both containers, away from the stairs, and a lounge
  mainSuite(new Band({ b, box: (_, row) => (row === 0 ? 'e' : 'f'), outside: () => true, closed: [] }, 2, 'E', 0, 2, true), BAND + 125);
  b.furn('f', 'sofa', 0, 2952, [GAP]);
  b.furn('f', 'tvStand', 0, 3250, GAP);
  b.furn('e', 'loveseat', 90, GAP, 350);
  b.furn('f', 'armchair', 0, 5252, [GAP]);
  b.furn('f', 'desk', 0, GAP, [GAP]);
  b.furn('f', 'officeChair', 0, 900, [700]);
  b.tag(['a', 'b'], 'living', 'Ground floor');
  b.tag(['c', 'd'], 'bedroom', 'Upper floor');
  b.tag(['e', 'f'], 'bedroom', 'Third floor');
  b.finishAll({
    exterior: { id: 'painted-steel', color: '#34495e' },
    floor: { id: 'laminate' },
    roof: { id: 'membrane' },
  });
  b.finish(['e', 'f'], { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } });
  b.ground('paving');
  return b.d;
}

export const THREE_STOREY: SampleDesign = {
  id: 'three-storey',
  name: 'Three-storey home',
  description: 'Six 40′ high cubes on three floors with two interior stairs: living and guest room, two bedrooms, main suite and lounge.',
  build: threeStoreyTower,
};
