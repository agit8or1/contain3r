/**
 * The floor a stair of another shape would take for the same climb (directive 2026-12-27 part 2, section 27.4):
 * straight, with a quarter turn, or turning back beside itself. Sizes for planning, from the steps of the stair as
 * drawn; the program draws straight flights only, and a stair maker works out the real one.
 */
import { stairRisers, type Design, type OutdoorEntity } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect } from './footprint.js';

/** steel wall and finish of a container on each side, mm: what a stair has less than the outside width */
const WALL_MM = 125;
/** between two flights that run back beside each other, mm */
const WELL_MM = 100;
/** a tread this deep is taken when the drawn ones are shallower, mm (10 in) */
export const TREAD_MM = 254;

export type StairShape = 'straight' | 'quarter' | 'half';
export const STAIR_SHAPES: Readonly<Record<StairShape, string>> = { straight: 'Straight, as drawn here', quarter: 'With a quarter turn (L)', half: 'Back beside itself (U)' };
export interface StairOption {
  shape: StairShape;
  /** steps in each flight, the landing not counted */
  flights: number[];
  /** the shorter and the longer side of the floor it takes, mm */
  shortMm: number;
  longMm: number;
  /** it lies inside the container it stands in; null when it stands in none */
  fits: boolean | null;
}

export function stairOptions(d: Design, s: OutdoorEntity, floorToFloorMm: number): StairOption[] {
  const g = stairRisers(s, floorToFloorMm);
  const treads = Math.max(2, g.risers - 1);
  const [wide, tread] = [s.widthMm, Math.max(TREAD_MM, Math.round(g.goingMm))];
  const at = entityRect(d, s);
  const mid = at && { x: (at.minX + at.maxX) / 2, y: (at.minY + at.maxY) / 2 };
  const box = mid && Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === s.levelId && containsPt(containerRect(e), mid) ? [containerRect(e)] : []))[0];
  const [w, l] = box ? [box.maxX - box.minX - 2 * WALL_MM, box.maxY - box.minY - 2 * WALL_MM].sort((a, b) => a - b) as [number, number] : [0, 0];
  const option = (shape: StairShape, flights: number[], a: number, b: number): StairOption => {
    const [shortMm, longMm] = a < b ? [a, b] : [b, a];
    return { shape, flights, shortMm, longMm, fits: box ? shortMm <= w && longMm <= l : null };
  };
  const out = [option('straight', [treads], wide, treads * tread)];
  // the landing is one of the treads
  const steps = treads - 1;
  if (steps < 4) return out;
  // the short leg as long as the container is wide, at least two steps, at most half
  const leg = Math.max(2, Math.min(Math.floor(steps / 2), box ? Math.floor((w - wide) / tread) : Math.floor(steps / 2)));
  out.push(option('quarter', [leg, steps - leg], wide + leg * tread, wide + (steps - leg) * tread));
  const half = Math.ceil(steps / 2);
  out.push(option('half', [half, steps - half], 2 * wide + WELL_MM, wide + half * tread));
  return out;
}
