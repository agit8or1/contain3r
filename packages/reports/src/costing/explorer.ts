/**
 * What a thing costs, and what another choice would change (cost directive, section 64). The cost of a thing is how much
 * the estimate falls when it is taken out of the design: the same rules price both, so nothing is counted twice, and
 * what comes back in its place (a wall where a window was) is set against it.
 */
import { FINISHES, FINISH_LEVELS, BUILD_WAYS, UPGRADES, finishesFor, type Design, type FinishId, type FinishLevel, type BuildWay, type SupplyKind } from '@contain3r/model/v4';
import { energyYear } from '@contain3r/engine';
import { containerRect, containsPt, entityRect } from '@contain3r/geometry';
import { planCost, unpricedWork, type CostRow, type PlanCost } from '../costs.js';
import { findings } from '../checks/findings.js';
import { newProblems } from '../checks/correct.js';
import { CONTAINER_PRICES, CONTAINER_PRICES_READ } from './container-prices.js';
import { lifecycle } from './lifecycle.js';

export interface CostShift { key: string; label: string; cents: number; lowCents: number; highCents: number; quantity: number; unit: string; method: string; source: string; basis: string }
export interface ThingCost { cents: number; lowCents: number; highCents: number; rows: CostShift[]; /** hours the estimate knows for it are not split: work without a price that goes with it */ unpriced: string[]; /** other parts of the design that go with it */ with: number }

/** line by line, b less a; lines that stay as they are are left out */
export function costShift(a: PlanCost, b: PlanCost): CostShift[] {
  const sums = (c: PlanCost) => { const m = new Map<string, CostRow>(); for (const r of c.rows) { const k = `${r.key}|${r.unit}`; const was = m.get(k); m.set(k, was ? { ...was, cents: was.cents + r.cents, lowCents: was.lowCents + r.lowCents, highCents: was.highCents + r.highCents, quantity: was.quantity + r.quantity } : r); } return m; };
  const [x, y] = [sums(a), sums(b)];
  const out = [...new Set([...x.keys(), ...y.keys()])].flatMap((k): CostShift[] => {
    const [p, q] = [x.get(k), y.get(k)];
    const r = (q ?? p)!;
    const cents = (q?.cents ?? 0) - (p?.cents ?? 0);
    return cents ? [{ key: r.key, label: r.label, cents, lowCents: (q?.lowCents ?? 0) - (p?.lowCents ?? 0), highCents: (q?.highCents ?? 0) - (p?.highCents ?? 0), quantity: (q?.quantity ?? 0) - (p?.quantity ?? 0), unit: r.unit, method: r.method, source: r.source, basis: r.basis }] : [];
  });
  const added = (c: PlanCost) => new Map(c.added.map((z) => [z.label, z.cents]));
  const [u, v] = [added(a), added(b)];
  for (const k of new Set([...u.keys(), ...v.keys()])) { const cents = (v.get(k) ?? 0) - (u.get(k) ?? 0); if (cents) out.push({ key: `added.${k}`, label: k, cents, lowCents: cents, highCents: cents, quantity: 0, unit: '', method: 'allowance', source: 'your percentage', basis: 'entered' }); }
  return out.sort((p, q) => Math.abs(q.cents) - Math.abs(p.cents) || (p.key < q.key ? -1 : 1));
}
/** The design without one thing and what cannot be there without it. */
export function without(d: Design, id: string): { next: Design; gone: string[] } {
  const e = d.entities[id];
  if (!e) return { next: d, gone: [] };
  const gone = new Set([id]);
  for (const x of Object.values(d.entities)) {
    if (x.kind === 'opening' && x.hostId === id) gone.add(x.id);
    if (x.kind === 'join' && (x.a === id || x.b === id)) gone.add(x.id);
  }
  if (e.kind === 'container') {
    const r = containerRect(e);
    for (const x of Object.values(d.entities)) {
      if (x.kind === 'container' || x.kind === 'join' || x.levelId !== e.levelId) continue;
      const q = entityRect(d, x);
      if (q && containsPt(r, { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 })) gone.add(x.id);
    }
    for (const x of Object.values(d.entities)) if (x.kind === 'opening' && x.hostId && gone.has(x.hostId)) gone.add(x.id);
  }
  return { next: { ...d, entities: Object.fromEntries(Object.entries(d.entities).filter(([k]) => !gone.has(k))) }, gone: [...gone] };
}
const sum = (xs: readonly CostShift[], k: 'cents' | 'lowCents' | 'highCents') => xs.reduce((t, x) => t + x[k], 0);
export function costOf(d: Design, id: string, base: PlanCost = planCost(d)): ThingCost {
  const { next, gone } = without(d, id);
  const c = planCost(next);
  const rows = costShift(c, base);
  const left = new Set(unpricedWork(c).map((x) => x.label));
  return { cents: sum(rows, 'cents'), lowCents: sum(rows, 'lowCents'), highCents: sum(rows, 'highCents'), rows, unpriced: unpricedWork(base).filter((x) => !left.has(x.label)).map((x) => x.label), with: Math.max(0, gone.length - 1) };
}

