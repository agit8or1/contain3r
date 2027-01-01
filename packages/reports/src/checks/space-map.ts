/**
 * How the floor is used, as colours on the plan and in 3D (space-planning directive 2026-12-28, section 19; architectural design 2026-12-29, section 35). The
 * areas and their measures are those of the space engine (../space/); what cannot work comes from the design check.
 * Every colour has a letter as well, so that it can be read without seeing colours.
 */
import { relationResults, type RelationResult } from './relations.js';
import { FURNITURE_DEFS, OPENING_DEFS, levelElevationsMm, stairUp, type Design } from '@contain3r/model/v4';
import { entityRect, intersectionArea, type Rect } from '@contain3r/geometry';
import type { ConstructionOverlay } from '@contain3r/render3d';
import { floorAccount, type FloorAccount } from '../space/account.js';
import { floorShares, type FloorShare } from '../space/efficiency.js';
import { AREA_KINDS, split, type AreaKind } from '../space/floor.js';
import { OPERATIONS, operatingAreas } from '../space/operate.js';
import { placeScores, spaceReport, type SpaceReport, type SpaceScore } from '../space/score.js';
import { floorOf } from '../sheetparts.js';
import { planCost } from '../costs.js';
import { findings, type Finding } from './findings.js';

export const HEAT = {
  good: { label: 'Good use', color: '#22c55e', mark: 'G' },
  way: { label: 'Ways to walk', color: '#3b82f6', mark: 'W' },
  spare: { label: 'Could be used better', color: '#eab308', mark: '?' },
  poor: { label: 'More way than needed', color: '#f97316', mark: '!' },
  bad: { label: 'Cannot be used, or does not work', color: '#dc2626', mark: '×' },
  store: { label: 'Room for storage', color: '#14b8a6', mark: 'S' },
  use: { label: 'Room to use things', color: '#a855f7', mark: 'U' },
  left: { label: 'Left as it is on purpose', color: '#94a3b8', mark: '–' },
} as const;
export type Heat = keyof typeof HEAT;
export const HEATS = Object.keys(HEAT) as Heat[];
/** shown at first: the room to use things lies over everything else and is switched on when wanted */
export const HEATS_FIRST: readonly Heat[] = HEATS.filter((h) => h !== 'use');
const OF: Readonly<Record<AreaKind, Heat>> = {
  activity: 'good', under: 'good', open: 'good', 'meant-open': 'left', passage: 'way',
  spare: 'spare', unused: 'spare', 'wide-passage': 'poor', corner: 'bad', 'dead-end': 'poor',
};
/** a closet takes about 2 ft each way */
const CLOSET_MM = 600;
/** storage under stairs: only the part under the upper half of the flight can be stood before */
const UNDER = 'Under the upper half of the stairs';

export interface MapArea {
  id: string;
  heat: Heat;
  title: string;
  about: string;
  /** by its name in the design, and its key; null for what lies in no room */
  room: { key: string; name: string } | null;
  levelId: string;
  rects: Rect[];
  areaMm2: number;
  /** of it, floor of no use now */
  spareMm2: number;
  ideas: string[];
  /** a finding of the design check it stands for */
  findingId: string | null;
  /** part of the floor sums; false for what lies over other areas */
  counted: boolean;
}
export interface SpaceMap {
  areas: MapArea[];
  /** floor by colour, mm²; each part of the floor once */
  sums: Record<Heat, number>;
  totalMm2: number;
  score: SpaceScore;
  /** the score of each storey and of its rooms, from what belongs to them alone; `room` null: the storey */
  places: { levelId: string; room: { key: string; name: string } | null; value: number | null }[];
  /** what the floor is for, each storey and the whole home as the last one */
  account: FloorAccount[];
  /** halls and floor of no use against the planning values, in the same order */
  shares: FloorShare[];
  /** the rooms the owner wants near or apart, as measured, in the order of the list */
  relations: { state: RelationResult['state']; text: string }[];
  /** the estimated cost of the whole design per mm² of its floor, an average */
  centsPerMm2: number;
}

