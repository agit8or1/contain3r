/**
 * Corrections applied to a design (directive 2026-12-27, phase 17): a record of what was found, what was
 * done about it and when. Information only: it changes no quantity, and undoing a correction removes it.
 */
export interface CorrectionRecord {
  at: string;
  /** the finding as it was said, and its name */
  finding: string;
  findingId: string;
  /** what was done */
  label: string;
  /** what was measured, when something was; mm */
  beforeMm?: number;
  afterMm?: number;
  requiredMm?: number;
  /** change of the estimate; absent when it was not worked out */
  costCents?: number;
}
export const MAX_CORRECTIONS = 200;

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : undefined);

/** One entry of a file, or null when it says nothing. */
export function parseCorrection(v: unknown): CorrectionRecord | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const [at, finding, findingId, label] = [text(o.at, 40), text(o.finding, 600), text(o.findingId, 40), text(o.label, 300)];
  if (!at || Number.isNaN(Date.parse(at)) || !finding || !findingId || !label) return null;
  const out: CorrectionRecord = { at, finding, findingId, label };
  for (const k of ['beforeMm', 'afterMm', 'requiredMm', 'costCents'] as const) {
    const n = num(o[k]);
    if (n !== undefined) out[k] = k === 'costCents' ? Math.round(n) : n;
  }
  return out;
}
