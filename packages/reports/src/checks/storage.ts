/**
 * Where things are kept (space-planning directive 2026-12-28, section 13): what is drawn, whether a person can stand
 * at it, how much it is for the people who live there, and where what is missing would fit. A place offered was
 * checked with the whole design: it causes no new problem. Works on copies.
 */
import { inText, FURNITURE_DEFS, OUTDOOR_DEFS, frontSize, levelHeightsMm, type Design, type FurnitureEntity, type FurnitureType } from '@contain3r/model/v4';
import { entityRect, intersectionArea, type Rect } from '@contain3r/geometry';
import { resettled } from '../space/arrange.js';
import { peopleOf } from '../space/targets.js';
import { follow, newProblems } from './correct.js';
import { designFacts, noStanding, type Facts, type RoomFacts } from './facts.js';
import { findings, type Finding } from './findings.js';

/** comfortable floor under closets and shelves for each person: the value the score uses as well */
export const STORAGE_EACH_MM2 = 0.6e6;
export const STORAGE_USES = {
  clothes: { label: 'Clothes' },
  food: { label: 'Food' },
  house: { label: 'Linen, coats and cleaning things' },
  books: { label: 'Books and papers' },
} as const;
export type StorageUse = keyof typeof STORAGE_USES;
const KEEPS = /^(closet|pantry|dresser|bookshelf|filingCab|storageShelves)$/;

export interface StorageItem {
  id: string;
  type: FurnitureType;
  label: string;
  use: StorageUse;
  room: string;
  areaMm2: number;
  /** outside size, from the floor to its top */
  volumeMm3: number;
  /** somebody can stand before it: only these are counted */
  reached: boolean;
  /** what is usual inside a piece of this size, planning values: the product decides */
  shelfMm: number;
  railMm: number;
  drawers: number;
}
export interface StoragePlace {
  id: string;
  use: StorageUse;
  label: string;
  why: string;
  item: FurnitureEntity;
}
export interface StoragePlan {
  items: StorageItem[];
  areaMm2: number;
  volumeMm3: number;
  /** of what can be reached: running length of shelves and rails, and drawers */
  inside: { shelfMm: number; railMm: number; drawers: number };
  people: number;
  wantMm2: number;
  /** kinds with no place at all, of those a home needs */
  missing: StorageUse[];
  places: StoragePlace[];
  /** wanted, and no free place found */
  nowhere: string[];
  /** the part of a flight's underside that is high enough, floor by floor */
  underStairs: { levelId: string; areaMm2: number }[];
  remarks: string[];
}

/** Usual inside: shelves over each other a person reaches, whether clothes hang in it, drawers. */
const INSIDE: Readonly<Record<string, { shelves: number; rail?: boolean; drawers?: number }>> = {
  closet: { shelves: 1, rail: true },
  pantry: { shelves: 5 },
  bookshelf: { shelves: 5 },
  storageShelves: { shelves: 5 },
  dresser: { shelves: 0, drawers: 6 },
  filingCab: { shelves: 0, drawers: 4 },
};
const useOf = (r: RoomFacts, e: FurnitureEntity): StorageUse =>
  e.type === 'pantry' ? 'food' : /^(bookshelf|filingCab)$/.test(e.type) ? 'books' : r.sleeps ? 'clothes' : 'house';

export function storageItems(f: Facts): StorageItem[] {
  return f.rooms.flatMap((r) => {
    const none = new Set(noStanding(f, r).map((e) => e.id));
    return r.furniture.filter((e) => KEEPS.test(e.type)).map((e) => {
      const def = FURNITURE_DEFS[e.type];
      const areaMm2 = def.widthMm * def.depthMm;
      return { id: e.id, type: e.type, label: def.label, use: useOf(r, e), room: r.name, areaMm2, volumeMm3: areaMm2 * def.heightMm, reached: !none.has(e.id), shelfMm: INSIDE[e.type]!.shelves * frontSize(e.type).acrossMm, railMm: INSIDE[e.type]!.rail ? frontSize(e.type).acrossMm : 0, drawers: INSIDE[e.type]!.drawers ?? 0 };
    });
  });
}

