/**
 * What the owner asked for in numbers (directive R2 2026-12-27, sections 1 and 20): a correction that would
 * change any of these without being asked is not made, and one that is offered says so.
 */
import { bathroomCount, bathroomSort, bedsIn, type Design } from '@contain3r/model/v4';
import type { Facts } from './facts.js';

export interface HomeCounts {
  containers: number;
  floors: number;
  bedrooms: number;
  bathrooms: number;
  /** places to sleep, wherever they stand */
  beds: number;
  /** rooms the owner locked, and what is in and around each: any difference is a change nobody may make for them */
  locked?: Readonly<Record<string, { name: string; is: string }>>;
}
type Counted = Exclude<keyof HomeCounts, 'locked'>;
const LABELS: Readonly<Record<Counted, string>> = { containers: 'Containers', floors: 'Floors', bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', beds: 'Beds' };

/** size, furniture, doors and windows of a room: not its wiring, which may be laid out again */
const asItIs = (r: Facts['rooms'][number]): string => {
  const b = r.room.bounds;
  const place = r.furniture.map((e) => [e.id, e.type, e.cx, e.cy, e.rot].join()).sort();
  const ways = r.openings.map((o) => [o.o.id, o.o.type, o.o.widthMm, o.o.heightMm, o.o.sillMm, Math.round(o.at.x), Math.round(o.at.y)].join()).sort();
  return JSON.stringify([[b.minX, b.minY, b.maxX, b.maxY, r.room.areaMm2].map(Math.round), place, ways]);
};
const lockedRooms = (f: Facts): HomeCounts['locked'] => {
  const keys = Object.keys(f.d.spaces).filter((k) => f.d.spaces[k]!.locked);
  if (!keys.length) return undefined;
  const at = new Map(f.rooms.map((r) => [r.room.key, r]));
  return Object.fromEntries(keys.flatMap((k) => { const r = at.get(k); return r ? [[k, { name: r.name, is: asItIs(r) }]] : []; }));
};
/** “Bath is locked and would change.”, for each locked room that would not stay as it is */
export const lockedChanges = (a: HomeCounts, b: HomeCounts): string[] => Object.entries(a.locked ?? {}).filter(([k, r]) => b.locked?.[k]?.is !== r.is).map(([, r]) => `${r.name} is locked and would change.`);

/** “2 full, 1 half”: what the bathrooms of the home are, the same on every screen and in every document */
export const bathroomsText = (s: { rooms: readonly { use: string; furniture: readonly { type: string }[] }[] }): string => {
  const sorts = s.rooms.filter((r) => r.use === 'bathroom').map((r) => bathroomSort(r.furniture.map((e) => e.type)));
  return sorts.length ? bathroomCount(sorts) : 'none';
};

export function homeCounts(f: Facts): HomeCounts {
  const es = Object.values(f.d.entities);
  const boxes = es.filter((e) => e.kind === 'container');
  const locked = lockedRooms(f);
  return {
    containers: boxes.length,
    floors: new Set(boxes.map((e) => e.levelId)).size,
    bedrooms: f.rooms.filter((r) => r.kind === 'bedroom').length,
    bathrooms: f.rooms.filter((r) => r.kind === 'bathroom').length,
    ...(locked ? { locked } : {}),
    beds: es.reduce((n, e) => n + (e.kind === 'furniture' ? bedsIn(e.type) : 0), 0),
  };
}
/** “Bedrooms: 2, were 3.”, for each number that differs */
export const countChanges = (a: HomeCounts, b: HomeCounts): string[] => [
  ...(Object.keys(LABELS) as Counted[]).filter((k) => a[k] !== b[k]).map((k) => `${LABELS[k]}: ${b[k]}, were ${a[k]}.`),
  ...lockedChanges(a, b),
];
/** everything of a design that is built, for telling whether a state was there before */
export const stateOf = (d: Design): string => {
  let h = 0x811c9dc5;
  const s = JSON.stringify([d.levels, d.spaces, Object.keys(d.entities).sort().map((k) => d.entities[k])]);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16)}-${s.length}`;
};
