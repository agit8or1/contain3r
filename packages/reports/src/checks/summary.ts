/** What a correction changes, in the order an owner asks for it (directive R2 2026-12-27, section 27); a group with nothing in it is said too. */
import { DEVICE_DEFS, FURNITURE_DEFS, OPENING_DEFS, type Design, type Entity } from '@contain3r/model/v4';
import { changesBetween } from './correct.js';
import { designFacts } from './facts.js';

export const CHANGE_GROUPS = {
  objects: 'Furniture and fixtures',
  walls: 'Walls and containers',
  openings: 'Doors, windows and openings',
  utilities: 'Electrical, heating and air',
  other: 'Outdoors and the rest',
} as const;
export type ChangeGroup = keyof typeof CHANGE_GROUPS;
const groupOf = (e: Entity): ChangeGroup => (e.kind === 'furniture' ? 'objects' : e.kind === 'wall' || e.kind === 'container' ? 'walls' : e.kind === 'opening' || e.kind === 'join' ? 'openings' : e.kind === 'device' ? 'utilities' : 'other');
const named = (e: Entity) => (e.kind === 'furniture' ? FURNITURE_DEFS[e.type].label : e.kind === 'opening' ? OPENING_DEFS[e.type].label : e.kind === 'device' ? DEVICE_DEFS[e.type].label : e.kind === 'wall' ? 'Wall' : e.kind === 'container' ? e.label || 'Container' : e.kind === 'join' ? 'Opening between containers' : 'Part');

export interface ChangeSummary {
  group: ChangeGroup;
  label: string;
  texts: string[];
}
export function changeSummary(a: Design, next: Design): ChangeSummary[] {
  // a design that came from a file or a copy has the same parts as other objects
  const ids = changedIds(a, next);
  const b: Design = { ...next, entities: Object.fromEntries(Object.entries(next.entities).map(([id, e]) => [id, ids.has(id) ? e : a.entities[id]!])) };
  const by = new Map<ChangeGroup, string[]>((Object.keys(CHANGE_GROUPS) as ChangeGroup[]).map((g) => [g, []]));
  for (const c of changesBetween(a, b, designFacts(a))) {
    if (c.kind === 'remove') continue; // by kind below
    const e = b.entities[c.id];
    by.get(e ? groupOf(e) : 'utilities')!.push(c.text);
  }
  const gone = new Map<string, { group: ChangeGroup; n: number }>();
  for (const [id, e] of Object.entries(a.entities)) {
    if (b.entities[id]) continue;
    const k = named(e);
    const g = gone.get(k) ?? { group: groupOf(e), n: 0 };
    g.n++;
    gone.set(k, g);
  }
  for (const [k, { group, n }] of gone) by.get(group)!.push(n > 1 ? `${n} × ${k.toLowerCase()} taken away` : `${k} taken away`);
  return [...by].map(([group, texts]) => ({ group, label: CHANGE_GROUPS[group], texts }));
}
/** ids of what is different, for marking it in both pictures */
export const changedIds = (a: Design, b: Design): Set<string> =>
  new Set([...Object.keys(a.entities), ...Object.keys(b.entities)].filter((id) => a.entities[id] !== b.entities[id] && JSON.stringify(a.entities[id]) !== JSON.stringify(b.entities[id])));