/** Under a flight, where it is at least this high; what is lower is not counted. */
const UNDER_MM = 1219;
function underStairs(d: Design): StoragePlan['underStairs'] {
  const heights = levelHeightsMm(d);
  return Object.values(d.entities).flatMap((e) => {
    if (e.kind !== 'outdoor' || e.type !== 'stairsInterior') return [];
    const q = entityRect(d, e)!;
    const i = d.levels.findIndex((l) => l.id === e.levelId);
    const rise = heights[i] ?? OUTDOOR_DEFS[e.type].heightMm;
    const share = Math.max(0, 1 - UNDER_MM / rise);
    const taken = Object.values(d.entities).some((x) => x.kind === 'furniture' && x.levelId === e.levelId && intersectionArea(entityRect(d, x)!, q) > 1e4);
    return taken || !share ? [] : [{ levelId: e.levelId, areaMm2: (q.maxX - q.minX) * (q.maxY - q.minY) * share }];
  });
}

const middle = (r: Rect) => ({ x: (r.minX + r.maxX) / 2, y: (r.minY + r.maxY) / 2 });
/** An item in a room, near a point, with its back at a wall and room before it. */
function placed(d: Design, r: RoomFacts, type: FurnitureType, id: string, near: { x: number; y: number }): FurnitureEntity | null {
  const e: FurnitureEntity = { id, kind: 'furniture', levelId: r.room.levelId, type, cx: near.x, cy: near.y, rot: 0 };
  return resettled(d, { ...r, furniture: [...r.furniture, e] }, new Set([id]))?.[0] ?? null;
}

