/**
 * Legacy (v2/v3 file format) element catalog — geometry and display only.
 *
 * Dimensions are those of the original Oasis Container Home Studio and are kept
 * unchanged so existing designs keep their layout. NOTE: container lengths are
 * nominal (a 20' box is modelled as 20.0 ft; the ISO 668 external length is
 * 19'-10½"). ISO-accurate parametric specs arrive in ROADMAP Phase 2.
 *
 * Prices are deliberately NOT here: see allowances.ts.
 */

export interface ContainerSpec {
  label: string;
  lengthFt: number;
  widthFt: number;
  heightFt: number;
}
export interface OpeningSpec {
  label: string;
  widthFt: number;
  heightFt: number;
  sillFt: number;
  color: string;
  kind: 'door' | 'window';
}
export interface WallSpec {
  label: string;
  thicknessFt: number;
  color: string;
}
export interface FurnSpec {
  label: string;
  widthFt: number;
  lengthFt: number;
  heightFt: number;
  color: string;
  cat: 'bedroom' | 'living' | 'kitchen' | 'dining' | 'bath' | 'office' | 'utility';
}
export interface OutdoorSpec {
  label: string;
  widthFt: number;
  lengthFt: number;
  heightFt: number;
  color: string;
  kind: 'deck' | 'stairs' | 'roof';
  /** how the placeholder allowance is measured */
  unit: 'sf' | 'ea';
}

export const CONTAINERS = {
  '20std': { label: "20' Standard", lengthFt: 20, widthFt: 8, heightFt: 8.5 },
  '20hc': { label: "20' High Cube", lengthFt: 20, widthFt: 8, heightFt: 9.5 },
  '40std': { label: "40' Standard", lengthFt: 40, widthFt: 8, heightFt: 8.5 },
  '40hc': { label: "40' High Cube", lengthFt: 40, widthFt: 8, heightFt: 9.5 },
} as const satisfies Record<string, ContainerSpec>;

/** Door height is 6'-8" (80 in). The original stored 6.8 ft (6'-9.6"), a decimal/inch mix-up. */
const DOOR_H = 80 / 12;

export const OPENINGS = {
  door: {
    label: 'Door',
    widthFt: 3,
    heightFt: DOOR_H,
    sillFt: 0,
    color: '#f59e0b',
    kind: 'door',
  },
  doubleDoor: {
    label: 'Double Door',
    widthFt: 6,
    heightFt: DOOR_H,
    sillFt: 0,
    color: '#f59e0b',
    kind: 'door',
  },
  slidingDoor: {
    label: 'Sliding Door',
    widthFt: 6,
    heightFt: DOOR_H,
    sillFt: 0,
    color: '#f59e0b',
    kind: 'door',
  },
  window: {
    label: 'Window',
    widthFt: 3,
    heightFt: 4,
    sillFt: 3,
    color: '#06b6d4',
    kind: 'window',
  },
  largeWindow: {
    label: 'Large Window',
    widthFt: 5,
    heightFt: 5,
    sillFt: 2.5,
    color: '#06b6d4',
    kind: 'window',
  },
  picWindow: {
    label: 'Picture Window',
    widthFt: 8,
    heightFt: 5,
    sillFt: 2.5,
    color: '#06b6d4',
    kind: 'window',
  },
} as const satisfies Record<string, OpeningSpec>;

export const WALLS = {
  interior: {
    label: 'Interior Wall (4")',
    thicknessFt: 0.33,
    color: '#94a3b8',
  },
  partition: { label: 'Partition (2")', thicknessFt: 0.17, color: '#cbd5e1' },
} as const satisfies Record<string, WallSpec>;

