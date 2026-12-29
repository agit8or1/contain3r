/**
 * Change one or a few things of a home that exists (owner request 2026-12-29: "this way it can change just one or more
 * things on an existing design"). Each change is worked out on top of the one before, by the same rules as in its own
 * dialog. The design given is never changed: the page shows the result, and applies it as one step that can be undone.
 */
import { EXTERIOR_LOOKS, FINISHES, FINISH_SURFACES, FINISH_SURFACE_LABELS, PAINT_COLORS, finishSurfacesOf, type Design, type Entity, type FinishChoice, type FinishSurface, type Finishes } from '@contain3r/model/v4';
import { largestShowers } from './shower-size.js';
import { SPACE_LEVELS, improvingSpace, type SpaceLevel } from './space-steps.js';
import { withStorageUnits, type StorageWish } from './storage-unit.js';

export interface HomeWishes {
  /** every shower as large as its room takes without anything else moving */
  showers?: boolean;
  /** a better use of the floor, by how much may change */
  space?: SpaceLevel;
  units?: readonly StorageWish[];
  /** the same finish on every container */
  finishes?: Finishes;
}
export type HomeChangeKind = 'showers' | 'space' | 'units' | 'finishes';
export const HOME_CHANGES: Readonly<Record<HomeChangeKind, string>> = {
  showers: 'Bigger showers',
  space: 'Better use of the floor',
  units: 'Storage container or secure room',
  finishes: 'Finishes and colors',
};
export interface HomeChange {
  kind: HomeChangeKind;
  /** what was changed, in words */
  done: string[];
  /** what was asked for and could not be done, with the reason */
  not: string[];
}
export interface ChangedHome {
  design: Design;
  changes: HomeChange[];
}

const NOT = /^Not placed: /;
export const wishesFor = (w: HomeWishes): HomeChangeKind[] => [
  ...(w.showers ? ['showers' as const] : []),
  ...(w.space ? ['space' as const] : []),
  ...(w.units?.length ? ['units' as const] : []),
  ...(w.finishes && FINISH_SURFACES.some((s) => w.finishes![s]) ? ['finishes' as const] : []),
];

export function* changingHome(d: Design, w: HomeWishes): Generator<string, ChangedHome> {
  let design = d;
  const changes: HomeChange[] = [];
  for (const kind of wishesFor(w)) {
    const c: HomeChange = { kind, done: [], not: [] };
    if (kind === 'showers') {
      const r = yield* largestShowers(design);
      design = r.design;
      c.done.push(...r.changes);
      if (!r.changes.length) c.not.push('No shower can be larger without moving something else. Locked showers and bathtubs are left as they are.');
    } else if (kind === 'space') {
      const r = yield* improvingSpace(design, SPACE_LEVELS[w.space!].kinds);
      design = r.next;
      c.done.push(...r.steps.map((s) => s.label));
      if (!r.steps.length) c.not.push('Nothing was found that uses the floor better.');
    } else if (kind === 'units') {
      const r = yield* withStorageUnits(design, w.units!);
      design = r.design;
      for (const t of r.changes) (NOT.test(t) ? c.not : c.done).push(t);
    } else {
      yield 'the finishes';
      for (const s of FINISH_SURFACES) {
        const choice = w.finishes![s];
        if (!choice) continue;
        const n = finished(design, s, choice);
        design = n.design;
        const what = `${FINISH_SURFACE_LABELS[s]}: ${finishName(s, choice)}`;
        if (n.changed) c.done.push(`${what}, on ${n.changed} container${n.changed === 1 ? '' : 's'}`);
        else c.not.push(`${what}: every container has it already, or is locked.`);
      }
    }
    changes.push(c);
  }
  return { design, changes };
}

/** the finish in words, with the name of its color where it has one */
function finishName(s: FinishSurface, c: FinishChoice): string {
  const look = s === 'exterior' && EXTERIOR_LOOKS.find(([, x]) => x.id === c.id && x.color === c.color);
  if (look) return look[0];
  const color = c.color && (PAINT_COLORS.find(([hex]) => hex === c.color)?.[1].toLowerCase() ?? c.color);
  return color ? `${c.id === 'paint-white' ? 'Paint' : FINISHES[c.id].label}, ${color}` : FINISHES[c.id].label;
}
function finished(d: Design, s: FinishSurface, choice: NonNullable<Finishes[FinishSurface]>): { design: Design; changed: number } {
  let changed = 0;
  const entities = Object.fromEntries(
    Object.entries(d.entities).map(([id, e]): [string, Entity] => {
      if (e.kind !== 'container' || e.locked || !finishSurfacesOf(e).includes(s)) return [id, e];
      const now = e.finishes?.[s];
      if (now?.id === choice.id && now.color === choice.color) return [id, e];
      changed++;
      return [id, { ...e, finishes: { ...e.finishes, [s]: { ...choice } } }];
    }),
  );
  return changed ? { design: { ...d, entities }, changed } : { design: d, changed };
}
