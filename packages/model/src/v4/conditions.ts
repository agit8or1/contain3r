/**
 * Conditions at the building site (blueprint directive §6): what the engineer, the building
 * department and the utilities say about the place. Contain3r looks none of it up and derives no
 * size from it: a value is what a person entered, with where it came from. A value without an
 * official or engineer's source is shown as not verified. Never changes geometry, quantities or costs.
 */
import * as z from 'zod/mini';
import { documentFileSchema, type DocumentFile } from './structure.js';

export const CONDITION_SOURCES = ['own', 'official', 'engineer'] as const;
export type ConditionSource = (typeof CONDITION_SOURCES)[number];
export const CONDITION_SOURCE_LABELS: Readonly<Record<ConditionSource, string>> = {
  own: 'My own entry, not verified',
  official: 'Building department, survey or utility',
  engineer: 'Engineer’s document',
};
export const CONDITION_GROUPS = { place: 'Place', ground: 'Ground', loads: 'Wind, snow and earthquake', water: 'Flood', lot: 'Lot', utilities: 'Utilities' } as const;
export type ConditionGroup = keyof typeof CONDITION_GROUPS;

type Def = { group: ConditionGroup; label: string } & ({ type: 'text'; hint?: string } | { type: 'number'; unit: string; min: number; max: number; step: number } | { type: 'choice'; options: readonly string[] });
const text = (group: ConditionGroup, label: string, hint?: string) => ({ group, label, type: 'text' as const, ...(hint ? { hint } : {}) });
const number = (group: ConditionGroup, label: string, unit: string, min: number, max: number, step = 1) => ({ group, label, type: 'number' as const, unit, min, max, step });
const choice = (group: ConditionGroup, label: string, ...options: string[]) => ({ group, label, type: 'choice' as const, options });

/** every condition, in the order it is asked for and printed */
export const CONDITIONS = {
  location: text('place', 'Location', 'Town, county and state; no street address is needed'),
  jurisdiction: text('place', 'Building department', 'City or county that gives the permit'),
  localCode: text('place', 'Local changes to the building code', 'What the building department names, or “none”'),
  costIndexPct: number('place', 'Building costs here, against the national average (100)', '%', 50, 300),
  materialPct: number('place', 'Prices of materials alone here, against the national average (100)', '%', 50, 300),
  depotMi: number('place', 'Way to the place the containers come from', 'mi', 0, 5000),
  facingDeg: number('place', 'Where the top of the plan faces, clockwise from true north', '°', 0, 359),
  soil: text('ground', 'Soil', 'As the soil report or survey names it'),
  geotech: text('ground', 'Soil report', 'Report number and date'),
  frostIn: number('ground', 'Frost depth', 'in', 0, 120),
  slopePct: number('ground', 'Slope of the ground', '%', 0, 100, 0.5),
  gradeFt: number('ground', 'Ground elevation at the house', 'ft', -500, 15000, 0.1),
  floorFt: number('ground', 'Finished floor elevation', 'ft', -500, 15000, 0.1),
  windMph: number('loads', 'Design wind speed', 'mph', 0, 300),
  exposure: choice('loads', 'Wind exposure category', 'B', 'C', 'D'),
  debrisRegion: choice('loads', 'In a region of flying debris in storms', 'Yes', 'No'),
  hurricaneZone: choice('loads', 'In the high-velocity hurricane zone (Florida)', 'Yes', 'No'),
  snowPsf: number('loads', 'Ground snow load', 'psf', 0, 500),
  seismic: choice('loads', 'Seismic design category', 'A', 'B', 'C', 'D0', 'D1', 'D2', 'E', 'F'),
  floodZone: text('water', 'Flood zone', 'As the flood map names it'),
  floodFt: number('water', 'Design flood elevation', 'ft', -500, 15000, 0.1),
  freeboardFt: number('water', 'Height asked above the flood elevation', 'ft', 0, 20, 0.1),
  coastMi: number('place', 'Distance to salt water', 'mi', 0, 3000, 0.1),
  termites: text('ground', 'Protection against termites', 'Treatment or barrier the building department accepts'),
  lotSf: number('lot', 'Lot size', 'sq ft', 100, 100_000_000),
  setbacks: text('lot', 'Setbacks', 'Front, rear and sides'),
  easements: text('lot', 'Easements', 'Or “none”, when the survey says so'),
  access: text('lot', 'Truck and crane access'),
  gateFt: number('lot', 'Narrowest place on the way in (gate, trees, bridge)', 'ft', 1, 200, 0.1),
  overheadFt: number('lot', 'Lowest wire or branch over the way in', 'ft', 1, 200, 0.1),
  craneFt: number('lot', 'Nearest the middle of the crane can stand to the home', 'ft', 0, 300, 0.5),
  drainage: text('lot', 'Where rain water goes'),
  waterSupply: choice('utilities', 'Water', 'Public, at the lot', 'Public, to be extended', 'Well', 'None yet'),
  sewer: choice('utilities', 'Sewer', 'Public, at the lot', 'Public, to be extended', 'Septic system', 'None yet'),
  sewerFt: number('utilities', 'Elevation of the sewer or septic inlet, bottom of the pipe', 'ft', -500, 15000, 0.1),
  sewerAwayFt: number('utilities', 'Length of pipe from the home to that inlet', 'ft', 0, 5000, 1),
  power: choice('utilities', 'Electricity', 'At the lot', 'To be extended', 'Off grid', 'None yet'),
  gas: choice('utilities', 'Gas', 'Public, at the lot', 'Tank', 'Not used'),
} as const satisfies Record<string, Def>;
export type ConditionId = keyof typeof CONDITIONS;
export const CONDITION_IDS = Object.keys(CONDITIONS) as ConditionId[];
/** asked when a home is started: what decides the foundation, the tie-downs, and where pipes and wires come in */
export const FIRST_CONDITIONS = ['location', 'soil', 'slopePct', 'gradeFt', 'floorFt', 'floodZone', 'windMph', 'exposure', 'drainage', 'waterSupply', 'sewer', 'power', 'access', 'facingDeg'] as const satisfies readonly ConditionId[];
export const conditionDef = (id: ConditionId): Def => CONDITIONS[id];

