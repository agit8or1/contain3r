/**
 * What a correction really achieved, for the history of a design. A problem is only “resolved” when nothing that
 * depends on the parts it touched is still open: a water heater without a circuit is placed, not finished.
 */
import { MAX_UNDO, fingerprint, validateDesign, type CorrectionPlace, type CorrectionRecord, type CorrectionStatus, type CorrectionUndo, type Design, type Entity } from '@contain3r/model/v4';
import type { Finding } from './findings.js';

export const CORRECTION_STATUS: Readonly<Record<CorrectionStatus, string>> = {
  resolved: 'Resolved',
  partial: 'Partly resolved',
  equipment: 'Waits for the choice of equipment',
  owner: 'Waits for the owner’s decision',
  professional: 'Waits for a professional',
};
export interface CorrectionOutcome {
  status: CorrectionStatus;
  /** open points about the parts that were changed, in the words of the checks */
  remaining: string[];
}
/** points that only a product can answer */
const PRODUCT = new Set(['electrical.no-circuit']);
const OPEN = new Set<Finding['severity']>(['critical', 'warning', 'missing']);

/** `after` is what the checks find in the design with the correction in it. */
export function correctionOutcome(x: Pick<Finding, 'id'>, changedIds: readonly string[], after: readonly Finding[]): CorrectionOutcome {
  const ids = new Set(changedIds);
  const about = after.filter((a) => a.id === x.id || a.ids.some((id) => ids.has(id)));
  const open = about.filter((a) => OPEN.has(a.severity));
  const pro = about.filter((a) => a.severity === 'professional');
  // what is only missing is a choice or an entry of the owner's; what does not work is not solved
  const rest = open.filter((a) => !PRODUCT.has(a.rule));
  const status: CorrectionStatus = rest.some((a) => a.severity !== 'missing' || a.id === x.id) ? 'partial' : rest.length ? 'owner' : open.length ? 'equipment' : pro.length ? 'professional' : 'resolved';
  return { status, remaining: [...open, ...pro].map((a) => a.text) };
}

const place = (e: Entity | undefined): CorrectionPlace['before'] => {
  if (!e) return undefined;
  if ('cx' in e && 'cy' in e) return { x: Math.round(e.cx), y: Math.round(e.cy), ...('rot' in e && typeof e.rot === 'number' ? { rot: e.rot } : {}) };
  if (e.kind === 'opening') return { along: Math.round(e.offsetMm) };
  if (e.kind === 'wall') return { x: Math.round(e.x1), y: Math.round(e.y1) };
  return undefined;
};
/** Where every changed part stood and stands, mm on the plan. */
export function correctionPlaces(base: Design, next: Design): CorrectionPlace[] {
  const ids = [...new Set([...Object.keys(base.entities), ...Object.keys(next.entities)])].filter((id) => base.entities[id] !== next.entities[id]).sort();
  return ids.map((id) => {
    const before = place(base.entities[id]);
    const after = place(next.entities[id]);
    return { id, ...(before ? { before } : {}), ...(after ? { after } : {}) };
  });
}

/** What takes a correction back later, or nothing when it is too much to keep. */
function undoOf(base: Design, next: Design, ids: readonly string[]): CorrectionUndo[] | null {
  const out = ids.map((id): CorrectionUndo => ({ id, ...(base.entities[id] ? { was: JSON.stringify(base.entities[id]) } : {}), ...(next.entities[id] ? { left: fingerprint(next.entities[id]) } : {}) }));
  return out.length && JSON.stringify(out).length <= MAX_UNDO ? out : null;
}
/**
 * The design without one correction of its history, or why that cannot be done. Only while every part is still
 * as the correction left it: what was changed since is the owner's, or belongs to a later correction.
 */
export function withoutCorrection(d: Design, index: number): { next: Design } | { error: string } {
  const r = d.corrections?.[index];
  if (!r?.undo) return { error: 'This correction was made before single corrections could be undone, or it changed too many parts.' };
  const entities: Record<string, Entity> = { ...d.entities };
  for (const u of r.undo) {
    const now = entities[u.id];
    if ((now ? fingerprint(now) : undefined) !== u.left) return { error: 'What it changed has been changed again since. Undo the later correction first, or change it by hand.' };
    if (now?.locked) return { error: 'A part it changed is locked. Unlock it first.' };
    if (u.was === undefined) delete entities[u.id];
    else
      try {
        entities[u.id] = JSON.parse(u.was) as Entity;
      } catch {
        return { error: 'How it was before could not be read.' };
      }
  }
  const next: Design = { ...d, entities, corrections: d.corrections!.filter((_, i) => i !== index) };
  // what comes out of a file is not trusted: the result has to be a design like any other
  const v = validateDesign(JSON.parse(JSON.stringify(next)));
  if (!v.ok) return { error: `Without it the design would not be valid: ${v.issues[0]?.message ?? 'a part is missing'}.` };
  if (r.undo.some((u) => u.was !== undefined && !v.design.entities[u.id])) return { error: 'Something it stood on is no longer in the design.' };
  return { next };
}

/** The entry for the history. `after` as above; for one of several corrections, the findings of the finished design. */
export function correctionRecord(
  x: Finding,
  p: { base: Design; next: Design; changes: readonly { id: string; text: string }[]; measured: { beforeMm: number; afterMm: number; requiredMm: number } | null },
  label: string,
  after: readonly Finding[],
  costCents: number | null,
  at = new Date().toISOString(),
): CorrectionRecord {
  const places = correctionPlaces(p.base, p.next);
  const o = correctionOutcome(x, places.map((q) => q.id), after);
  const undo = undoOf(p.base, p.next, places.map((q) => q.id));
  return {
    at,
    finding: x.text,
    findingId: x.id,
    label,
    ...(p.measured ? { beforeMm: p.measured.beforeMm, afterMm: p.measured.afterMm, requiredMm: p.measured.requiredMm } : {}),
    ...(costCents !== null ? { costCents } : {}),
    status: o.status,
    ...(x.ids.length ? { objects: [...x.ids] } : {}),
    changes: p.changes.map((c) => c.text),
    places,
    ...(o.remaining.length ? { remaining: o.remaining } : {}),
    ...(undo ? { undo } : {}),
  };
}
