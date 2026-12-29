/**
 * What `npm run audit:designs` measures of every home the program can offer (owner's directive 2026-12-29, sections 1,
 * 2, 4, 5 and 40): the floor and what it is used for, bedrooms, score, findings. The homes come from `templates()`,
 * so a new sample or layout is measured by itself.
 */
import { designSnapshot } from '@contain3r/engine';
import type { Design } from '@contain3r/model/v4';
import { findings, finishHome, planCost, spaceReport } from '../src/index.js';
import type { Template } from './templates.js';

export interface FloorFigures {
  storey: string;
  floorMm2: number;
  hallMm2: number;
  spareMm2: number;
  freeMm2: number;
}
export interface DesignFigures {
  containers: number;
  storeys: number;
  floorMm2: number;
  /** halls people only walk through */
  hallMm2: number;
  /** floor of no use: dead ends, corners, halls wider than needed, more than the room needs */
  spareMm2: number;
  /** all free floor outside halls that belongs to no activity, comfortable or not: the strictest measure */
  freeMm2: number;
  /** each kind of area in the floor map; together they are the whole floor */
  kinds: Record<string, number>;
  floors: FloorFigures[];
  bedrooms: { name: string; areaMm2: number; narrowMm: number | null }[];
  bathrooms: number;
  score: number | null;
  parts: Record<string, number | null>;
  /** findings by rule, without what is only for a professional or not entered */
  rules: Record<string, number>;
  /** between the outside faces of the containers */
  grossSf: number;
  /** the program's average cost, for comparing plans: no offer */
  costCents: number;
}
export interface AuditRow {
  id: string;
  label: string;
  raw: DesignFigures;
  finished: DesignFigures;
  corrected: number;
  left: string[];
  ms: number;
}

export function figures(d: Design): DesignFigures {
  const list = findings(d);
  const r = spaceReport(d, { findings: list });
  const snaps = new Map(designSnapshot(d).rooms.map((s) => [s.room.key, s]));
  const free = (key: string) => snaps.get(key)?.floor?.openMm2 ?? 0;
  const kinds: Record<string, number> = {};
  const floors = new Map<string, FloorFigures>();
  for (const x of r.floor.rooms) {
    const f = floors.get(x.room.room.levelId) ?? { storey: x.room.room.levelId, floorMm2: 0, hallMm2: 0, spareMm2: 0, freeMm2: 0 };
    floors.set(f.storey, f);
    f.hallMm2 += (x.snap.floor?.halls ?? []).reduce((n, h) => n + h.areaMm2, 0);
    f.freeMm2 += free(x.room.room.key);
    for (const a of x.areas) {
      kinds[a.kind] = (kinds[a.kind] ?? 0) + a.areaMm2;
      f.floorMm2 += a.areaMm2;
      f.spareMm2 += a.spareMm2;
    }
  }
  const rules: Record<string, number> = {};
  for (const f of list) if (f.severity === 'critical' || f.severity === 'warning') rules[f.rule] = (rules[f.rule] ?? 0) + 1;
  const cost = planCost(d);
  const all = [...floors.values()];
  return {
    containers: Object.values(d.entities).filter((e) => e.kind === 'container').length,
    storeys: all.length,
    floorMm2: r.floor.totalMm2,
    hallMm2: r.floor.hallMm2,
    spareMm2: r.floor.spareMm2,
    freeMm2: all.reduce((n, f) => n + f.freeMm2, 0),
    kinds,
    floors: all,
    bedrooms: r.floor.rooms.flatMap((x) => (x.room.kind === 'bedroom' ? [{ name: x.room.name, areaMm2: x.room.areaMm2, narrowMm: Number.isFinite(x.narrowMm) ? x.narrowMm : null }] : [])),
    bathrooms: r.floor.rooms.filter((x) => x.room.kind === 'bathroom').length,
    score: r.score.value,
    parts: Object.fromEntries(r.score.parts.map((p) => [p.part, p.value])),
    rules,
    grossSf: cost.grossSf,
    costCents: cost.totalCents,
  };
}
export function auditRow(t: Template): AuditRow {
  const from = Date.now();
  const d = t.make();
  const done = finishHome(d, t.systems);
  return {
    id: t.id, label: t.label, raw: figures(d), finished: figures(done.design), corrected: done.corrected.length,
    left: done.left.map((x) => `${x.rule}: ${x.text}`), ms: Date.now() - from,
  };
}
