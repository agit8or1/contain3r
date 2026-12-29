/**
 * How sparing a home is with its floor (owner's directive 2026-12-29, section 5): the share of halls, and of floor of
 * no use, on each floor and in the whole home, against planning values that can be changed. They are preferences of this
 * program and no rule of a building code. What explains a high share is said beside it and never makes the share smaller:
 * a seat in a hall that is too wide leaves it too wide.
 */
import { furnitureFront, type Design, type FurnitureEntity } from '@contain3r/model/v4';
import { furnitureRect } from '@contain3r/geometry';
import { spaceFloor, type FloorArea, type SpaceFloor } from './floor.js';

export type Rating = 'excellent' | 'good' | 'acceptable' | 'improve' | 'poor';
export const RATINGS: Readonly<Record<Rating, string>> = { excellent: 'Excellent', good: 'Good', acceptable: 'Acceptable', improve: 'Needs improvement', poor: 'Poor' };
/** shares of the finished floor, each up to and including its value; above the last one: poor */
export interface Bands {
  halls: readonly (readonly [number, Rating])[];
  unused: readonly (readonly [number, Rating])[];
}
export const HOME_BANDS: Bands = {
  halls: [[0.08, 'excellent'], [0.12, 'good'], [0.15, 'acceptable'], [0.2, 'improve']],
  unused: [[0.03, 'excellent'], [0.05, 'good'], [0.1, 'improve']],
};
export const rate = (share: number, bands: Bands['halls']): Rating => bands.find(([most]) => share <= most + 1e-9)?.[1] ?? 'poor';

export interface FloorShare {
  /** null: the whole home */
  levelId: string | null;
  floorMm2: number;
  hallMm2: number;
  unusedMm2: number;
  hallShare: number;
  unusedShare: number;
  halls: Rating;
  unused: Rating;
  /** what is behind a share that is not good, from the design itself */
  reasons: string[];
}

const HALLS: ReadonlySet<FloorArea['kind']> = new Set(['passage', 'wide-passage', 'dead-end']);
const GOOD: ReadonlySet<Rating> = new Set(['excellent', 'good']);

const SEATS = /^(sofa|sectional|loveseat|armchair|bookshelf|coffeeTable|plant)/;
const LOOKS = /^(sofa|sectional|loveseat|armchair)/;
/** what makes a place of a seat or a shelf: a screen with a table before it, a desk or a bed; a second seat or a table for meals does not */
const SCREEN = /^(tv|fireplace)/;
const WORK = /^(desk|bed|crib)/;
const NEAR_MM = 3600;
const BESIDE_MM = 1500;
/**
 * The design without the seats and shelves that stand in a hall: they would make floor "in use" of floor people walk
 * through. One stands in a hall when the floor under it is a hall once it is gone, and nothing in its room makes a place
 * of it. The same design when there are none.
 */
export function withoutStrays(d: Design): Design {
  const f = spaceFloor(d);
  const loose = f.rooms.flatMap(({ room }) => {
    const near = (e: FurnitureEntity, re: RegExp, most: number) => {
      const r = furnitureRect(e);
      // a seat looks at what it belongs to
      const front = LOOKS.test(e.type) ? furnitureFront(e.type, e.rot) : null;
      return room.furniture.some((o) => {
        if (o.id === e.id || !re.test(o.type) || (front && (o.cx - e.cx) * front.x + (o.cy - e.cy) * front.y <= 0)) return false;
        const p = furnitureRect(o);
        return Math.hypot(Math.max(0, p.minX - r.maxX, r.minX - p.maxX), Math.max(0, p.minY - r.maxY, r.minY - p.maxY)) < most;
      });
    };
    return room.furniture.filter((e) => SEATS.test(e.type) && !(near(e, SCREEN, NEAR_MM) && near(e, /^coffeeTable/, BESIDE_MM)) && !near(e, WORK, BESIDE_MM));
  });
  if (!loose.length) return d;
  const without = (ids: ReadonlySet<string>): Design => ({ ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([id]) => !ids.has(id))) });
  const halls = spaceFloor(without(new Set(loose.map((e) => e.id)))).rooms.flatMap((r) => r.areas).filter((a) => HALLS.has(a.kind));
  const stray = loose.filter((e) => halls.some((a) => a.levelId === e.levelId && a.rects.some((q) => e.cx >= q.minX && e.cx <= q.maxX && e.cy >= q.minY && e.cy <= q.maxY)));
  return stray.length ? without(new Set(stray.map((e) => e.id))) : d;
}

/** Each floor from the lowest up, and the whole home as the last one; nothing for a design without a finished floor. */
export function floorShares(design: Design, bands: Bands = HOME_BANDS): FloorShare[] {
  const d = withoutStrays(design);
  const f: SpaceFloor = spaceFloor(d);
  const stairs = new Set(Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? [e.levelId] : [])));
  const share = (levelId: string | null): FloorShare | null => {
    const areas = f.rooms.flatMap((r) => r.areas).filter((a) => levelId === null || a.levelId === levelId);
    const sum = (get: (a: FloorArea) => number) => areas.reduce((n, a) => n + get(a), 0);
    const floorMm2 = sum((a) => a.areaMm2);
    if (!(floorMm2 > 0)) return null;
    const hallMm2 = sum((a) => (HALLS.has(a.kind) ? a.areaMm2 : 0));
    // floor of a hall is counted with the halls, also where it is of no use
    const unusedMm2 = sum((a) => (HALLS.has(a.kind) ? 0 : a.spareMm2));
    const [hallShare, unusedShare] = [hallMm2 / floorMm2, unusedMm2 / floorMm2];
    const [halls, unused] = [rate(hallShare, bands.halls), rate(unusedShare, bands.unused)];
    const reasons: string[] = [];
    if (!GOOD.has(halls)) {
      if (d.access) reasons.push('Halls are wider for the accessibility that was chosen.');
      if (levelId === null ? stairs.size > 0 : stairs.has(levelId)) reasons.push('Part of the halls is the way to the stairs.');
      const lost = sum((a) => (HALLS.has(a.kind) ? a.spareMm2 : 0));
      if (lost > 0.005 * floorMm2) reasons.push(`${Math.round((100 * lost) / hallMm2)} % of the hall floor is wider than people need to pass, or leads nowhere.`);
    }
    if (!GOOD.has(unused)) {
      const beyond = sum((a) => (a.kind === 'spare' ? a.spareMm2 : 0));
      if (beyond > unusedMm2 / 2) reasons.push(`The rooms are larger than ${f.people.home} ${f.people.home === 1 ? 'person needs' : 'people need'}: fewer containers could hold the same rooms.`);
      if (sum((a) => (a.kind === 'unused' ? a.areaMm2 : 0)) > 0) reasons.push('Nothing says what a room is for.');
    }
    return { levelId, floorMm2, hallMm2, unusedMm2, hallShare, unusedShare, halls, unused, reasons };
  };
  return [...d.levels.map((l) => l.id).filter((id) => f.rooms.some((r) => r.room.room.levelId === id)), null].flatMap((id) => share(id) ?? []);
}