export function spaceMap(d: Design, list: readonly Finding[] = findings(d), r: SpaceReport = spaceReport(d, { findings: list })): SpaceMap {
  const areas: MapArea[] = r.floor.rooms.flatMap((q) => q.areas.map((a): MapArea => {
    const closet = a.kind === 'dead-end' && a.rects.some((x) => Math.min(x.maxX - x.minX, x.maxY - x.minY) >= CLOSET_MM);
    return { id: a.id, heat: closet ? 'store' : OF[a.kind], title: AREA_KINDS[a.kind].label, about: AREA_KINDS[a.kind].about, room: { key: a.room.room.key, name: a.room.name }, levelId: a.levelId, rects: a.rects, areaMm2: a.areaMm2, spareMm2: a.spareMm2, ideas: a.ideas, findingId: null, counted: true };
  }));
  const es = Object.values(d.entities);
  for (const e of es) {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior') continue;
    const all = entityRect(d, e);
    if (!all) continue;
    const up = stairUp(e.rot);
    const [mx, my] = [(all.minX + all.maxX) / 2, (all.minY + all.maxY) / 2];
    const half: Rect = up.x > 0.5 ? { ...all, minX: mx } : up.x < -0.5 ? { ...all, maxX: mx } : up.y > 0.5 ? { ...all, minY: my } : { ...all, maxY: my };
    if (es.some((x) => x.kind === 'furniture' && x.levelId === e.levelId && intersectionArea(entityRect(d, x)!, half) > 1e4)) continue;
    areas.push({ id: `stairs/${e.id}`, heat: 'store', title: UNDER, about: 'A closet or shelves fit where the flight is high enough. What carries the stairs, and fire protection of the space under them, are for the building department.', room: null, levelId: e.levelId, rects: [half], areaMm2: (half.maxX - half.minX) * (half.maxY - half.minY), spareMm2: 0, ideas: ['A closet with its door under the high end', 'Open shelves'], findingId: null, counted: false });
  }
  for (const x of list) {
    if (x.severity !== 'critical') continue;
    const things = x.ids.flatMap((id) => { const e = d.entities[id]; const q = e && e.kind !== 'join' ? entityRect(d, e) : null; return q ? [q] : []; });
    const room = r.floor.rooms.find((q) => x.rooms.some((k) => k.key === q.room.room.key));
    const rects = things.length ? things : (room?.room.room.rects ?? []);
    const levelId = x.levelId ?? room?.room.room.levelId;
    if (!rects.length || !levelId) continue;
    areas.push({ id: `finding/${x.id}`, heat: 'bad', title: HEAT.bad.label, about: x.text, room: room ? { key: room.room.room.key, name: room.room.name } : null, levelId, rects: [...rects], areaMm2: rects.reduce((n, q) => n + (q.maxX - q.minX) * (q.maxY - q.minY), 0), spareMm2: 0, ideas: [], findingId: x.id, counted: false });
  }
  for (const [n, a] of operatingAreas(r.floor.facts).entries()) {
    const e = d.entities[a.id];
    const name = e?.kind === 'furniture' ? FURNITURE_DEFS[e.type].label : e?.kind === 'opening' ? OPENING_DEFS[e.type].label : '';
    const areaMm2 = a.rects.reduce((m, q) => m + (q.maxX - q.minX) * (q.maxY - q.minY), 0);
    const shut = a.blockedMm2 > 0.1 * areaMm2;
    // only the floor of the room is coloured: beside a bed at the wall there is nothing to stand on
    const rects = a.rects.flatMap((q) => onFloor(a.room.finished?.rects ?? a.room.room.rects, q));
    if (!rects.length) continue;
    areas.push({ id: `use/${n}/${a.id}`, heat: 'use', title: `${OPERATIONS[a.what].label}: ${name}`, about: `${OPERATIONS[a.what].about}${shut ? ` ${Math.round((100 * a.blockedMm2) / areaMm2)} % of it is taken by a wall or by other things.` : ''}`, room: { key: a.room.room.key, name: a.room.name }, levelId: a.levelId, rects, areaMm2: rects.reduce((m, q) => m + (q.maxX - q.minX) * (q.maxY - q.minY), 0), spareMm2: 0, ideas: [], findingId: null, counted: false });
  }
  const sums = Object.fromEntries(HEATS.map((h) => [h, 0])) as Record<Heat, number>;
  for (const a of areas) if (a.counted) sums[a.heat] += a.areaMm2;
  return { relations: relationResults(r.floor.facts).map(({ state, text }) => ({ state, text })), areas, sums, totalMm2: r.floor.totalMm2, score: r.score, places: placeScores(r).map((p) => ({ levelId: p.levelId, room: p.room && { key: p.room.room.key, name: p.room.name }, value: p.value })), account: floorAccount(d, r.floor), shares: floorShares(d), centsPerMm2: r.floor.totalMm2 > 0 ? planCost(d).totalCents / r.floor.totalMm2 : 0 };
}

/** The part of a rectangle that lies on a floor: in one piece where it is one. */
function onFloor(floor: readonly Rect[], q: Rect): Rect[] {
  const parts = split(floor, q).inside;
  if (!parts.length) return [];
  const all = { minX: Math.min(...parts.map((r) => r.minX)), maxX: Math.max(...parts.map((r) => r.maxX)), minY: Math.min(...parts.map((r) => r.minY)), maxY: Math.max(...parts.map((r) => r.maxY)) };
  const size = parts.reduce((n, r) => n + (r.maxX - r.minX) * (r.maxY - r.minY), 0);
  return size > 0.99 * (all.maxX - all.minX) * (all.maxY - all.minY) ? [all] : parts;
}

/** The colours for the plan and 3D, of the kinds that are shown. */
export function spaceOverlay(d: Design, m: SpaceMap, shown: ReadonlySet<Heat>, selected: string | null = null, room: string | null = null): ConstructionOverlay {
  const elev = levelElevationsMm(d);
  const floor = new Map(d.levels.map((l, i) => {
    const box = Object.values(d.entities).find((e) => e.kind === 'container' && e.levelId === l.id);
    return [l.id, (elev[i] ?? 0) + (box?.kind === 'container' ? floorOf(box) : 0)];
  }));
  // what lies over other areas is drawn last
  const list = m.areas.filter((a) => shown.has(a.heat) && a.rects.length && (!room || a.room?.key === room)).sort((a, b) => Number(b.counted) - Number(a.counted) || Number(a.heat === 'bad') - Number(b.heat === 'bad'));
  const parts = list.map((a) => {
    const z = floor.get(a.levelId)! + 12 + (a.counted ? 0 : 6);
    return { id: a.id, levelId: a.levelId, color: HEAT[a.heat].color, mark: HEAT[a.heat].mark, boxes: a.rects.map((r) => ({ cx: (r.minX + r.maxX) / 2, cy: (r.minY + r.maxY) / 2, hx: (r.maxX - r.minX) / 2, hy: (r.maxY - r.minY) / 2, rot: 0, z0: z, z1: z + 4 })) };
  });
  return { parts, selected: selected ? [selected] : [], opacity: 0.5 };
}
