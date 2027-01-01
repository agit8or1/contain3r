/**
 * A preliminary load calculation (cost directive, section 42) by the optional method for one dwelling in the National
 * Electrical Code up to the 2023 edition (220.82). Ratings are only those entered from data plates: with one missing the
 * result is a least value, never an answer. The electrician calculates and the edition adopted at the place decides.
 */
import { deviceDef, type Design } from '@contain3r/model/v4';
import { containerRect } from '@contain3r/geometry';
import { equipment } from './equipment.js';
import { circuits } from './electrical.js';

export const LOAD_METHOD = 'the optional method for a dwelling in the National Electrical Code up to the 2023 edition (220.82)';
const VA_SF = 3;
const CIRCUIT_VA = 1500;
const FIRST_VA = 10_000;
/** fed through the general circuits, or by the unit they belong to */
const GENERAL: ReadonlySet<string> = new Set(['fridge', 'washer', 'miniSplit', 'exhaustFan', 'rangeHood']);
const CLIMATE: ReadonlySet<string> = new Set(['heatPump', 'hvac']);

export interface LoadItem { id: string; label: string; place: string; /** W by its data plate; null: not entered */ watts: number | null; kind: 'fixed' | 'climate' | 'car'; why?: string }
export interface LoadEstimate {
  floorSf: number;
  lightingVa: number;
  /** kitchen and laundry circuits at 1,500 each */
  circuitVa: number;
  circuits: number;
  items: LoadItem[];
  /** after the first 10,000 in full and the rest at 40% */
  generalVa: number;
  climateVa: number;
  carVa: number;
  totalVa: number;
  amps: number;
  missing: string[];
  serviceAmps: number | null;
  /** whether the service entered carries it: null while something is missing and it does not already fail */
  enough: boolean | null;
}
export function loadEstimate(d: Design): LoadEstimate | null {
  const all = Object.values(d.entities);
  const boxes = all.filter((e) => e.kind === 'container');
  if (!boxes.length || !circuits(d).length) return null;
  const rated = d.power?.ratings ?? {};
  const kindOf = (id: string) => { const e = d.entities[id]; return e && 'type' in e ? String(e.type) : ''; };
  const items = equipment(d).filter((e) => !GENERAL.has(kindOf(e.id))).map((e): LoadItem => ({
    id: e.id, label: e.label, place: e.place,
    watts: e.energy === 'gas' ? 0 : (rated[e.id] ?? null),
    kind: CLIMATE.has(kindOf(e.id)) ? 'climate' : 'fixed',
    ...(e.energy === 'gas' ? { why: 'gas: what its controls take is small' } : e.energy === 'undecided' ? { why: 'electric or gas is not chosen' } : {}),
  }));
  for (const e of all) if (e.kind === 'device' && e.type === 'evCharger') items.push({ id: e.id, label: deviceDef(e.type).label, place: '', watts: rated[e.id] ?? null, kind: 'car' });
  const sum = (k: LoadItem['kind']) => items.filter((i) => i.kind === k).reduce((t, i) => t + (i.watts ?? 0), 0);
  const floorSf = boxes.reduce((t, c) => { const r = containerRect(c); return t + ((r.maxX - r.minX) * (r.maxY - r.minY)) / 92903.04; }, 0);
  const lightingVa = floorSf * VA_SF;
  // two for the kitchen and one for the laundry are the least the method takes; more are counted as drawn
  const n = Math.max(2, circuits(d).filter((c) => /^Kitchen/i.test(c.name) && c.poles === 1).length) + 1;
  const all1 = lightingVa + n * CIRCUIT_VA + sum('fixed');
  const generalVa = Math.min(all1, FIRST_VA) + Math.max(0, all1 - FIRST_VA) * 0.4;
  const totalVa = generalVa + sum('climate') + sum('car');
  const missing = items.filter((i) => i.watts === null).map((i) => i.label);
  const amps = totalVa / 240;
  const serviceAmps = d.power?.serviceAmps ?? null;
  return {
    floorSf, lightingVa, circuitVa: n * CIRCUIT_VA, circuits: n, items, generalVa, climateVa: sum('climate'), carVa: sum('car'), totalVa, amps, missing, serviceAmps,
    enough: serviceAmps === null ? null : amps > serviceAmps ? false : missing.length ? null : true,
  };
}
