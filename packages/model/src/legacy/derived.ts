/** Derived values: level elevations, footprint area, overlaps, allowance roll-up. */
import { ALLOWANCE_KEYS, type AllowanceTable, defaultAllowances } from './allowances.js';
import { CONTAINERS, DEFAULT_LEVEL_HEIGHT_FT, OPENINGS, OUTDOOR, WALLS } from './catalog.js';
import { containerRect, overlappingPairs, unionArea } from './geometry.js';
import type { ContainerItem, Floor, Item } from './types.js';

const containersOf = (items: readonly Item[]) => items.filter((i): i is ContainerItem => i.kind === 'container');

/** Height of a level = tallest container on it, or 9.5 ft when it has none (original rule). */
export function levelHeightFt(floor: Pick<Floor, 'items'>): number {
  const hs = containersOf(floor.items).map((c) => CONTAINERS[c.type].heightFt);
  return hs.length ? Math.max(...hs) : DEFAULT_LEVEL_HEIGHT_FT;
}

/** Cumulative elevation of each level (ground = 0). */
export function computeFloorElevations(floors: readonly Pick<Floor, 'items'>[]): number[] {
  const out: number[] = [];
  let cum = 0;
  for (const f of floors) {
    out.push(cum);
    cum += levelHeightFt(f);
  }
  return out;
}

/** Footprint area of a level: union of container footprints (overlaps counted once). */
export function floorFootprintSqFt(floor: Pick<Floor, 'items'>): number {
  return unionArea(containersOf(floor.items).map(containerRect));
}

/** IDs of containers that overlap another container on the same level. */
export function overlappingContainerIds(floor: Pick<Floor, 'items'>): {
  pairs: [string, string][];
  ids: Set<string>;
} {
  const cs = containersOf(floor.items);
  const pairs = overlappingPairs(cs.map(containerRect)).map(([a, b]) => [cs[a]!.id, cs[b]!.id] as [string, string]);
  return { pairs, ids: new Set(pairs.flat()) };
}

export interface AllowanceLine {
  key: string;
  category: 'containers' | 'openings' | 'walls' | 'outdoor' | 'finish';
  label: string;
  quantity: number;
  unit: 'ea' | 'lf' | 'sf';
  rateCents: number;
  amountCents: number;
  source: 'market-average' | 'legacy-placeholder' | 'user';
}
export interface AllowanceSummary {
  lines: AllowanceLine[];
  categories: {
    key: AllowanceLine['category'];
    label: string;
    amountCents: number;
  }[];
  totalCents: number;
  footprintSqFt: number;
}

const CATEGORY_LABELS: Record<AllowanceLine['category'], string> = {
  containers: 'Containers',
  openings: 'Doors & windows',
  walls: 'Interior walls',
  outdoor: 'Outdoor (deck/roof/stairs)',
  finish: 'Interior finish',
};

/**
 * Roll up placeholder allowances. Quantities are exact; each line amount is
 * round(quantity × rate) in cents, and the total is the sum of the lines, so
 * lines always add up to the total.
 */
export function computeAllowances(floors: readonly Pick<Floor, 'items'>[], table?: AllowanceTable): AllowanceSummary {
  const t = { ...defaultAllowances(), ...(table ?? {}) };
  const qty = new Map<string, number>();
  const add = (k: string, q: number) => qty.set(k, (qty.get(k) ?? 0) + q);
  let footprint = 0;
  for (const f of floors) {
    footprint += floorFootprintSqFt(f);
    for (const it of f.items) {
      if (it.kind === 'container') add(`container.${it.type}`, 1);
      else if (it.kind === 'opening') add(`opening.${it.type}`, 1);
      else if (it.kind === 'wall') add(`wall.${it.type}`, Math.hypot(it.x2 - it.x1, it.y2 - it.y1));
      else if (it.kind === 'outdoor')
        add(`outdoor.${it.type}`, OUTDOOR[it.type].unit === 'ea' ? 1 : it.widthFt * it.lengthFt);
    }
  }
  if (footprint > 0) add('finish.interior', footprint);

  const lines: AllowanceLine[] = [];
  for (const key of ALLOWANCE_KEYS) {
    const q = qty.get(key);
    if (!q) continue;
    const a = t[key]!;
    const category =
      key.split('.')[0] === 'container'
        ? 'containers'
        : key.startsWith('opening')
          ? 'openings'
          : key.startsWith('wall')
            ? 'walls'
            : key.startsWith('outdoor')
              ? 'outdoor'
              : 'finish';
    lines.push({
      key,
      category,
      label: a.label,
      quantity: q,
      unit: a.unit,
      rateCents: a.rateCents,
      amountCents: Math.round(q * a.rateCents),
      source: a.source,
    });
  }
  const categories = (Object.keys(CATEGORY_LABELS) as AllowanceLine['category'][]).map((key) => ({
    key,
    label: CATEGORY_LABELS[key],
    amountCents: lines.filter((l) => l.category === key).reduce((s, l) => s + l.amountCents, 0),
  }));
  return {
    lines,
    categories,
    totalCents: lines.reduce((s, l) => s + l.amountCents, 0),
    footprintSqFt: footprint,
  };
}

/** Item counts used by the totals panel. */
export function countItems(floors: readonly Pick<Floor, 'items'>[]) {
  let containers = 0,
    doors = 0,
    windows = 0,
    furniture = 0,
    wallLf = 0;
  for (const f of floors)
    for (const it of f.items) {
      if (it.kind === 'container') containers++;
      else if (it.kind === 'opening') {
        if (OPENINGS[it.type].kind === 'door') doors++;
        else windows++;
      } else if (it.kind === 'furn') furniture++;
      else if (it.kind === 'wall' && WALLS[it.type]) wallLf += Math.hypot(it.x2 - it.x1, it.y2 - it.y1);
    }
  return { containers, doors, windows, furniture, wallLf };
}
