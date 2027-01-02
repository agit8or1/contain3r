/**
 * Ways to heat and cool this home side by side (cost directive, section 44). Prices are the published averages the
 * estimate uses; ducts are straight ways from the middle of the home. None of it is sized: that takes a load calculation.
 */
import type { Design } from '@contain3r/model/v4';
import { energyOf, hvacPlan, servedFloor } from '@contain3r/engine';
import { PLAN_AVERAGES } from '../cost-averages.js';

type Money = { low: number; mid: number; high: number };
export interface ClimateWay {
  id: 'drawn' | 'fewer' | 'single' | 'central' | 'ducted' | 'mixed';
  label: string;
  what: string;
  outdoor: number | null;
  indoor: number | null;
  /** cents, national averages; null without a published price */
  cents: Money | null;
  /** rooms with air of their own once the doors are closed */
  rooms: number | null;
  good: string;
  bad: string;
}
export interface ClimateWays { ways: ClimateWay[]; rooms: number; indirect: string[]; /** Btu/h at the design temperatures; a size to talk about */ peak: { heatBtuh: number | null; coolBtuh: number | null }; ductFt: number }

const price = (k: keyof typeof PLAN_AVERAGES, n: number): Money => { const a = PLAN_AVERAGES[k]; return { low: a.low * n * 100, mid: a.mid * n * 100, high: a.high * n * 100 }; };
const plus = (a: Money, b: Money): Money => ({ low: a.low + b.low, mid: a.mid + b.mid, high: a.high + b.high });

export function climateWays(d: Design): ClimateWays | null {
  const served = servedFloor(d).rooms;
  if (!served.length) return null;
  const count = (t: string) => Object.values(d.entities).filter((e) => e.kind === 'device' && e.type === t).length;
  const heads = count('miniSplit');
  const outdoor = Math.min(heads, Math.max(1, count('heatPump')));
  const h = hvacPlan(d);
  const n = served.length;
  // ducts to each room, from the middle of the floor they are on, square to the walls
  let mm = 0;
  for (const l of d.levels) {
    const rs = served.filter((r) => r.room.levelId === l.id).map((r) => r.room.room);
    const all = rs.reduce((t, r) => t + r.areaMm2, 0);
    if (!all) continue;
    const mid = { x: rs.reduce((t, r) => t + r.labelAt.x * r.areaMm2, 0) / all, y: rs.reduce((t, r) => t + r.labelAt.y * r.areaMm2, 0) / all };
    mm += rs.reduce((t, r) => t + Math.abs(r.labelAt.x - mid.x) + Math.abs(r.labelAt.y - mid.y), 0);
  }
  const ductFt = mm / 304.8;
  const least = Math.max(1, heads - h.zones.filter((z) => z.marks.some((m) => /^AH/.test(m)) && z.room.areaMm2 < 9.3e6).length);
  const ways: ClimateWay[] = [];
  if (heads) ways.push({
    id: 'drawn', label: 'As drawn', what: `${outdoor} outdoor and ${heads} indoor units without ducts`, outdoor, indoor: heads,
    cents: plus(price('plan.zoneFirst', outdoor), price('plan.zoneNext', heads - outdoor)), rooms: h.zones.length,
    good: 'Each room with a unit is set by itself. Small holes in the steel, no ducts.', bad: 'Each indoor unit has a filter to clean and condensate to lead away. An outdoor unit that stops takes all its rooms along.',
  });
  if (heads > least) ways.push({
    id: 'fewer', label: 'Fewer indoor units', what: `${least} indoor units: none of their own in rooms under 100 sq ft, which get air through a fan or grille`, outdoor: Math.min(outdoor, least), indoor: least,
    cents: plus(price('plan.zoneFirst', Math.min(outdoor, least)), price('plan.zoneNext', least - Math.min(outdoor, least))), rooms: null,
    good: 'Less equipment that is larger than a small room needs, and runs longer at low power.', bad: 'The small rooms need a fan, a duct or a grille that somebody designs. An open doorway alone does not count. Those parts are not in the price.',
  });
  if (heads > 1) ways.push({
    id: 'single', label: 'An outdoor unit for each indoor one', what: `${heads} pairs without ducts`, outdoor: heads, indoor: heads, cents: price('plan.zoneFirst', heads), rooms: h.zones.length,
    good: 'One that fails stops one room. Each runs at the power its room needs.', bad: `${heads} outdoor units to place, feed with a circuit each and hear.`,
  });
  ways.push({
    id: 'central', label: 'One heat pump with ducts', what: `1 outdoor unit, an air handler and about ${Math.round(ductFt / 5) * 5} ft of duct to ${n} rooms`, outdoor: 1, indoor: 1,
    cents: plus(price('plan.centralUnit', 1), price('plan.ducts', ductFt)), rooms: n,
    good: 'Air to every room with a grille, one filter, and a place for a dehumidifier and fresh air.', bad: 'Ducts take headroom under a container ceiling and cut each steel wall they cross, which the engineer looks at: those cuts are not in the price. Each closed room needs a way back for the air.',
  }, {
    id: 'ducted', label: 'Small ducted units', what: 'one hidden unit with short ducts for each group of rooms', outdoor: null, indoor: null, cents: null, rooms: null,
    good: 'Serves several small rooms with one unit and few cuts in the steel.', bad: 'Needs a lowered ceiling, and a hatch for service. No published price could be read: ask for an offer.',
  }, {
    id: 'mixed', label: 'Mixed', what: 'units without ducts in large rooms, a small ducted one for bedrooms and baths', outdoor: null, indoor: null, cents: null, rooms: null,
    good: 'Often suits long rows of small rooms beside one large one.', bad: 'Two kinds of equipment. No published price: ask for an offer.',
  });
  return { ways, rooms: n, indirect: h.indirect.map((r) => r.name), peak: energyOf(d).peak, ductFt };
}
