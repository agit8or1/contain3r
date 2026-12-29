/**
 * How a home is to be lived in (space-planning directive 2026-12-28, sections 3, 8 and 16): who lives there, how
 * generous the rooms are to be, and what counts most. Kept with the project; what is absent is not said, and the
 * program then works with what is drawn. Room sizes are comfort targets, never limits of a building code.
 */
export const SPACE_ROOMS = {
  primary: { label: 'Primary bedroom', least: 9.3, good: [13.9, 20.4], most: 27.9, wide: [3353, 4267], leastWide: 2743 },
  bedroom: { label: 'Bedroom', least: 6.5, good: [10.2, 13.9], most: 18.6, wide: [3048, 3658], leastWide: 2134 },
  twin: { label: 'Bedroom with a single bed', least: 6.5, good: [8.4, 11.1], most: 14.9, wide: [2743, 3353], leastWide: 2134 },
  primaryBath: { label: 'Primary bathroom', least: 3.3, good: [5.1, 9.3], most: 13.9, wide: [1829, 3048], leastWide: 1524 },
  bath: { label: 'Bathroom', least: 3.3, good: [3.7, 6.5], most: 9.3, wide: [1524, 2743], leastWide: 1524 },
  halfBath: { label: 'Half bathroom', least: 1.4, good: [1.7, 2.8], most: 4.2, wide: [914, 1829], leastWide: 762 },
  kitchen: { label: 'Kitchen', least: 6.5, good: [11.1, 20.4], most: 27.9, wide: [2438, 4572], leastWide: 1981 },
  dining: { label: 'Dining', least: 6.5, good: [9.3, 16.7], most: 23.2, wide: [2743, 4267], leastWide: 2134 },
  living: { label: 'Living room', least: 11.1, good: [16.7, 32.5], most: 46.5, wide: [3353, 5486], leastWide: 2134 },
  great: { label: 'Kitchen, dining and living in one', least: 22.3, good: [32.5, 60.4], most: 79, wide: [4267, 7315], leastWide: 2134 },
  laundry: { label: 'Laundry', least: 1.9, good: [2.8, 6], most: 9.3, wide: [1524, 2743], leastWide: 1372 },
  pantry: { label: 'Walk-in pantry', least: 1.1, good: [1.9, 4.6], most: 6.5, wide: [1219, 2438], leastWide: 1067 },
  office: { label: 'Home office', least: 5.6, good: [6.5, 12.1], most: 16.7, wide: [2134, 3658], leastWide: 1829 },
  closet: { label: 'Walk-in closet', least: 1.9, good: [2.8, 6.5], most: 9.3, wide: [1524, 2743], leastWide: 1219 },
} as const;
export type SpaceRoom = keyof typeof SPACE_ROOMS;
export const isSpaceRoom = (k: string): k is SpaceRoom => Object.hasOwn(SPACE_ROOMS, k);

export const SPACE_MODES = { compact: 'Compact', comfort: 'Comfortable', luxury: 'Generous' } as const;
export type SpaceMode = keyof typeof SPACE_MODES;
export const SPACE_PEOPLE = { adults: 'Adults', children: 'Children', guests: 'Guests who stay' } as const;
export type SpacePeople = keyof typeof SPACE_PEOPLE;

/** The parts of the quality score, with the share each has when the owner says nothing. */
export const SCORE_PARTS = {
  space: { label: 'Use of the floor', share: 20 },
  circulation: { label: 'Halls', share: 15 },
  furniture: { label: 'Furniture fit', share: 15 },
  rooms: { label: 'Room sizes', share: 10 },
  privacy: { label: 'Privacy and neighbours', share: 10 },
  light: { label: 'Daylight', share: 10 },
  movement: { label: 'Getting around', share: 10 },
  cost: { label: 'Steel work', share: 5 },
  storage: { label: 'Storage', share: 3 },
  systems: { label: 'Pipes', share: 2 },
} as const;
export type ScorePart = keyof typeof SCORE_PARTS;
export const isScorePart = (k: string): k is ScorePart => Object.hasOwn(SCORE_PARTS, k);

export interface SpaceBrief {
  people?: Partial<Record<SpacePeople, number>>;
  mode?: SpaceMode;
  /** the owner's own range for a kind of room, m² */
  sizes?: Partial<Record<SpaceRoom, [number, number]>>;
  /** shares of the score; what is missing keeps its usual share */
  shares?: Partial<Record<ScorePart, number>>;
  /** rooms (by key) that are meant to be as open as they are */
  open?: string[];
}
export const MAX_PEOPLE = 40;

/** Read it from a file: what is not understood is left out and named. */
export function parseSpaceBrief(raw: unknown): { brief: SpaceBrief | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { brief: null, bad: ['space'] };
  const r = raw as Record<string, unknown>;
  const bad: string[] = [];
  const brief: SpaceBrief = {};
  const entries = (v: unknown) => Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const people: SpaceBrief['people'] = {};
  for (const [k, v] of entries(r.people)) if (Object.hasOwn(SPACE_PEOPLE, k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_PEOPLE) people[k as SpacePeople] = v as number; else bad.push(`space.people.${k.slice(0, 40)}`);
  if (Object.keys(people).length) brief.people = people;
  if (typeof r.mode === 'string' && Object.hasOwn(SPACE_MODES, r.mode)) brief.mode = r.mode as SpaceMode;
  else if (r.mode !== undefined) bad.push('space.mode');
  const sizes: NonNullable<SpaceBrief['sizes']> = {};
  for (const [k, v] of entries(r.sizes)) {
    const [a, b] = Array.isArray(v) ? (v as unknown[]) : [];
    if (isSpaceRoom(k) && typeof a === 'number' && typeof b === 'number' && a >= 0.5 && b >= a && b <= 1000) sizes[k] = [a, b];
    else bad.push(`space.sizes.${k.slice(0, 40)}`);
  }
  if (Object.keys(sizes).length) brief.sizes = sizes;
  const shares: NonNullable<SpaceBrief['shares']> = {};
  for (const [k, v] of entries(r.shares)) if (isScorePart(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100) shares[k] = v; else bad.push(`space.shares.${k.slice(0, 40)}`);
  if (Object.keys(shares).length) brief.shares = shares;
  if (Array.isArray(r.open)) {
    const open = r.open.filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 100);
    if (open.length !== r.open.length) bad.push('space.open');
    if (open.length) brief.open = open;
  } else if (r.open !== undefined) bad.push('space.open');
  return { brief: Object.keys(brief).length ? brief : null, bad };
}