/** choices that can be changed and counted at once; undefined: as the design has it */
export interface WhatIf { containers?: SupplyKind; level?: FinishLevel; way?: BuildWay; floor?: FinishId; upgrades?: 'none'; priceKwh?: number }
export function whatIfChoices(d: Design): { containers: SupplyKind[]; levels: FinishLevel[]; ways: BuildWay[]; floors: FinishId[]; upgrades: number } {
  const sizes = [...new Set(Object.values(d.entities).flatMap((e) => (e.kind === 'container' ? [e.spec] : [])))];
  return {
    // a price the owner has for the containers stands: no published one goes over it
    containers: d.costing?.scopes?.containers || !sizes.length ? [] : (Object.keys(CONTAINER_PRICES) as SupplyKind[]).filter((k) => sizes.every((s) => s !== 'custom' && CONTAINER_PRICES[k]![s])),
    levels: Object.keys(FINISH_LEVELS) as FinishLevel[], ways: (Object.keys(BUILD_WAYS) as BuildWay[]).filter((w) => w !== 'custom' && w !== 'supplier'),
    floors: finishesFor('floor').filter((id) => FINISHES[id].category !== 'site'), upgrades: Object.keys(d.costing?.upgrades ?? {}).filter((k) => k in UPGRADES).length,
  };
}
export function applyWhatIf(d: Design, w: WhatIf): Design {
  let next: Design = d;
  if (w.containers) {
    const own = d.containerSupply?.offers?.[w.containers];
    const buy: Record<string, number> = {};
    for (const e of Object.values(d.entities)) if (e.kind === 'container') { const p = e.spec === 'custom' ? undefined : CONTAINER_PRICES[w.containers]?.[e.spec]; if (p) buy[e.spec] = p.mid * 100; }
    next = { ...next, containerSupply: { offers: { ...d.containerSupply?.offers, [w.containers]: own ?? { buy, from: `Published, read ${CONTAINER_PRICES_READ}` } }, chosen: w.containers } };
  }
  if (w.level || w.way || w.upgrades) {
    const { upgrades, ...rest } = next.costing ?? {};
    next = { ...next, costing: { ...rest, ...(upgrades && w.upgrades !== 'none' ? { upgrades } : {}), ...(w.level ? { level: w.level } : {}), ...(w.way ? { way: w.way } : {}) } };
  }
  if (w.floor) next = { ...next, entities: Object.fromEntries(Object.entries(next.entities).map(([id, e]) => [id, e.kind === 'container' && !e.locked ? { ...e, finishes: { ...e.finishes, floor: { id: w.floor! } } } : e])) };
  if (w.priceKwh !== undefined) next = { ...next, energyFigures: { ...next.energyFigures, priceKwh: w.priceKwh } };
  return next;
}
export interface WhatIfResult { next: Design; cents: number; /** with the added percentages, as it is and as it would be */ wasCents: number; thenCents: number; rows: CostShift[]; /** work without a price that comes with it */ opens: string[]; problems: string[]; /** electricity in a year, dollars; null: not known */ billWas: number | null; billThen: number | null; reserveCents: number }
export const withAdded = (c: PlanCost): number => c.totalCents + c.added.reduce((t, a) => t + a.cents, 0);
export function whatIf(d: Design, w: WhatIf, base: PlanCost = planCost(d)): WhatIfResult {
  const next = applyWhatIf(d, w);
  const c = planCost(next);
  const rows = costShift(base, c);
  const had = new Set(unpricedWork(base).map((x) => x.label));
  return {
    next, cents: sum(rows, 'cents'), wasCents: withAdded(base), thenCents: withAdded(c), rows, opens: unpricedWork(c).filter((x) => !had.has(x.label)).map((x) => x.label),
    problems: newProblems(findings(d), findings(next)).map((x) => x.text), billWas: energyYear(d).dollars, billThen: energyYear(next).dollars, reserveCents: lifecycle(next, c).reserveCents - lifecycle(d, base).reserveCents,
  };
}