export const FURN = {
  bedQueen: {
    label: 'Queen Bed',
    widthFt: 5,
    lengthFt: 6.7,
    heightFt: 2,
    color: '#a78bfa',
    cat: 'bedroom',
  },
  bedKing: {
    label: 'King Bed',
    widthFt: 6.3,
    lengthFt: 6.7,
    heightFt: 2,
    color: '#a78bfa',
    cat: 'bedroom',
  },
  bedTwin: {
    label: 'Twin Bed',
    widthFt: 3.3,
    lengthFt: 6.2,
    heightFt: 2,
    color: '#a78bfa',
    cat: 'bedroom',
  },
  closet: {
    label: 'Closet',
    widthFt: 2,
    lengthFt: 5,
    heightFt: 7,
    color: '#d6d3d1',
    cat: 'bedroom',
  },
  dresser: {
    label: 'Dresser',
    widthFt: 1.7,
    lengthFt: 5,
    heightFt: 3,
    color: '#92400e',
    cat: 'bedroom',
  },
  nightstand: {
    label: 'Nightstand',
    widthFt: 1.7,
    lengthFt: 1.7,
    heightFt: 2,
    color: '#92400e',
    cat: 'bedroom',
  },
  sofa: {
    label: 'Sofa',
    widthFt: 7,
    lengthFt: 3,
    heightFt: 3,
    color: '#fbbf24',
    cat: 'living',
  },
  loveseat: {
    label: 'Loveseat',
    widthFt: 5,
    lengthFt: 3,
    heightFt: 3,
    color: '#fbbf24',
    cat: 'living',
  },
  armchair: {
    label: 'Armchair',
    widthFt: 3,
    lengthFt: 3,
    heightFt: 3,
    color: '#fbbf24',
    cat: 'living',
  },
  coffeeTable: {
    label: 'Coffee Table',
    widthFt: 4,
    lengthFt: 2,
    heightFt: 1.5,
    color: '#9ca3af',
    cat: 'living',
  },
  tvStand: {
    label: 'TV Stand',
    widthFt: 5,
    lengthFt: 1.5,
    heightFt: 2,
    color: '#6b7280',
    cat: 'living',
  },
  bookshelf: {
    label: 'Bookshelf',
    widthFt: 3,
    lengthFt: 1,
    heightFt: 6,
    color: '#92400e',
    cat: 'living',
  },
  fridge: {
    label: 'Fridge',
    widthFt: 3,
    lengthFt: 2.5,
    heightFt: 6,
    color: '#60a5fa',
    cat: 'kitchen',
  },
  stove: {
    label: 'Range',
    widthFt: 2.5,
    lengthFt: 2.5,
    heightFt: 3,
    color: '#94a3b8',
    cat: 'kitchen',
  },
  counter: {
    label: 'Counter',
    widthFt: 8,
    lengthFt: 2,
    heightFt: 3,
    color: '#a16207',
    cat: 'kitchen',
  },
  island: {
    label: 'Island',
    widthFt: 6,
    lengthFt: 3,
    heightFt: 3,
    color: '#a16207',
    cat: 'kitchen',
  },
  sink: {
    label: 'Sink',
    widthFt: 2.5,
    lengthFt: 2,
    heightFt: 3,
    color: '#60a5fa',
    cat: 'kitchen',
  },
  dishwasher: {
    label: 'Dishwasher',
    widthFt: 2,
    lengthFt: 2,
    heightFt: 3,
    color: '#94a3b8',
    cat: 'kitchen',
  },
  diningTable4: {
    label: 'Dining (4)',
    widthFt: 3.5,
    lengthFt: 5,
    heightFt: 2.5,
    color: '#a16207',
    cat: 'dining',
  },
  diningTable6: {
    label: 'Dining (6)',
    widthFt: 3.5,
    lengthFt: 7,
    heightFt: 2.5,
    color: '#a16207',
    cat: 'dining',
  },
  diningChair: {
    label: 'Chair',
    widthFt: 1.5,
    lengthFt: 1.5,
    heightFt: 3,
    color: '#9ca3af',
    cat: 'dining',
  },
  toilet: {
    label: 'Toilet',
    widthFt: 1.7,
    lengthFt: 2.5,
    heightFt: 2.5,
    color: '#e5e7eb',
    cat: 'bath',
  },
  shower: {
    label: 'Shower',
    widthFt: 3,
    lengthFt: 3,
    heightFt: 7,
    color: '#a5f3fc',
    cat: 'bath',
  },
  bathtub: {
    label: 'Bathtub',
    widthFt: 2.5,
    lengthFt: 5,
    heightFt: 2,
    color: '#a5f3fc',
    cat: 'bath',
  },
  vanity: {
    label: 'Vanity',
    widthFt: 2,
    lengthFt: 4,
    heightFt: 3,
    color: '#a16207',
    cat: 'bath',
  },
  desk: {
    label: 'Desk',
    widthFt: 2.5,
    lengthFt: 5,
    heightFt: 2.5,
    color: '#a16207',
    cat: 'office',
  },
  officeChair: {
    label: 'Office Chair',
    widthFt: 2,
    lengthFt: 2,
    heightFt: 3,
    color: '#9ca3af',
    cat: 'office',
  },
  filingCab: {
    label: 'Filing Cab.',
    widthFt: 1.5,
    lengthFt: 2,
    heightFt: 4,
    color: '#6b7280',
    cat: 'office',
  },
  washer: {
    label: 'Washer',
    widthFt: 2.3,
    lengthFt: 2.5,
    heightFt: 3.5,
    color: '#e5e7eb',
    cat: 'utility',
  },
  dryer: {
    label: 'Dryer',
    widthFt: 2.3,
    lengthFt: 2.5,
    heightFt: 3.5,
    color: '#e5e7eb',
    cat: 'utility',
  },
  waterHeater: {
    label: 'Water Heater',
    widthFt: 2,
    lengthFt: 2,
    heightFt: 5,
    color: '#94a3b8',
    cat: 'utility',
  },
  hvac: {
    label: 'HVAC',
    widthFt: 3,
    lengthFt: 3,
    heightFt: 3,
    color: '#94a3b8',
    cat: 'utility',
  },
} as const satisfies Record<string, FurnSpec>;

export const OUTDOOR = {
  deck: {
    label: 'Deck',
    widthFt: 12,
    lengthFt: 16,
    heightFt: 1,
    color: '#a16207',
    kind: 'deck',
    unit: 'sf',
  },
  patio: {
    label: 'Patio',
    widthFt: 12,
    lengthFt: 16,
    heightFt: 0.3,
    color: '#a8a29e',
    kind: 'deck',
    unit: 'sf',
  },
  stairs: {
    label: 'Stairs',
    widthFt: 4,
    lengthFt: 8,
    heightFt: 8,
    color: '#78716c',
    kind: 'stairs',
    unit: 'ea',
  },
  roofFlat: {
    label: 'Flat Roof',
    widthFt: 24,
    lengthFt: 40,
    heightFt: 1,
    color: '#57534e',
    kind: 'roof',
    unit: 'sf',
  },
  roofPitched: {
    label: 'Pitched Roof',
    widthFt: 24,
    lengthFt: 40,
    heightFt: 6,
    color: '#57534e',
    kind: 'roof',
    unit: 'sf',
  },
} as const satisfies Record<string, OutdoorSpec>;

export type ContainerType = keyof typeof CONTAINERS;
export type OpeningType = keyof typeof OPENINGS;
export type WallType = keyof typeof WALLS;
export type FurnType = keyof typeof FURN;
export type OutdoorType = keyof typeof OUTDOOR;

/** Height used for an empty level when stacking (original behaviour). */
export const DEFAULT_LEVEL_HEIGHT_FT = 9.5;
