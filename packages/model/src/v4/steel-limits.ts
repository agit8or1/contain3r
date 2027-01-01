/**
 * Where the steel of the containers must stay whole, as an engineer or the maker of the containers wrote it down
 * (directive of 2026-12-31, section 2). The program has no limit of its own and proposes none: without a source
 * nothing can be entered. Keeping to the limits does not say that a container is strong enough.
 */
export const STEEL_LIMITS = {
  postMm: 'Steel to keep beside each corner post',
  topMm: 'Steel to keep under the top rail',
  widestMm: 'Widest single opening',
  wholeMm: 'Longest stretch to keep whole in each long wall that is cut',
} as const;
export type SteelLimit = keyof typeof STEEL_LIMITS;
export const STEEL_LIMIT_IDS = Object.keys(STEEL_LIMITS) as SteelLimit[];
export interface SteelLimits extends Partial<Record<SteelLimit, number>> {
  /** who set them, and in which document */
  source: string;
  /** containers of which nothing may be cut */
  uncut?: string[];
}
export const STEEL_LIMIT_MAX_MM = 20_000;
export const STEEL_LIMIT_TEXT = 300;

/** From a file: without a source nothing counts; a figure that cannot be read is named and left out. */
export function parseSteelLimits(v: unknown): { limits: SteelLimits | null; bad: string[] } {
  const x = v as Record<string, unknown> | null;
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { limits: null, bad: ['steelLimits'] };
  const source = typeof x.source === 'string' ? x.source.trim() : '';
  if (!source || source.length > STEEL_LIMIT_TEXT) return { limits: null, bad: ['steelLimits.source'] };
  const bad: string[] = [];
  const limits: SteelLimits = { source };
  for (const k of STEEL_LIMIT_IDS) {
    const n = x[k];
    if (n === undefined) continue;
    if (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= STEEL_LIMIT_MAX_MM) limits[k] = n;
    else bad.push(`steelLimits.${k}`);
  }
  if (x.uncut !== undefined) {
    if (Array.isArray(x.uncut) && x.uncut.length <= 2000 && x.uncut.every((id) => typeof id === 'string' && id.length <= 64)) { if (x.uncut.length) limits.uncut = [...new Set(x.uncut as string[])]; }
    else bad.push('steelLimits.uncut');
  }
  return { limits, bad };
}
