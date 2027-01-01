/**
 * What somebody has to get at once the home is built (directive 2026-12-27, section 23): the main shut-off, the
 * openings to clean the drain, the valve at the water heater and the filters. They follow from the runs and the
 * equipment that are drawn. PLANNING only: each place is a proposal, and a code or a product may ask for more.
 */
import { inText, deviceDef, FURNITURE_DEFS, type Design } from '@contain3r/model/v4';
import type { Pt } from '@contain3r/geometry';
import type { PlumbingPlan } from './plumbing.js';

export type ServicePointKind = 'shutoff' | 'cleanout' | 'filter';
export const SERVICE_POINT_LABELS: Readonly<Record<ServicePointKind, string>> = { shutoff: 'Shut-off valve', cleanout: 'Drain cleanout', filter: 'Filter' };
export interface ServicePoint {
  /** V1, V2 … valves; C1 … cleanouts; F1 … filters */
  mark: string;
  kind: ServicePointKind;
  levelId: string;
  at: Pt;
  what: string;
  /** what has to stay possible there */
  keep: string;
}
const LETTER: Readonly<Record<ServicePointKind, string>> = { shutoff: 'V', cleanout: 'C', filter: 'F' };
/** ends of drains nearer to each other than this are cleaned from one place, mm */
const SAME_MM = 1500;
const FILTERS: Readonly<Record<string, string>> = { miniSplit: 'the front opens downward', rangeHood: 'grease filter, from below', hvac: 'filter of the air handler, from the front' };

export function servicePoints(d: Design, w: Pick<PlumbingPlan, 'fixtures' | 'runs' | 'service' | 'stack'>): ServicePoint[] {
  const out: ServicePoint[] = [];
  const add = (kind: ServicePointKind, levelId: string, at: Pt, what: string, keep: string) =>
    out.push({ mark: `${LETTER[kind]}${out.filter((q) => q.kind === kind).length + 1}`, kind, levelId, at, what, keep });
  const base = w.fixtures[0]?.levelId;
  if (w.service && base) {
    add('shutoff', base, w.service, 'Main shut-off, where water comes in', 'A door or panel to it, reached without tools; everyone in the home knows where it is');
    for (const f of w.fixtures) if (f.type === 'waterHeater' || f.type === 'tanklessHeater') add('shutoff', f.levelId, f.at, `Cold water to the ${inText(f.label)}`, 'A hand reaches the valve with the heater in place');
    const drains = w.runs.filter((r) => r.system === 'drain' && r.levelId === base && r.belowMm);
    const cleaned: Pt[] = [];
    const cleanout = (at: Pt, what: string, keep: string) => {
      if (cleaned.some((q) => Math.hypot(q.x - at.x, q.y - at.y) < SAME_MM)) return;
      cleaned.push(at);
      add('cleanout', base, at, what, keep);
    };
    if (w.runs.some((r) => r.system === 'drain')) {
      cleanout(w.service, 'Main drain, where it leaves the home', 'Open ground above it, and room for a cleaning machine');
      if (w.stack && w.runs.some((r) => r.system === 'drain' && r.levelId !== base)) cleanout(w.stack, 'Foot of the stack from the floors above', 'A panel in the wall, not behind a cabinet');
      const far = [...drains].sort((a, b) => a.belowMm!.to - b.belowMm!.to)[0];
      if (far) cleanout(far.pts.at(-1)!, `Upper end of the longest drain${far.fixture ? `, at ${far.fixture}` : ''}`, 'A panel in the wall or the floor, or an opening from under the home');
    }
  }
  for (const e of Object.values(d.entities)) {
    const keep = (e.kind === 'device' || e.kind === 'furniture') && FILTERS[e.type];
    if (keep && (e.kind === 'device' || e.kind === 'furniture')) add('filter', e.levelId, { x: e.cx, y: e.cy }, e.kind === 'device' ? deviceDef(e.type).label : FURNITURE_DEFS[e.type].label, `Cleaned or changed often: ${keep}`);
  }
  return out;
}