/** Looks for what is missing, one kind at a time, each checked with the whole design. */
export function* storing(d: Design): Generator<string, StoragePlan> {
  yield 'what is there';
  const f = designFacts(d);
  const items = storageItems(f);
  const good = items.filter((x) => x.reached);
  const people = peopleOf(d).home;
  const areaMm2 = good.reduce((n, x) => n + x.areaMm2, 0);
  const cooks = f.rooms.filter((r) => r.furniture.some((e) => e.type === 'stove'));
  const beds = f.rooms.filter((r) => r.sleeps);
  const has = (u: StorageUse) => good.some((x) => x.use === u);
  const missing: StorageUse[] = [...(cooks.length && !has('food') ? (['food'] as const) : []), ...(beds.length && !has('clothes') ? (['clothes'] as const) : []), ...(beds.length && !has('house') ? (['house'] as const) : [])];

  const door = f.openings.find((o) => o.outside && o.passage && o.o.levelId === d.levels[0]?.id);
  const toilets = f.rooms.flatMap((r) => r.furniture.filter((e) => /^toilet/.test(e.type)));
  const wants: { id: string; use: StorageUse; type: FurnitureType; label: string; why: string; rooms: RoomFacts[]; near: (r: RoomFacts) => { x: number; y: number } }[] = [];
  const common = f.rooms.filter((r) => !r.sleeps && r.kind !== 'bathroom');
  if (missing.includes('food')) wants.push({ id: 'pantry', use: 'food', type: 'pantry', label: 'A pantry cabinet', why: 'Nowhere to keep food but in the counters.', rooms: cooks, near: (r) => { const e = r.furniture.find((x) => x.type === 'fridge') ?? r.furniture.find((x) => x.type === 'stove')!; return { x: e.cx, y: e.cy }; } });
  for (const r of beds) if (!good.some((x) => x.use === 'clothes' && r.furniture.some((e) => e.id === x.id))) wants.push({ id: `clothes/${r.room.key}`, use: 'clothes', type: 'closet', label: 'A closet', why: 'Nowhere to keep clothes.', rooms: [r], near: () => r.room.labelAt });
  if (beds.length && !has('house')) {
    if (door) wants.push({ id: 'coats', use: 'house', type: 'closet', label: 'A closet for coats and cleaning things', why: 'Nothing near the way in to hang a coat.', rooms: common.filter((r) => r.room === door.a || r.room === door.b), near: () => door.at });
    wants.push({ id: 'linen', use: 'house', type: 'closet', label: 'A closet for linen and towels', why: 'Sheets and towels have no place outside the bedrooms.', rooms: common, near: () => (toilets[0] ? { x: toilets[0].cx, y: toilets[0].cy } : middle(common[0]!.room.bounds)) });
  }
  const places: StoragePlace[] = [];
  const nowhere: string[] = [];
  // each is looked for beside those before it, so that all of them can be added
  let cur = d;
  let facts = f;
  let was: Finding[] | null = null;
  for (const w of wants) {
    yield w.label;
    let found: StoragePlace | null = null;
    for (const q of w.rooms) {
      const r = facts.rooms.find((x) => x.room.key === q.room.key) ?? q;
      if (r.room.tag.locked) continue;
      const id = `store-${w.id.replace(/[^a-z0-9]+/gi, '-')}`;
      if (d.entities[id]) continue;
      const item = placed(cur, r, w.type, id, w.near(r));
      if (!item) continue;
      was ??= findings(cur);
      const next = follow(cur, { ...cur, entities: { ...cur.entities, [id]: item } });
      const after = findings(next);
      if (newProblems(was, after).length) continue;
      [cur, was, facts] = [next, after, designFacts(next)];
      found = { id: w.id, use: w.use, label: `${w.label} in ${r.name}`, why: w.why, item };
      break;
    }
    if (found) places.push(found);
    else nowhere.push(w.use === 'clothes' ? `${w.label} in ${w.rooms[0]!.name}` : w.label);
  }

  const remarks: string[] = [];
  const shut = items.filter((x) => !x.reached);
  if (shut.length) remarks.push(`Not counted, because nobody can stand before it: ${shut.map((x) => `${inText(x.label)} in ${x.room}`).join(', ')}.`);
  // tools, bicycles, garden and seasonal things: a room for them that is entered from outside or from a hall
  const kept = f.rooms.filter((r) => !r.sleeps && r.kind !== 'bathroom' && /garage|workshop|shed|storage|store|utility|mudroom/i.test(`${r.room.tag.use} ${r.name}`));
  if (beds.length) {
    const outside = kept.filter((r) => r.openings.some((o) => o.outside && o.passage));
    if (outside.length) remarks.push(`Tools, bicycles, garden and seasonal things: ${outside.map((r) => r.name).join(', ')}, with a door of its own to the outside.`);
    else if (kept.length) remarks.push(`Seasonal things: ${kept.map((r) => r.name).join(', ')}. For bicycles and garden tools it has no door to the outside.`);
    else remarks.push('Nothing is drawn for tools, bicycles, garden and seasonal things. A garage, a shed or a 10 ft container beside the home would take them; the closets above are counted without them.');
  }
  const wet = f.rooms.filter((r) => r.kind === 'bathroom' && r.furniture.some((e) => /^(closet|dresser|bookshelf|pantry)$/.test(e.type)));
  if (wet.length) remarks.push(`Steam gets into what is kept in ${wet.map((r) => r.name).join(', ')}: a fan, and doors that close.`);
  return { items, areaMm2, volumeMm3: good.reduce((n, x) => n + x.volumeMm3, 0), inside: { shelfMm: good.reduce((n, x) => n + x.shelfMm, 0), railMm: good.reduce((n, x) => n + x.railMm, 0), drawers: good.reduce((n, x) => n + x.drawers, 0) }, people, wantMm2: people * STORAGE_EACH_MM2, missing, places, nowhere, underStairs: underStairs(d), remarks };
}
export function storagePlan(d: Design): StoragePlan {
  const g = storing(d);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
