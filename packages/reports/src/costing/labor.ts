/**
 * Hours of work from the quantities of the estimate (cost directive, section 10). They stand beside the estimate and
 * are never added to it: the published installed prices have their work in them. Where no source gives hours for a
 * kind of work the line says so. Reading: docs/PRICE-RESEARCH-2027-01-01.md.
 */
import { LABOR_TRADES, type Design, type LaborTrade } from '@contain3r/model/v4';
import type { CostRow, PlanCost } from '../costs.js';
import { STAGES, scopeLines, scopeOfRow, type Stage } from './scopes.js';

/** employees' wages, US median, May 2025 (Bureau of Labor Statistics, OEWS); no contractor's price */
export const WAGES: Readonly<Record<LaborTrade, number>> = {
  general: 2266, carpenter: 2912, finish: 2912, welder: 2584, fabricator: 3018, electrician: 3038, plumber: 3067, hvac: 2933, painter: 2375,
  hanger: 2833, finisher: 3282, floor: 2715, tile: 2677, roofer: 2665, concrete: 2741, insulation: 2362, operator: 2878, manager: 5528,
};
/** what an employer pays on top of wages in construction: 16.05 / 36.34 (Employer Costs for Employee Compensation, September 2026) */
export const BURDEN = 0.442;
const P405 = 'NAVFAC P-405, 1996: direct work of military crews';
interface Pace { trade: LaborTrade; /** hours for one unit */ low: number; mid: number; high: number; from: string }
const h = (trade: LaborTrade, mid: number, from: string, low = mid, high = mid): Pace => ({ trade, low, mid, high, from });
export const PACE: Readonly<Record<string, Pace>> = {
  'plan.finPartitionSteel': h('carpenter', 0.01, `${P405}; for each square foot of wall`),
  'plan.finBattWool': h('insulation', 0.015, `${P405}; 0.022 in a study of North Dakota`, 0.015, 0.022),
  'plan.finBattGlass': h('insulation', 0.015, `${P405}; 0.022 in a study of North Dakota`, 0.015, 0.022),
  'plan.finBoardFoam': h('insulation', 0.02, P405),
  'plan.finBoardWall': h('hanger', 0.033, `${P405}; with taping`),
  'plan.finBoardCeiling': h('hanger', 0.039, `${P405}; with taping`),
  'plan.finPaintWall': h('painter', 0.01, `${P405}; roller, two coats`, 0.008, 0.016),
  'plan.finPaintCeiling': h('painter', 0.01, `${P405}; roller, two coats`, 0.008, 0.016),
  'plan.finFloorVinyl': h('floor', 0.015, 'MSI, 2026: 15 hours for 1,000 square feet; 0.033 for glued tiles in P-405', 0.015, 0.033),
  'plan.finFloorTile': h('tile', 0.265, `${P405}; quarry tile`, 0.18, 0.33),
  'plan.finShowerTile': h('tile', 0.44, P405),
  'plan.finBacksplash': h('tile', 0.44, P405),
  'plan.finBase': h('finish', 0.05, 'half way between Journal of Light Construction, 2004 (0.025) and P-405 (0.08): they differ widely', 0.025, 0.08),
  'plan.doorInside': h('finish', 3.5, 'Fine Homebuilding, 2017: with casing on both sides; 0.9 to 8 elsewhere', 0.9, 8),
  'opening.window': h('carpenter', 2, 'Journal of Light Construction, 2004: without casing and flashing; up to 4 in P-405', 2, 4),
};

export interface LaborLine { key: string; label: string; scope: string; stage: Stage | null; trade: LaborTrade; quantity: number; unit: string; hours: number; lowHours: number; highHours: number; from: string; /** the owner entered the pace */ own: boolean; self: boolean }
export interface Labor {
  lines: LaborLine[];
  hours: number;
  lowHours: number;
  highHours: number;
  trades: { trade: LaborTrade; label: string; hours: number; wageCents: number; /** wage and burden, or the full rate entered */ hourCents: number; cents: number; own: boolean }[];
  stages: { stage: Stage | null; label: string; hours: number }[];
  /** hours the owner does, and what they are worth at the value the owner set; null without one */
  ownHours: number;
  ownValueCents: number | null;
  /** work of the owner for which no source gives hours */
  ownUnknown: string[];
  /** priced work without hours */
  unknown: string[];
}
const NO_WORK = /^(container\.|scope\.|plan\.(fridge|range|dishwasher|washer|dryer|engineer|permits|survey|soilReport|\w+Service|sum\w+)$)/;
export function laborOf(d: Design, c: PlanCost): Labor {
  const costing = d.costing;
  const stageOf = new Map(scopeLines(c).map((x) => [x.id, x.stage]));
  const lines: LaborLine[] = [];
  const unknown = new Set<string>();
  const ownUnknown = new Set<string>();
  const pace = (r: CostRow): (Pace & { own: boolean }) | null => {
    const entered = costing?.paces?.[r.key];
    const p = PACE[r.key];
    if (entered !== undefined) return { trade: p?.trade ?? 'general', low: entered, mid: entered, high: entered, from: 'your own figure', own: true };
    return p ? { ...p, own: false } : null;
  };
  for (const r of c.rows) {
    if (NO_WORK.test(r.key)) continue;
    const label = r.label.replace(/, material only$/, '');
    const scope = scopeOfRow(r.key);
    const at = { key: r.key, label, scope, stage: stageOf.get(scope) ?? null, quantity: r.quantity, unit: r.unit, self: !!r.self };
    if (r.hours) { lines.push({ ...at, trade: 'welder', hours: r.hours, lowHours: r.hours, highHours: r.hours, from: 'the figures of the shop', own: true }); continue; }
    const p = pace(r);
    if (!p) { unknown.add(label); if (r.self) ownUnknown.add(label); continue; }
    lines.push({ ...at, trade: p.trade, hours: r.quantity * p.mid, lowHours: r.quantity * p.low, highHours: r.quantity * p.high, from: p.from, own: p.own });
  }
  const sum = (xs: readonly LaborLine[], f: (x: LaborLine) => number = (x) => x.hours) => xs.reduce((t, x) => t + f(x), 0);
  const trades = (Object.keys(LABOR_TRADES) as LaborTrade[]).flatMap((trade) => {
    const hours = sum(lines.filter((x) => x.trade === trade));
    if (!hours) return [];
    const rate = costing?.wages?.[trade];
    const wageCents = rate?.cents ?? WAGES[trade];
    // a full rate has burden, insurance and the rest in it: nothing goes on top
    const hourCents = rate?.full ? wageCents : Math.round(wageCents * (1 + BURDEN));
    return [{ trade, label: LABOR_TRADES[trade], hours, wageCents, hourCents, cents: Math.round(hours * hourCents), own: !!rate }];
  });
  const stages = [...new Set(lines.map((x) => x.stage))].map((stage) => ({ stage, label: stage ? STAGES[stage] : 'Over the whole job', hours: sum(lines.filter((x) => x.stage === stage)) }));
  const ids = Object.keys(STAGES);
  stages.sort((a, b) => ids.indexOf(a.stage ?? '') - ids.indexOf(b.stage ?? ''));
  const ownHours = sum(lines.filter((x) => x.self));
  return { lines, hours: sum(lines), lowHours: sum(lines, (x) => x.lowHours), highHours: sum(lines, (x) => x.highHours), trades, stages, ownHours, ownValueCents: costing?.ownHourCents === undefined ? null : Math.round(ownHours * costing.ownHourCents), ownUnknown: [...ownUnknown], unknown: [...unknown] };
}
