/**
 * One plan for each goal (directive 2026-12-28, section 17; 2026-12-31, section 3): things a home can be best at, and what makes
 * two plans different. Plans are told apart by where their rooms are, however the home is turned or mirrored,
 * so that a moved closet never counts as another layout. What is tried besides the usual layouts follows from
 * a number, the seed: the same design and the same number always give the same plans.
 */
import { containsPt, type Pt, type Rect } from '@contain3r/geometry';
import { wizardContainerCounts, type WizardLayout, type WizardOptions } from '@contain3r/model/v4';
import type { Facts } from './facts.js';
import type { MeasureId } from './optimize.js';

export type GoalId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N';
export const GOALS: Readonly<Record<GoalId, { label: string; measure: MeasureId }>> = {
  A: { label: 'Most usable floor', measure: 'space' },
  B: { label: 'Most comfortable bedrooms', measure: 'bedrooms' },
  C: { label: 'Lowest estimated cost', measure: 'cost' },
  D: { label: 'Least steel cut', measure: 'structure' },
  E: { label: 'Most storage', measure: 'storage' },
  F: { label: 'Open living', measure: 'together' },
  G: { label: 'Most privacy', measure: 'privacy' },
  H: { label: 'Easiest to get about in', measure: 'access' },
  I: { label: 'Most window for the floor', measure: 'light' },
  J: { label: 'Balanced, recommended', measure: 'score' },
  K: { label: 'Least outside surface to heat and cool', measure: 'energy' },
  L: { label: 'Shortest pipes', measure: 'plumbing' },
  M: { label: 'Fewest pieces of work, for building it yourself', measure: 'simple' },
  N: { label: 'Fewest holes for pipes, cables and ducts', measure: 'crossings' },
};
/** the set of plans that is looked for unless the owner chooses other goals */
export const FIVE_GOALS: readonly GoalId[] = ['C', 'D', 'A', 'K', 'J'];
export const MOST_GOALS = 5;
/** asked for in the same directive, and not offered: a drawing does not tell them, and the program does not guess */
export const GOALS_NOT_MEASURED: readonly (readonly [string, string])[] = [
  ['Shortest time to build', 'no working hours are on record for all of the work'],
  ['Resale', 'it depends on the market at the place'],
  ['Least upkeep', 'it depends on the products chosen'],
  ['Strength against storms', 'an engineer works it out for the place'],
  ['Room to add on later', 'it depends on the lot and on the engineer’s steel'],
  ['Off grid', 'it depends on the climate, the equipment and how the home is used'],
];
export const GOAL_IDS = Object.keys(GOALS) as GoalId[];

const CELL_MM = 600;
/** plans whose rooms differ over less than this part of their floor are the same layout */
export const OTHER_LAYOUT = 0.15;

/** The use of the floor of each storey in cells of 600 mm, from the corner of the building. */
export interface FloorPattern {
  wide: number;
  deep: number;
  levels: string[][];
}
export function floorPattern(f: Facts): FloorPattern {
  const rects: Rect[] = f.rooms.flatMap((r) => r.room.rects);
  if (!rects.length) return { wide: 0, deep: 0, levels: [] };
  const [x0, y0] = [Math.min(...rects.map((r) => r.minX)), Math.min(...rects.map((r) => r.minY))];
  const wide = Math.max(1, Math.round((Math.max(...rects.map((r) => r.maxX)) - x0) / CELL_MM));
  const deep = Math.max(1, Math.round((Math.max(...rects.map((r) => r.maxY)) - y0) / CELL_MM));
  const levels = f.d.levels.map((l) => {
    const rooms = f.rooms.filter((r) => r.room.levelId === l.id);
    return Array.from({ length: wide * deep }, (_, k) => {
      const p: Pt = { x: x0 + ((k % wide) + 0.5) * CELL_MM, y: y0 + (Math.floor(k / wide) + 0.5) * CELL_MM };
      return rooms.find((r) => r.room.rects.some((q) => containsPt(q, p)))?.kind ?? '';
    });
  });
  return { wide, deep, levels: levels.filter((l) => l.some(Boolean)) };
}
/** 0 to 1: the part of the floor used for something else, with one of them turned or mirrored so that they agree best. */
export function apart(a: FloorPattern, b: FloorPattern): number {
  if (a.levels.length !== b.levels.length) return 1;
  let least = 1;
  for (let way = 0; way < 8; way++) {
    const turned = way >= 4;
    const [w, h] = turned ? [b.deep, b.wide] : [b.wide, b.deep];
    const [wide, deep] = [Math.max(a.wide, w), Math.max(a.deep, h)];
    let [other, all] = [0, 0];
    for (const [n, la] of a.levels.entries())
      for (let j = 0; j < deep; j++)
        for (let i = 0; i < wide; i++) {
          const p = i < a.wide && j < a.deep ? la[j * a.wide + i]! : '';
          const [u, v] = [way & 1 ? w - 1 - i : i, way & 2 ? h - 1 - j : j];
          const q = u >= 0 && v >= 0 && u < w && v < h ? b.levels[n]![turned ? u * b.wide + v : v * b.wide + u]! : '';
          if (p || q) all++;
          if (p !== q) other++;
        }
    if (all) least = Math.min(least, other / all);
  }
  return least;
}

/** The same row of numbers from 0 to 1 for the same seed, on every machine (mulberry32). */
export function numbersFrom(seed: number): () => number {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Other answers to the wizard's questions that keep every room asked for, in an order that follows from the seed. */
export function variants(o: Partial<WizardOptions>, layouts: readonly WizardLayout[], names: (l: WizardLayout) => string, containersMust: boolean, seed: number): { name: string; options: Partial<WizardOptions> }[] {
  const out: { name: string; options: Partial<WizardOptions> }[] = [];
  const living = o.living ?? 1;
  for (const layout of layouts) {
    const base = { ...o, layout };
    if (living < 2) out.push({ name: `${names(layout)}, a larger open living room`, options: { ...base, living: 2 } });
    const counts = wizardContainerCounts(base);
    if (!containersMust && counts.length > 1) out.push({ name: `${names(layout)}, ${counts[1]} containers`, options: { ...base, containers: counts[1]! } });
    const beds = o.bedroomTypes ?? [];
    if (new Set(beds).size > 1) out.push({ name: `${names(layout)}, bedrooms the other way round`, options: { ...base, bedroomTypes: [...beds].reverse() } });
  }
  const next = numbersFrom(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
