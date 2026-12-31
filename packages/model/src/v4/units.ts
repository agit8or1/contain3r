/**
 * Length units. The v4 model stores every length in millimetres (float64).
 * Display is feet-inches (to 1/16") or metric. 1 ft = 304.8 mm exactly, 1 in = 25.4 mm exactly.
 */
export const MM_PER_IN = 25.4;
export const MM_PER_FT = 304.8;

export const ftToMm = (ft: number): number => ft * MM_PER_FT;
export const mmToFt = (mm: number): number => mm / MM_PER_FT;
export const sqMmToSqFt = (a: number): number => a / (MM_PER_FT * MM_PER_FT);

export type UnitSystem = 'imperial' | 'metric';

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

/**
 * Format millimetres as feet-inches rounded to 1/`denominator` inch, e.g. 60580 → 198'-9".
 * Inches never show as 12 (they carry into feet), and a fraction keeps its whole inch: 24'-0 1/16".
 */
export function formatFtIn(mm: number, denominator = 16): string {
  if (!Number.isFinite(mm)) return '—';
  const sign = mm < 0 ? '-' : '';
  const totalUnits = Math.round((Math.abs(mm) / MM_PER_IN) * denominator);
  const ft = Math.floor(totalUnits / (12 * denominator));
  const rem = totalUnits - ft * 12 * denominator;
  const inch = Math.floor(rem / denominator);
  const frac = rem - inch * denominator;
  let fracStr = '';
  if (frac) {
    const g = gcd(frac, denominator);
    fracStr = `${frac / g}/${denominator / g}`;
  }
  const inStr = fracStr ? `${inch} ${fracStr}` : String(inch);
  return `${sign}${ft}'-${inStr}"`;
}

/**
 * Drawing precision: the fraction of an inch (or the millimetres) a dimension is printed to. Lengths
 * are stored and added in exact millimetres; only the printed text is rounded.
 */
export const DRAWING_PRECISIONS = [16, 8, 4, 2, 1] as const;
export type DrawingPrecision = (typeof DRAWING_PRECISIONS)[number];
/**
 * 1/8 in: finer than the containers themselves are made (ISO 668 allows a 40 ft box to be up to
 * 10 mm short and 5 mm narrow), so a finer fraction would promise what no box keeps.
 */
export const DEFAULT_PRECISION: DrawingPrecision = 8;
let shown: DrawingPrecision | null = null;
/**
 * Every length written while `f` runs is to this fraction of an inch (metric: whole millimetres), whichever part of
 * the program writes it: one set of plans never shows one size in two ways. `f` must not wait for anything.
 */
export function atPrecision<T>(precision: DrawingPrecision, f: () => T): T {
  const before = shown;
  shown = precision;
  try {
    return f();
  } finally {
    shown = before;
  }
}
/** The fraction lengths are written to where none is asked for: that of the plans being made, else the usual one. */
export const drawingPrecision = (): DrawingPrecision => shown ?? DEFAULT_PRECISION;
/** A length as printed on a drawing. Metric drawings are in whole millimetres whatever the precision. */
export const formatDimension = (mm: number, units: UnitSystem, precision: DrawingPrecision = shown ?? DEFAULT_PRECISION): string => (units === 'metric' ? (Number.isFinite(mm) ? String(Math.round(mm) || 0) : '—') : formatFtIn(mm, precision));
/** Largest difference between a string of `n` printed dimensions and its printed overall: half a step for each, and for the overall. */
export const chainToleranceMm = (n: number, units: UnitSystem, precision: DrawingPrecision = DEFAULT_PRECISION): number => ((n + 1) * (units === 'metric' ? 1 : MM_PER_IN / precision)) / 2;

export function formatMetric(mm: number): string {
  if (!Number.isFinite(mm)) return '—';
  return Math.abs(mm) >= 1000 ? `${(mm / 1000).toFixed(3)} m` : `${Math.round(mm)} mm`;
}

export function formatLength(mm: number, units: UnitSystem = 'imperial'): string {
  if (shown) return `${formatDimension(mm, units, shown)}${units === 'metric' && Number.isFinite(mm) ? ' mm' : ''}`;
  return units === 'metric' ? formatMetric(mm) : formatFtIn(mm);
}

export function formatArea(sqMm: number, units: UnitSystem = 'imperial'): string {
  if (units === 'metric') return `${(sqMm / 1e6).toFixed(2)} m²`;
  return `${sqMmToSqFt(sqMm).toLocaleString('en-US', { maximumFractionDigits: 1 })} sq ft`;
}

const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`;

/**
 * Parse a typed length into millimetres. Returns null if it cannot be parsed.
 * Accepts: 12'6"  12' 6 1/2"  12'-6"  12ft 6in  6"  6 1/2"  3/4"  12.5'  12.5 (feet by default)
 *          3810mm  381cm  3.81m  and a leading minus sign.
 * A bare number uses `bareUnit` (default feet).
 */
export function parseLength(input: string, bareUnit: 'ft' | 'in' | 'mm' | 'm' = 'ft'): number | null {
  let s = input.trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/''/g, '"');
  if (!s) return null;
  let sign = 1;
  if (s.startsWith('-')) {
    sign = -1;
    s = s.slice(1).trim();
  }
  let m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`^${NUM}\\s*(mm|cm|m)$`)))) {
    const v = Number(m[1]);
    return sign * (m[2] === 'mm' ? v : m[2] === 'cm' ? v * 10 : v * 1000);
  }
  // feet part (optional) then inches part (optional): whole inches, "whole frac" or a bare fraction
  const re = new RegExp(
    String.raw`^(?:(?<ft>\d+(?:\.\d+)?|\.\d+)\s*(?:'|ft|feet|foot))?\s*-?\s*` +
      String.raw`(?:(?:(?<inA>\d+(?:\.\d+)?|\.\d+)(?:\s+(?<nA>\d+)\s*/\s*(?<dA>\d+))?|(?<nB>\d+)\s*/\s*(?<dB>\d+))\s*(?:"|in|inch|inches))?$`,
  );
  m = s.match(re);
  const g = m?.groups;
  if (g && (g.ft !== undefined || g.inA !== undefined || g.nB !== undefined)) {
    const ft = g.ft !== undefined ? Number(g.ft) : 0;
    let inch = g.inA !== undefined ? Number(g.inA) : 0;
    const num = g.nA ?? g.nB;
    const den = g.dA ?? g.dB;
    if (num !== undefined && den !== undefined) {
      if (!Number(den)) return null;
      inch += Number(num) / Number(den);
    }
    return sign * (ft * MM_PER_FT + inch * MM_PER_IN);
  }
  if ((m = s.match(new RegExp(`^${NUM}$`)))) {
    const v = Number(m[1]);
    const f = { ft: MM_PER_FT, in: MM_PER_IN, mm: 1, m: 1000 }[bareUnit];
    return sign * v * f;
  }
  return null;
}
