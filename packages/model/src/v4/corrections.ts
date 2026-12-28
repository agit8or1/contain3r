/**
 * Corrections applied to a design (directive 2026-12-27, phase 17): a record of what was found, what was
 * done about it and when. Information only: it changes no quantity, and undoing a correction removes it.
 */
export type CorrectionStatus = 'resolved' | 'partial' | 'equipment' | 'owner' | 'professional';
const STATUSES: readonly string[] = ['resolved', 'partial', 'equipment', 'owner', 'professional'];
/** where a part stood and stands: mm on the plan, or along its wall for doors and windows; absent when it was not there */
export interface CorrectionPlace {
  id: string;
  before?: { x?: number; y?: number; rot?: number; along?: number } | undefined;
  after?: { x?: number; y?: number; rot?: number; along?: number } | undefined;
}
/** what takes one changed part back: the part as it was (JSON; absent when it was added), and what the correction made of it */
export interface CorrectionUndo {
  id: string;
  was?: string;
  /** fingerprint of the part afterwards; absent when it was removed */
  left?: string;
}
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
  /** what follows is absent in entries made before 1.1 */
  status?: CorrectionStatus;
  /** ids of what the finding was about */
  objects?: string[];
  /** every change, in words */
  changes?: string[];
  places?: CorrectionPlace[];
  /** what is still open about the parts that were changed */
  remaining?: string[];
  /** absent when it is too much to keep; undoing in order always works while the design is open */
  undo?: CorrectionUndo[];
}
export const MAX_CORRECTIONS = 200;

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12 ? v : undefined);

/** at most this many parts, changes or open points are kept of one correction */
const MAX_PARTS = 300;
/** characters of undo information kept with one correction */
export const MAX_UNDO = 60_000;
const spot = (v: unknown): CorrectionPlace['before'] => {
  if (!v || typeof v !== 'object') return undefined;
  const out: NonNullable<CorrectionPlace['before']> = {};
  for (const k of ['x', 'y', 'rot', 'along'] as const) {
    const n = num((v as Record<string, unknown>)[k]);
    if (n !== undefined) out[k] = n;
  }
  return Object.keys(out).length ? out : undefined;
};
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
  if (typeof o.status === 'string' && STATUSES.includes(o.status)) out.status = o.status as CorrectionStatus;
  for (const k of ['objects', 'changes', 'remaining'] as const) {
    const v = o[k];
    if (Array.isArray(v)) {
      const t = v.slice(0, MAX_PARTS).flatMap((q) => text(q, 600) ?? []);
      if (t.length) out[k] = t;
    }
  }
  if (Array.isArray(o.places)) {
    const places = o.places.slice(0, MAX_PARTS).flatMap((q: unknown): CorrectionPlace[] => {
      if (!q || typeof q !== 'object') return [];
      const { id, before, after } = q as Record<string, unknown>;
      const name = text(id, 200);
      if (!name) return [];
      const [b, a] = [spot(before), spot(after)];
      return [{ id: name, ...(b ? { before: b } : {}), ...(a ? { after: a } : {}) }];
    });
    if (places.length) out.places = places;
  }
  if (Array.isArray(o.undo) && o.undo.length <= MAX_PARTS && JSON.stringify(o.undo).length <= MAX_UNDO * 1.5) {
    const undo = o.undo.flatMap((q: unknown): CorrectionUndo[] => {
      if (!q || typeof q !== 'object') return [];
      const { id, was, left } = q as Record<string, unknown>;
      const name = text(id, 200);
      return name ? [{ id: name, ...(typeof was === 'string' ? { was } : {}), ...(typeof left === 'string' ? { left: left.slice(0, 40) } : {}) }] : [];
    });
    // half of it would leave a half-corrected design
    if (undo.length && undo.length === o.undo.length) out.undo = undo;
  }
  return out;
}
