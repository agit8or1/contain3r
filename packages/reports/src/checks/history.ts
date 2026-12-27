/**
 * What a correction really achieved, for the history of a design. A problem is only “resolved” when nothing that
 * depends on the parts it touched is still open: a water heater without a circuit is placed, not finished.
 */
import type { CorrectionPlace, CorrectionRecord, CorrectionStatus, Design, Entity } from '@contain3r/model/v4';
import type { Finding } from './findings.js';

export const CORRECTION_STATUS: Readonly<Record<CorrectionStatus, string>> = {
  resolved: 'Resolved',
  partial: 'Partly resolved',
  equipment: 'Waits for the choice of equipment',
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
  const status: CorrectionStatus = open.some((a) => !PRODUCT.has(a.rule)) ? 'partial' : open.length ? 'equipment' : pro.length ? 'professional' : 'resolved';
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
  };
}
