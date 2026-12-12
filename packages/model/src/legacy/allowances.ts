/**
 * Placeholder allowances.
 *
 * These are the rates hardcoded in the original Oasis Container Home Studio.
 * They have NO supplier, date, location or verification. Under the project rule
 * "Never invent material prices", they are presented only as editable,
 * unsourced placeholder allowances, never as an estimate or quote
 * (docs/adr/0002-legacy-price-placeholders.md).
 *
 * Money is integer US cents.
 */
import { CONTAINERS, OPENINGS, OUTDOOR, WALLS } from './catalog.js';

export type AllowanceUnit = 'ea' | 'lf' | 'sf';
export type AllowanceSource = 'legacy-placeholder' | 'user';

export interface Allowance {
  label: string;
  unit: AllowanceUnit;
  rateCents: number;
  source: AllowanceSource;
  /** ISO timestamp of the last user edit */
  updatedAt?: string;
}
export type AllowanceTable = Record<string, Allowance>;

const ph = (label: string, unit: AllowanceUnit, dollars: number): Allowance => ({
  label,
  unit,
  rateCents: Math.round(dollars * 100),
  source: 'legacy-placeholder',
});

/** Original values, verbatim (index.html @ fdb21fb, lines 388-454, 1369). */
const ORIGINAL: Record<string, Allowance> = {
  'container.20std': ph(CONTAINERS['20std'].label, 'ea', 3500),
  'container.20hc': ph(CONTAINERS['20hc'].label, 'ea', 4200),
  'container.40std': ph(CONTAINERS['40std'].label, 'ea', 5500),
  'container.40hc': ph(CONTAINERS['40hc'].label, 'ea', 6500),
  'opening.door': ph(OPENINGS.door.label, 'ea', 800),
  'opening.doubleDoor': ph(OPENINGS.doubleDoor.label, 'ea', 1600),
  'opening.slidingDoor': ph(OPENINGS.slidingDoor.label, 'ea', 1900),
  'opening.window': ph(OPENINGS.window.label, 'ea', 500),
  'opening.largeWindow': ph(OPENINGS.largeWindow.label, 'ea', 900),
  'opening.picWindow': ph(OPENINGS.picWindow.label, 'ea', 1800),
  'wall.interior': ph(WALLS.interior.label, 'lf', 55),
  'wall.partition': ph(WALLS.partition.label, 'lf', 35),
  'outdoor.deck': ph(OUTDOOR.deck.label, 'sf', 35),
  'outdoor.patio': ph(OUTDOOR.patio.label, 'sf', 18),
  'outdoor.stairs': ph(OUTDOOR.stairs.label, 'ea', 1200),
  'outdoor.roofFlat': ph(OUTDOOR.roofFlat.label, 'sf', 12),
  'outdoor.roofPitched': ph(OUTDOOR.roofPitched.label, 'sf', 18),
  'finish.interior': ph('Interior finish (per sf of container footprint)', 'sf', 80),
};

export const ALLOWANCE_KEYS = Object.freeze(Object.keys(ORIGINAL));

export function defaultAllowances(): AllowanceTable {
  return structuredCloneSafe(ORIGINAL);
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export const ALLOWANCE_DISCLAIMER =
  'Unsourced placeholder allowances carried over from the original tool. ' +
  'They have no supplier, date or location and are NOT an estimate or a quote. ' +
  'Edit them or replace them with supplier quotes before relying on any total.';
