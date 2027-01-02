/**
 * What the finished floor is for (owner's directive 2026-12-29, section 4): every part of it once, by use. The parts
 * add up to the floor between the finished faces less the openings over stairs, on each storey and in the whole home,
 * whatever the shape of its rooms and however many buildings there are. What lies over these parts, the floor under
 * furniture and the room to use it, is given beside them and never added to them.
 */
import type { Design, SpaceUse } from '@contain3r/model/v4';
import { entityRect, type Rect } from '@contain3r/geometry';
import { designSnapshot, type LevelAreas } from '@contain3r/engine';
import { walkSpots, walkSpotsFine } from '@contain3r/render3d';
import { landings } from '../checks/stair-space.js';
import { operatingAreas, operatingFloor } from './operate.js';
import { spaceFloor, split, type FloorArea, type SpaceFloor } from './floor.js';

export const FLOOR_USES = {
  living: { label: 'Living', about: 'Sitting, eating, working and playing, with the open floor that belongs to it.' },
  bedroom: { label: 'Bedrooms', about: 'Bedrooms without their closets and shelves.' },
  kitchen: { label: 'Kitchen', about: 'The kitchen and the floor to work in it.' },
  bathroom: { label: 'Bathrooms', about: 'Bathrooms without closets and shelves.' },
  storage: { label: 'Storage', about: 'Closets, pantries and storage rooms, and the floor under closets and shelves elsewhere.' },
  utility: { label: 'Laundry and equipment', about: 'Laundry, water heater, heating and cooling, mudroom.' },
  hall: { label: 'Hallways', about: 'Rooms that are only there to walk through, without the stairs, closets and spare floor in them: those are counted on their own lines here. The table of areas counts such a room whole.' },
  through: { label: 'Ways through rooms', about: 'Strips people walk through in rooms that serve something else as well.' },
  stairs: { label: 'Stairs and landings', about: 'Floor under a flight, and the free floor at its foot and head.' },
  unassigned: { label: 'Free, without a use', about: 'Floor beyond the generous size of a room, and rooms nothing says the use of.' },
  residual: { label: 'Too narrow to use', about: 'Free floor less than 18 in (450 mm) wide.' },
  shut: { label: 'Nobody gets there', about: 'Rooms, and larger places in rooms, that cannot be reached on foot with all doors open.' },
} as const;
export type FloorUseKind = keyof typeof FLOOR_USES;
export const FLOOR_USE_KINDS = Object.keys(FLOOR_USES) as FloorUseKind[];

const OF: Readonly<Record<SpaceUse, FloorUseKind>> = {
  living: 'living', great: 'living', dining: 'living', office: 'living', multi: 'living',
  bedroom: 'bedroom', guest: 'bedroom', kitchen: 'kitchen', bathroom: 'bathroom',
  storage: 'storage', closet: 'storage', pantry: 'storage',
  laundry: 'utility', utility: 'utility', mechanical: 'utility', mudroom: 'utility',
  circulation: 'hall', unassigned: 'unassigned',
};
const KEEPS = /^(closet|pantry|dresser|bookshelf|filingCab|storageShelves|gunSafe)/;
/** a place in a room is called out of reach only when a person and the step of the walk would surely have found it */
const PLACE_MM = 900;
const WALKED: ReadonlySet<FloorArea['kind']> = new Set(['passage', 'wide-passage', 'dead-end', 'open', 'meant-open', 'spare', 'unused']);
const HALLS: ReadonlySet<FloorArea['kind']> = new Set(['passage', 'wide-passage', 'dead-end']);

export interface FloorAccount {
  /** null: the whole home */
  levelId: string | null;
  /** exclusive: these add up to finishedMm2 */
  uses: Record<FloorUseKind, number>;
  finishedMm2: number;
  /** outside faces of the containers, overlaps once */
  grossMm2: number;
  /** steel, linings and interior walls: gross less finished floor and openings over stairs */
  wallsMm2: number;
  overStairsMm2: number;
  /** over the parts above, not beside them: floor under furniture and fixtures */
  furnitureMm2: number;
  /** free floor to stand at things and open them, overlaps once */
  operatingMm2: number;
  /** outside, in no figure above */
  outdoors: { courtyardMm2: number; deckMm2: number; coveredMm2: number };
}

const total = (rs: readonly Rect[]) => rs.reduce((n, r) => n + (r.maxX - r.minX) * (r.maxY - r.minY), 0);
const has = (rs: readonly Rect[], p: { x: number; y: number }) => rs.some((r) => p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY);

