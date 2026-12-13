/**
 * Units of measure for products, prices and quantities.
 *
 * Only DEFINITIONAL conversion factors are built in (exact by definition: 1 in = 25.4 mm,
 * 1 lb = 453.59237 g, 1 US gal = 231 in³, a roofing square = 100 sf, a board foot = 144 in³).
 * Conversions between dimensions (sheets → square feet, bags → cubic feet) are never built in:
 * they need a coverage or content value from the product's own documentation (see sell units).
 */
import { z } from 'zod';

export type Dimension = 'count' | 'length' | 'area' | 'volume' | 'mass';

const IN = 25.4; // mm, exact
const FT = 12 * IN;
const YD = 3 * FT;
const LB = 453.59237; // g, exact

/** factor = base units per 1 unit (base: ea, mm, mm², mm³, g) */
export const UNITS = {
  ea: { dimension: 'count', factor: 1, label: 'each' },
  pr: { dimension: 'count', factor: 2, label: 'pair' },
  dz: { dimension: 'count', factor: 12, label: 'dozen' },
  mm: { dimension: 'length', factor: 1, label: 'mm' },
  cm: { dimension: 'length', factor: 10, label: 'cm' },
  m: { dimension: 'length', factor: 1000, label: 'm' },
  in: { dimension: 'length', factor: IN, label: 'in' },
  ft: { dimension: 'length', factor: FT, label: 'ft' },
  lf: { dimension: 'length', factor: FT, label: 'linear ft' },
  yd: { dimension: 'length', factor: YD, label: 'yd' },
  mm2: { dimension: 'area', factor: 1, label: 'mm²' },
  m2: { dimension: 'area', factor: 1e6, label: 'm²' },
  in2: { dimension: 'area', factor: IN * IN, label: 'sq in' },
  sf: { dimension: 'area', factor: FT * FT, label: 'sq ft' },
  sy: { dimension: 'area', factor: YD * YD, label: 'sq yd' },
  sq: { dimension: 'area', factor: 100 * FT * FT, label: 'roofing square (100 sq ft)' },
  mm3: { dimension: 'volume', factor: 1, label: 'mm³' },
  L: { dimension: 'volume', factor: 1e6, label: 'L' },
  m3: { dimension: 'volume', factor: 1e9, label: 'm³' },
  in3: { dimension: 'volume', factor: IN * IN * IN, label: 'cu in' },
  cf: { dimension: 'volume', factor: FT * FT * FT, label: 'cu ft' },
  cy: { dimension: 'volume', factor: YD * YD * YD, label: 'cu yd' },
  gal: { dimension: 'volume', factor: 231 * IN * IN * IN, label: 'US gal' },
  bf: { dimension: 'volume', factor: 144 * IN * IN * IN, label: 'board ft' },
  g: { dimension: 'mass', factor: 1, label: 'g' },
  kg: { dimension: 'mass', factor: 1000, label: 'kg' },
  lb: { dimension: 'mass', factor: LB, label: 'lb' },
  ton: { dimension: 'mass', factor: 2000 * LB, label: 'short ton' },
} as const satisfies Record<string, { dimension: Dimension; factor: number; label: string }>;

export type Unit = keyof typeof UNITS;
export const UNIT_KEYS = Object.keys(UNITS) as [Unit, ...Unit[]];
export const unitSchema = z.enum(UNIT_KEYS);

export interface Quantity {
  value: number;
  unit: Unit;
}
export const quantitySchema = z.object({ value: z.number().finite(), unit: unitSchema });

export const dimensionOf = (u: Unit): Dimension => UNITS[u].dimension;

/** Convert between units of the same dimension. Returns null across dimensions (never guesses). */
export function convert(value: number, from: Unit, to: Unit): number | null {
  const a = UNITS[from];
  const b = UNITS[to];
  if (a.dimension !== b.dimension) return null;
  if (from === to) return value;
  return (value * a.factor) / b.factor;
}

/** Value in the dimension's base unit (ea, mm, mm², mm³, g). */
export const toBase = (q: Quantity): number => q.value * UNITS[q.unit].factor;

/** Round to `digits` significant decimals to remove float residue (e.g. 14.999999999 → 15). */
export const clean = (v: number, digits = 9): number => {
  const r = Math.round(v * 10 ** digits) / 10 ** digits;
  return r === 0 ? 0 : r; // also turns -0 into 0
};
