/**
 * Where water, drain, electricity and gas come to the home (directive 2026-12-27, section 7). Places for planning,
 * from the pipes and the panel as drawn; what stands at the lot is the owner's entry. The utility and the licensed
 * trades decide the real points, their depth and their distances from each other.
 */
import type { Design } from '@contain3r/model/v4';
import { containerRect, type Pt } from '@contain3r/geometry';
import { outsideNear } from './pipe-route.js';
import { plumbingPlan } from './plumbing.js';

export { outsideNear };

export type Utility = 'water' | 'drain' | 'power' | 'gas';
export const UTILITY_LABELS: Readonly<Record<Utility, string>> = { water: 'Water', drain: 'Drain to sewer or septic', power: 'Electricity', gas: 'Gas' };
/** letters on the drawing */
export const UTILITY_MARKS: Readonly<Record<Utility, string>> = { water: 'W', drain: 'S', power: 'E', gas: 'G' };
export interface UtilityEntry {
  utility: Utility;
  /** just outside the wall of the ground floor; null when nothing in the design says where */
  at: Pt | null;
  /** what the owner entered for the lot; null when nothing is */
  lot: string | null;
  /** what is open about it */
  open: string;
}

export function utilityEntries(d: Design): UtilityEntry[] {
  const base = d.levels[0]?.id;
  const es = Object.values(d.entities);
  const boxes = es.flatMap((e) => (e.kind === 'container' && e.levelId === base ? [containerRect(e)] : []));
  if (!boxes.length) return [];
  const lot = (id: 'waterSupply' | 'sewer' | 'power' | 'gas') => (typeof d.conditions?.[id]?.value === 'string' ? d.conditions[id]!.value as string : null);
  const w = plumbingPlan(d);
  const panel = es.find((e) => e.kind === 'device' && e.type === 'panel');
  const gas = Object.values(d.energy ?? {}).includes('gas');
  return [
    ...(w.fixtures.length ? [
      { utility: 'water' as const, at: w.service, lot: lot('waterSupply'), open: 'Meter, main shut-off, depth below frost' },
      { utility: 'drain' as const, at: w.service, lot: lot('sewer'), open: 'Depth of the inlet, cleanout, distance from the water pipe' },
    ] : []),
    { utility: 'power', at: panel?.kind === 'device' ? outsideNear(boxes, { x: panel.cx, y: panel.cy }) : null, lot: lot('power'), open: panel ? 'Meter, overhead or underground, disconnect, grounding of the steel' : 'No panel is drawn yet' },
    ...(gas ? [{ utility: 'gas' as const, at: null, lot: lot('gas'), open: 'Gas is chosen for an appliance: the supplier and the licensed trade say where it comes in' }] : []),
  ];
}