/** Each storey from the lowest up, and the whole home as the last one; empty for a design without a finished floor. */
export function floorAccount(d: Design, f: SpaceFloor = spaceFloor(d)): FloorAccount[] {
  const snap = designSnapshot(d);
  const stairs = Object.values(d.entities).flatMap((e) => (e.kind === 'outdoor' && e.type === 'stairsInterior' ? [e] : []));
  const above = new Map(d.levels.map((l, i) => [l.id, d.levels[i + 1]?.id]));
  const land = stairs.flatMap((s) => landings(d, s));
  const spots = walkSpots(d);
  const uses = new Map<string, Record<FloorUseKind, number>>();
  for (const { room, snap: s, areas } of f.rooms) {
    const levelId = room.room.levelId;
    if (!uses.has(levelId)) uses.set(levelId, Object.fromEntries(FLOOR_USE_KINDS.map((k) => [k, 0])) as Record<FloorUseKind, number>);
    const sum = uses.get(levelId)!;
    const floor = room.finished?.rects ?? room.room.rects;
    const here = spots.filter((p) => p.levelId === levelId && has(floor, { x: p.x, y: p.z }));
    // the usual walk goes in long steps and can miss a tight way in: what it does not find is looked for in short ones
    const reached = (rects: readonly Rect[]) => here.some((p) => has(rects, { x: p.x, y: p.z })) || walkSpotsFine(d).some((p) => p.levelId === levelId && has(rects, { x: p.x, y: p.z }));
    const parts = areas.filter((a) => a.rects.length).map((a) => ({ a, rects: a.rects, was: a.areaMm2 }));
    let under = areas.reduce((n, a) => n + (a.rects.length ? 0 : a.areaMm2), 0);
    let left: readonly Rect[] = floor;
    /** takes what lies under a thing out of the parts, or out of the floor under other things; once, where things overlap */
    const carve = (q: Rect): number => {
      const all = split(left, q);
      left = all.outside;
      let found = 0;
      for (const p of parts) {
        const x = split(p.rects, q);
        // what an earlier thing took is no longer in the part
        p.rects = x.outside;
        found += total(x.inside);
      }
      const area = total(all.inside);
      under -= Math.max(0, area - found);
      return area;
    };
    // an opening in the floor is no floor
    for (const e of stairs) if (above.get(e.levelId) === levelId) carve(entityRect(d, e)!);
    for (const e of stairs) if (e.levelId === levelId) sum.stairs += carve(entityRect(d, e)!);
    const base = OF[s.use];
    if (room.areaMm2 >= PLACE_MM * PLACE_MM && !reached(floor)) {
      sum.shut += total(left);
      continue;
    }
    for (const e of room.furniture) if (KEEPS.test(e.type)) sum.storage += carve(entityRect(d, e)!);
    for (const l of land) {
      if (l.levelId !== levelId) continue;
      for (const p of parts) {
        // furniture and what belongs to it stay what they are
        if (p.a.kind === 'activity') continue;
        const x = split(p.rects, l.rect);
        p.rects = x.outside;
        sum.stairs += total(x.inside);
      }
    }
    // the parts of an open room are told by what stands in them; a desk in a bedroom is part of the bedroom
    const open = ['living', 'hall', 'kitchen', 'unassigned'].includes(base) || s.use === 'mudroom';
    const zones = new Map((s.floor?.zones ?? []).map((z) => [z.rects, z.use]));
    for (const { a, rects, was } of parts) {
      const area = total(rects);
      if (area < 1) continue;
      if (WALKED.has(a.kind) && rects.some((r) => Math.min(r.maxX - r.minX, r.maxY - r.minY) >= PLACE_MM) && !reached(rects)) sum.shut += area;
      else if (a.kind === 'activity') sum[open ? OF[zones.get(a.rects) ?? s.use] : base] += area;
      else if (a.kind === 'corner') sum.residual += area;
      else if (a.kind === 'unused') sum.unassigned += area;
      else if (HALLS.has(a.kind)) sum[base === 'hall' ? 'hall' : 'through'] += area;
      else {
        const spare = Math.min(area, was > 0 ? (a.spareMm2 * area) / was : 0);
        sum.unassigned += spare;
        sum[base] += area - spare;
      }
    }
    sum[base] += Math.max(0, under);
  }
  const one = (levelId: string | null, l: LevelAreas, mine: Record<FloorUseKind, number>, furnitureMm2: number, operatingMm2: number): FloorAccount => ({
    levelId,
    uses: mine,
    finishedMm2: l.finishedMm2,
    grossMm2: l.grossMm2,
    wallsMm2: l.grossMm2 - l.finishedMm2 - l.stairVoidMm2,
    overStairsMm2: l.stairVoidMm2,
    furnitureMm2,
    operatingMm2,
    outdoors: { courtyardMm2: l.courtyardMm2, deckMm2: l.deckMm2, coveredMm2: l.coveredMm2 },
  });
  const under = (id: string | null) => snap.rooms.reduce((n, r) => n + (id === null || r.levelId === id ? r.furnishedMm2 : 0), 0);
  const use = operatingAreas(f.facts);
  const list = snap.levels.flatMap((l) => (uses.has(l.levelId) ? [one(l.levelId, l, uses.get(l.levelId)!, under(l.levelId), operatingFloor(f.facts, use, l.levelId))] : []));
  if (!list.length) return [];
  const all = Object.fromEntries(FLOOR_USE_KINDS.map((k) => [k, list.reduce((n, x) => n + x.uses[k], 0)])) as Record<FloorUseKind, number>;
  return [...list, one(null, snap.total, all, under(null), operatingFloor(f.facts, use))];
}
