/** Sample homes drawn with the kits of row-homes.ts. */
import { lHome, openPlan, rowHome, type RowHomeSpec } from './row-homes.js';
import type { SampleDesign } from './samples.js';
import { WIZARD_STYLES } from './wizard.js';

const more = (inner: 'bath' | 'laundry' | 'study', outer: 'bath' | 'closet', bed: 'bedQueen' | 'bedTwin' = 'bedQueen') => ({ kit: 'bedroomAndMore', inner, outer, bed }) as const;

export const ROW_SAMPLES: Readonly<Record<string, RowHomeSpec>> = {
  'wheelchair-home': openPlan('Two-bedroom home planned for a wheelchair', WIZARD_STYLES.coastal.finishes),
  'kitchen-theater-six': {
    name: 'Chef’s kitchen and home theater (6 containers)',
    rows: 6,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }, more('bath', 'closet')], E: [{ kit: 'theater', rows: 2 }, more('laundry', 'bath')] }],
    finishes: WIZARD_STYLES.modern.finishes,
  },
  'kitchen-theater-seven': {
    name: 'Chef’s kitchen, large home theater and four bedrooms (7 containers)',
    rows: 7,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedTwin' }, more('bath', 'closet')], E: [{ kit: 'theater', rows: 3 }, more('laundry', 'bath')] }],
    finishes: WIZARD_STYLES.modern.finishes,
  },
  'spa-retreat': {
    name: 'Spa retreat',
    rows: 6,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }, more('bath', 'closet')], E: [{ kit: 'spa' }, more('laundry', 'bath')] }],
    finishes: WIZARD_STYLES.natural.finishes,
  },
  'great-room-spa': {
    name: 'Great-room home with a main suite (four joined 40′ high cubes)',
    rows: 4,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }], E: [more('laundry', 'bath')] }],
    finishes: { exterior: { id: 'painted-steel', color: '#2f3e46' }, floor: { id: 'hardwood' }, interiorWalls: { id: 'drywall-painted', color: '#f4f1ea' }, roof: { id: 'standing-seam', color: '#3f4238' } },
  },
  'three-bedroom': {
    name: 'Three-bedroom family home (four joined 40′ high cubes)',
    rows: 4,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }], E: [{ kit: 'bathLaundryEnd', row: 1 }, { kit: 'bedroom', bed: 'bedQueen' }, { kit: 'bedroom', bed: 'bedTwin' }] }],
    finishes: WIZARD_STYLES.modern.finishes,
  },
  'four-bedroom-ranch': {
    name: 'Four-bedroom single-storey home (five joined 40′ high cubes)',
    rows: 5,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedTwin' }], E: [{ kit: 'bathLaundryEnd', row: 1 }, { kit: 'bedroom', bed: 'bedQueen' }, more('study', 'closet')] }],
    finishes: WIZARD_STYLES.natural.finishes,
  },
  'gym-studio-four': {
    name: 'Three-bedroom home with a gym',
    rows: 5,
    open: 2,
    floors: [{ W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedQueen' }], E: [{ kit: 'bathLaundryEnd', row: 1 }, { kit: 'gym' }, { kit: 'bedroom', bed: 'bedTwin' }] }],
    // a seat and a shelf do not say what the room is for (its key: the containers of the floor and the walls around it)
    more: (h) => void (h.b.d.spaces['f1-r1+f1-r2+f1-r3+f1-r4+f1-r5#wall-24,wall-31,wall-37'] = { use: 'multi', name: 'Gym' }),
    finishes: WIZARD_STYLES.industrial.finishes,
  },
  'family-four-bedroom': {
    name: 'Two-storey family home (six 40′ high cubes)',
    rows: 3,
    open: 2,
    floors: [
      { W: [{ kit: 'bedroom', bed: 'bedQueen' }], E: [{ kit: 'bathLaundryEnd', row: 1 }], stair: 'N' },
      { W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedTwin' }], E: [more('bath', 'closet')] },
    ],
    finishes: WIZARD_STYLES.coastal.finishes,
  },
  'large-residence': {
    name: 'Large residence (six 40′ high cubes)',
    rows: 3,
    open: 2,
    floors: [
      { W: [{ kit: 'bedroom', bed: 'bedQueen' }], E: [{ kit: 'bathLaundryEnd', row: 1 }], stair: 'N' },
      { W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedTwin' }], E: [more('study', 'bath')] },
    ],
    finishes: WIZARD_STYLES.modern.finishes,
  },
  'entertainer-two-storey': {
    name: 'Entertainer’s two-storey home',
    rows: 5,
    open: 2,
    floors: [
      { W: [{ kit: 'theater', rows: 2 }, { kit: 'sitting' }], E: [more('bath', 'closet')], stair: 'N' },
      { first: 1, W: [{ kit: 'suite' }, more('laundry', 'bath')], E: [more('bath', 'closet'), { kit: 'bedroom', bed: 'bedTwin' }] },
    ],
    finishes: WIZARD_STYLES.industrial.finishes,
  },
};

const ABOUT: Readonly<Record<string, string>> = {
  'wheelchair-home': 'Four joined 40′ high cubes on one level, without a hall: kitchen, dining and living; a bedroom at either end, and between them a bathroom with a large level shower, the laundry and clear space to turn. Checks measures doors, turning circles and ways against planning values for a wheelchair and names what is still short: not a statement that an accessibility standard is met.',
  'kitchen-theater-six': 'Six joined 40′ high cubes: a chef’s kitchen with an island, stools and pantries open to dining and living; a home theater; a main suite with closets, a 6 × 4 ft shower and two basins; two more bedrooms, one with its own bathroom and one with a closet room; a hall bathroom and laundry.',
  'kitchen-theater-seven': 'Seven joined 40′ high cubes: a chef’s kitchen with an island, stools and pantries; a home theater three containers wide with two rows of seats; a main suite with a 6 × 4 ft shower and two basins; three more bedrooms, one with its own bathroom; a hall bathroom and laundry.',
  'spa-retreat': 'Six joined 40′ high cubes: a spa bathroom with a sauna, a large shower, a freestanding tub and a place to rest; a main suite with its own 6 × 4 ft shower and two basins; two more bedrooms, one with its own bathroom; kitchen with an island, dining and living.',
  'great-room-spa': 'Four joined 40′ high cubes: a great room two containers wide with a kitchen island; a main suite with a 6 × 4 ft shower and two basins; a second bedroom with its own bathroom; laundry.',
  'three-bedroom': 'Four joined 40′ high cubes: kitchen with an island, dining and living; a main suite with its own bathroom, two bedrooms with desks, a second bathroom with the laundry.',
  'four-bedroom-ranch': 'Five joined 40′ high cubes on one floor: a main suite, three more bedrooms, a study, two bathrooms, kitchen with an island, dining, living and laundry.',
  'gym-studio-four': 'Five joined 40′ high cubes with a large room for a gym, music or a workshop, a main suite with its own bathroom, two more bedrooms, a second bathroom and laundry.',
  'family-four-bedroom': 'Six 40′ high cubes on two floors: great room, a guest bedroom and a bathroom below; above, a main suite, two bedrooms, one with a closet room, and a bathroom.',
  'large-residence': 'Six 40′ high cubes on two floors: great room, a bedroom and a bathroom with the laundry below; above, a main suite, two bedrooms, one with its own bathroom, and a study.',
  'entertainer-two-storey': 'Nine 40′ high cubes: a large open kitchen and living room, a home theater, a second sitting room and a guest bedroom with a bathroom below; above, a main suite and three bedrooms, one with its own bathroom, a hall bathroom and laundry.',
};

export const ROW_SAMPLE_DESIGNS: readonly SampleDesign[] = [
  ...Object.entries(ROW_SAMPLES).map(([id, spec]) => ({ id, name: spec.name.replace(/ \((?:four|five|six|seven) (?:joined )?40′ high cubes\)$/, ''), description: ABOUT[id]!, build: () => rowHome(spec) })),
  {
    id: 'l-shaped',
    name: 'L-shaped home',
    description: 'Two 40′ and two 20′ high cubes in an L around a deck, without a hall: kitchen, dining and living; the main suite with its own bathroom is the wing; a second bedroom, and a bathroom with the laundry.',
    build: () => lHome('L-shaped home (two 40′ and two 20′ high cubes)', { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } }),
  },
];
