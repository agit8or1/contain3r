/**
 * What the owner asked for in numbers (directive R2 2026-12-27, sections 1 and 20): a correction that would
 * change any of these without being asked is not made, and one that is offered says so.
 */
import type { Design } from '@contain3r/model/v4';
import type { Facts } from './facts.js';

export interface HomeCounts {
  containers: number;
  floors: number;
  bedrooms: number;
  bathrooms: number;
  /** places to sleep, wherever they stand */
  beds: number;
}
const LABELS: Readonly<Record<keyof HomeCounts, string>> = { containers: 'Containers', floors: 'Floors', bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', beds: 'Beds' };

export function homeCounts(f: Facts): HomeCounts {
  const es = Object.values(f.d.entities);
  const boxes = es.filter((e) => e.kind === 'container');
  return {
    containers: boxes.length,
    floors: new Set(boxes.map((e) => e.levelId)).size,
    bedrooms: f.rooms.filter((r) => r.kind === 'bedroom').length,
    bathrooms: f.rooms.filter((r) => r.kind === 'bathroom').length,
    beds: es.filter((e) => e.kind === 'furniture' && /^(bed|crib|bunk)/i.test(e.type)).length,
  };
}
/** “Bedrooms: 2, were 3.”, for each number that differs */
export const countChanges = (a: HomeCounts, b: HomeCounts): string[] =>
  (Object.keys(LABELS) as (keyof HomeCounts)[]).filter((k) => a[k] !== b[k]).map((k) => `${LABELS[k]}: ${b[k]}, were ${a[k]}.`);
/** everything of a design that is built, for telling whether a state was there before */
export const stateOf = (d: Design): string => {
  let h = 0x811c9dc5;
  const s = JSON.stringify([d.levels, d.spaces, Object.keys(d.entities).sort().map((k) => d.entities[k])]);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16)}-${s.length}`;
};
