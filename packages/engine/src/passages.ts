/**
 * Every place where a pipe, cable or duct of this home has to pass its steel or floor (owner's brief 2026-12-30,
 * section 4: such holes are never added silently). The list is worked out from what is drawn and set beside the
 * penetrations somebody entered under Weatherproofing. It adds none: where a hole goes, how large it is and how it is
 * closed is for the trades and the structural engineer.
 */
import { PENETRATION_KINDS, type Design, type PenetrationKind } from '@contain3r/model/v4';
import { hvacPlan } from './hvac.js';
import { plumbingPlan } from './plumbing.js';
import { utilityEntries } from './utilities.js';

export interface Passage {
  kind: PenetrationKind;
  what: string;
  through: 'floor' | 'wall' | 'roof';
  /** null: at least one, how many is not known here */
  count: number | null;
  note?: string;
}
export interface PassageList {
  passages: Passage[];
  /** by kind: at least so many are needed, and so many are entered */
  kinds: { kind: PenetrationKind; needed: number; entered: number }[];
  /** no hole is drawn or counted for these */
  open: string[];
}

const cache = new WeakMap<Design, PassageList | null>();
/** null without a container */
export function passageList(d: Design): PassageList | null {
  if (!cache.has(d)) cache.set(d, look(d));
  return cache.get(d)!;
}
function look(d: Design): PassageList | null {
  const es = Object.values(d.entities);
  if (!es.some((e) => e.kind === 'container')) return null;
  const w = plumbingPlan(d);
  const air = hvacPlan(d);
  const passages: Passage[] = [];
  const add = (kind: PenetrationKind, what: string, through: Passage['through'], count: number | null, note?: string) => {
    if (count !== 0) passages.push({ kind, what, through, count, ...(note ? { note } : {}) });
  };
  // a dishwasher drains into the sink beside it
  const drains = w.fixtures.filter((f) => f.drainIn > 0 && f.type !== 'dishwasher');
  add('plumbing', 'Drains of fixtures, down through the floor', 'floor', drains.length, 'between the steel members under the floor, not through one');
  add('plumbing', 'Cold and hot water to fixtures, up through the floor', 'floor', w.fixtures.reduce((n, f) => n + Number(f.cold) + Number(f.hot), 0), 'fewer where pipes run on inside a wall');
  if (drains.length) add('roof', 'Vents of the drains', 'roof', null, 'the plumber says how many and where; some may be joined inside');
  const services = utilityEntries(d);
  add('electrical', 'Power into the home', 'wall', services.filter((s) => s.utility === 'power').length, 'the electrician and the power company set the place');
  add('electrical', 'Outdoor lights and outlets', 'wall', es.filter((e) => e.kind === 'device' && (e.type === 'outletOutdoor' || e.type === 'lightOutdoor')).length);
  add('plumbing', 'Gas into the home', 'wall', services.filter((s) => s.utility === 'gas').length);
  add('hvac', 'Refrigerant lines with their power and control', 'wall', air.runs.filter((r) => r.system === 'lineset').length, 'fewer where units share a way out');
  const ends = (what: (typeof air.ends)[number]['what']) => air.ends.filter((x) => x.what === what).length;
  add('hvac', 'Condensate drains', 'wall', ends('condensate'), 'often in the same hole as the refrigerant lines');
  add('hvac', 'Exhaust of bathrooms, range hood and dryer', 'wall', ends('exhaust'));
  add('hvac', 'Outside air taken in', 'wall', ends('intake'));
  const entered = Object.values(d.weatherproofing?.penetrations ?? {});
  return {
    passages,
    kinds: PENETRATION_KINDS.map((kind) => ({
      kind,
      needed: passages.filter((p) => p.kind === kind).reduce((n, p) => n + (p.count ?? 1), 0),
      entered: entered.filter((p) => p.kind === kind).reduce((n, p) => n + p.count, 0),
    })).filter((k) => k.needed > 0 || k.entered > 0),
    open: [
      ...(drains.length && d.levels.length > 1 ? ['pipes and ducts between floors, through the roof steel of one container and the floor of the next'] : []),
      'cameras, data and bells outdoors',
      'holes in members of the frame: none is assumed, and each would need the structural engineer',
    ],
  };
}
