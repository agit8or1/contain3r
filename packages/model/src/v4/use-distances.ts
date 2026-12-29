/**
 * How much free floor the owner wants to use things (directive 2026-12-29, section 15). Each length is optional; what
 * is not entered has the planning value of the program. Kept with the project; it never changes the drawing. Room
 * to service equipment is not here: the manual of the product decides it.
 */
export const USE_DISTANCES = {
  bedSideMm: { label: 'Beside a bed', usual: 610 },
  bedFootMm: { label: 'At the foot of a bed', usual: 762 },
  tableMm: { label: 'Around a dining table, to pull out the chairs', usual: 762 },
  deskMm: { label: 'Behind a desk', usual: 914 },
  seatMm: { label: 'Before a sofa or armchair', usual: 762 },
  kitchenMm: { label: 'Before kitchen appliances, sink and island', usual: 1067 },
  laundryMm: { label: 'Before the washer and dryer', usual: 914 },
  storageMm: { label: 'Before closets, pantries and dressers', usual: 914, /** closets */ other: 762 },
  vanityMm: { label: 'Before a bathroom vanity', usual: 762 },
  applianceMm: { label: 'Open door of a range, dishwasher, washer or dryer', usual: 610 },
  fridgeMm: { label: 'Open door of a refrigerator', usual: 800 },
  drawerMm: { label: 'Open drawer of a dresser', usual: 406 },
  windowMm: { label: 'Farthest reach to open a window', usual: 660 },
} as const;
export type UseDistance = keyof typeof USE_DISTANCES;
export type UseDistances = Partial<Record<UseDistance, number>>;
export const USE_DISTANCE_LIMITS = [150, 2500] as const;

/** Read them from a file: what is not understood is left out and named; null when nothing is left. */
export function parseUseDistances(raw: unknown): { distances: UseDistances | null; bad: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { distances: null, bad: ['useDistances'] };
  const distances: UseDistances = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (Object.hasOwn(USE_DISTANCES, k) && typeof v === 'number' && v >= USE_DISTANCE_LIMITS[0] && v <= USE_DISTANCE_LIMITS[1]) distances[k as UseDistance] = v;
    else bad.push(`useDistances.${k.slice(0, 40)}`);
  }
  return { distances: Object.keys(distances).length ? distances : null, bad };
}