export interface Condition {
  value: string | number;
  source: ConditionSource;
  /** the document or person it comes from */
  reference?: string;
  /** the document itself: its name, size and fingerprint, and where the server keeps it */
  file?: DocumentFile;
}
export type SiteConditions = Partial<Record<ConditionId, Condition>>;

const ref = z.optional(z.string().check(z.minLength(1), z.maxLength(300)));
const entry = (d: Def) =>
  z.object({
    value: d.type === 'number' ? z.number().check(z.gte(d.min), z.lte(d.max)) : d.type === 'choice' ? z.enum(d.options as [string, ...string[]]) : z.string().check(z.minLength(1), z.maxLength(300)),
    source: z.enum(CONDITION_SOURCES),
    reference: ref,
    file: z.optional(documentFileSchema),
  });
const SCHEMAS = Object.fromEntries(CONDITION_IDS.map((id) => [id, entry(CONDITIONS[id])])) as Record<ConditionId, ReturnType<typeof entry>>;

/** One entry, checked; the reason when it cannot be used. */
export function parseCondition(id: string, raw: unknown): { ok: true; value: Condition } | { ok: false; error: string } {
  if (!Object.hasOwn(CONDITIONS, id)) return { ok: false, error: 'not a site condition' };
  const r = SCHEMAS[id as ConditionId].safeParse(raw);
  return r.success ? { ok: true, value: r.data as Condition } : { ok: false, error: r.error.issues.map((i) => i.message).join('; ') };
}
export const conditionText = (id: ConditionId, c: Condition): string => {
  const d = conditionDef(id);
  return d.type === 'number' ? `${c.value} ${d.unit}` : String(c.value);
};
/** The files attached to the conditions, each once: a survey often answers several. */
export const conditionFiles = (c: SiteConditions): DocumentFile[] => [...new Map(CONDITION_IDS.flatMap((id) => (c[id]?.file ? [[c[id].file.sha256, c[id].file] as const] : []))).values()];
/** What the entries say against each other; compared only when both are entered. */
export function conditionProblems(c: SiteConditions): string[] {
  const n = (id: ConditionId) => (typeof c[id]?.value === 'number' ? (c[id]!.value as number) : null);
  const [floor, grade, flood, above] = [n('floorFt'), n('gradeFt'), n('floodFt'), n('freeboardFt')];
  const out: string[] = [];
  if (floor !== null && grade !== null && floor <= grade) out.push('The finished floor is not above the ground at the house.');
  if (floor !== null && flood !== null && floor < flood) out.push('The finished floor is below the design flood elevation.');
  else if (floor !== null && flood !== null && above && floor < flood + above) out.push(`The finished floor is ${Math.round((floor - flood) * 100) / 100} ft above the design flood elevation; ${above} ft are asked for.`);
  return out;
}
