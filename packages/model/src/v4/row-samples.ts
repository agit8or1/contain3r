/** Sample homes drawn with the kits of row-homes.ts. */
import { lHome, rowHome, type RowHomeSpec } from './row-homes.js';
import { WIZARD_STYLES } from './wizard.js';

const more = (inner: 'bath' | 'laundry' | 'study', outer: 'bath' | 'closet', bed: 'bedQueen' | 'bedTwin' = 'bedQueen') => ({ kit: 'bedroomAndMore', inner, outer, bed }) as const;

export const ROW_SAMPLES: Readonly<Record<string, RowHomeSpec>> = {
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
    name: 'Large residence (seven 40′ high cubes)',
    rows: 4,
    open: 2,
    floors: [
      { W: [more('bath', 'closet')], E: [{ kit: 'bedroom', bed: 'bedTwin' }], stair: 'N' },
      { first: 1, W: [{ kit: 'suite' }, { kit: 'bedroom', bed: 'bedTwin' }], E: [more('laundry', 'bath')] },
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
export const rowSample = (id: string) =>
  id === 'l-shaped' ? lHome('L-shaped home (two 40′ and two 20′ high cubes)', { exterior: { id: 'timber-cladding' }, floor: { id: 'hardwood' }, roof: { id: 'membrane' } }) : rowHome(ROW_SAMPLES[id]!);
