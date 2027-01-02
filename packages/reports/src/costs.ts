/**
 * The estimated cost in the build plans (owner request 2026-12-23: "a total estimated cost, with
 * breakdown on build plan"). The total is the design's quantities at the project's allowance rates:
 * published averages with their typical range and sources (ADR 0023), or rates the owner entered.
 * What has no rate is listed as not in the total, never as $0. Prices entered in the project
 * (products, labour, contractors) are a second view and are not added to it.
 */
import { hvacPlan, courtyardWater, shellSurvey, computeTakeoff, designSnapshot, foundationSurvey, plumbingPlan, gutterFeet, roofAreaParts, roofingSurvey, servedFloor, type ProjectEstimate, type QuantityLine, type RoofAreaParts } from '@contain3r/engine';
import { bathroomSort, PLACING_WAYS, FINISH_LEVELS, INTERIOR_METHODS, atLevel, ownTrades, type FinishLevel, BUILD_WAYS, type BuildWay, PRICE_REACH, pickPrice, priceAmount, reachOf, type CostScope, type InteriorMethod, type SteelMethod, type WorkTrade, inText, WATER_HEATERS, isLowVoltage, isPowerDevice, CONDITION_SOURCE_LABELS, COST_CATEGORIES, FOUNDATION_LABELS, FURNITURE_DEFS, PREP_ITEMS, PREP_ITEM_IDS, SUPPLY_KINDS, supplyTotals, supplySizeLabel, MARKET_AVERAGES, MARKET_REGION, OPENING_DEFS, RATE_CATEGORIES, allowanceSourceText, type ContainerEntity, type Design, type FurnitureEntity, type MarketAverage, type RoofSystem } from '@contain3r/model/v4';
import { containerRect, containsPt, entityRect, joinCut, openingNeighbour, rectsIntersect, sharedFace } from '@contain3r/geometry';
import { deliveryRate, OWN_SUMS, OWN_SUM_KEYS, PLAN_AVERAGES, PLAN_GROUPS, PLAN_RESEARCHED, wallRemovedRate, type PlanAverage, type PlanRateKey } from './cost-averages.js';
import { formatMoney, type Cell, type Column, type Section } from './doc.js';
import { FINISH_AVERAGES, type FinishAverage } from './costing/finish-averages.js';
import { interiorCount } from './costing/interior.js';
import type { RoomCosts } from './costing/rooms.js';
import type { JobMoney } from './costing/job.js';
import { NO_GAP, SCOPE_STATES, withBids, type Said, applyScopes, costPer, costStages, costTotals, openScopes, scopeLines, scopeTrust } from './costing/scopes.js';
import type { Labor } from './costing/labor.js';
import { steelWork } from './costing/steel.js';
import { overlapsOf, type Overlap } from './costing/overlaps.js';

/** how the quantity of a line was got; the rate is another matter */
export const QUANTITY_BASES = {
  counted: 'counted on the plans',
  measured: 'measured on the plans',
  calculated: 'worked out from the plans',
  assumed: 'assumed, not on the plans',
  entered: 'a sum you entered',
} as const;
export type QuantityBasis = keyof typeof QUANTITY_BASES;
export interface CostRow {
  key: string;
  group: string;
  label: string;
  quantity: number;
  unit: string;
  rateCents: number;
  cents: number;
  lowCents: number;
  highCents: number;
  basis: QuantityBasis;
  /** entered by the owner: no range */
  own: boolean;
  /** why it is a provisional sum and no count from the drawing; absent when the drawing decides it */
  provisional?: string;
  /** its published sources are few or disagree widely */
  weak?: boolean;
  source: string;
  /** how the amount was got (section 3 of the cost directive) */
  method: CostMethod;
  /** who does it, where the estimate knows the trade */
  trade?: WorkTrade;
  /** done by the owner: the amount is the material alone */
  self?: boolean;
  /** what the same work would be with a contractor, when `self` */
  hiredCents?: number;
  /** a quote the owner has, for this home */
  quoted?: boolean;
  /** how much of it is above the typical price, by the level of finish */
  upgradeCents?: number;
  /** hours of work, where they are known */
  hours?: number;
  /** design objects it is counted on, where they are known one by one */
  objects?: string[];
}
/** the ways an amount is got; the ones the project's own estimate has are in the engine's estimate */
export const COST_METHODS = {
  installed: 'published price with the work in it',
  material: 'published price of the material, without work',
  bought: 'published price of a thing bought',
  floor: 'a price for each square foot of floor',
  allowance: 'a provisional sum',
  quote: 'a price or sum entered in this project',
  work: 'hours, steel and equipment at entered rates',
} as const;
export type CostMethod = keyof typeof COST_METHODS;
export interface PlanCost {
  rows: CostRow[];
  groups: { label: string; cents: number; lowCents: number; highCents: number }[];
  totalCents: number;
  lowCents: number;
  highCents: number;
  /** counted from the drawing, and what is a provisional sum until someone decides it */
  countedCents: number;
  provisionalCents: number;
  /** percentages the owner entered under Rates, on the total; not in totalCents */
  added: { label: string; percent: number; cents: number; category: 'overhead' | 'markup' | 'contingency' }[];
  /** what the owner said about parts of the project */
  scopes: Partial<Record<CostScope, Said>>;
  way: BuildWay;
  bedrooms: number;
  containers: number;
  /** floor area the finish and wiring are counted on */
  areaSf: number;
  /** outside faces of the containers, and the usable floor between the finishes */
  grossSf: number;
  finishedSf: number;
  /** of the finished floor: inside the insulated shell, with a unit or grille in the room (0 until one is drawn), and in rooms to live in */
  thermalSf: number;
  servedSf: number;
  habitableSf: number;
  /** what the design has, or a home needs, that is not in the total */
  excluded: { label: string; what: string }[];
  /** how the interior is counted, and the same by the other method, for comparison only; null where that cannot be said */
  interior: { method: InteriorMethod; level: FinishLevel; cents: number; otherCents: number | null };
  /** the steel: by the opening, or by cuts, hours and pounds */
  steel: SteelMethod;
  /** prices that have, or may have, the same work in them */
  overlaps: Overlap[];
  /** the local cost index the averages were multiplied by */
  region: { pct: number; from: string } | null;
}
const LARGE_CUT_MM = 1524;
/** an opening between two containers wider than this is priced like a wall that is gone: it needs a beam, which the rate of a large opening does not have */
const BEAM_CUT_MM = 2438;
const rateOf = (key: string): MarketAverage | undefined => MARKET_AVERAGES[key] ?? (PLAN_AVERAGES as Readonly<Record<string, MarketAverage>>)[key];
const GROUPS: Readonly<Record<string, string>> = { containers: 'Containers', openings: 'Doors and windows', walls: 'Interior walls', outdoor: 'Decks, stairs and roofs', finish: 'Interior finish' };
const BOUGHT = /^(container\.|plan\.(fridge|range|dishwasher|washer|dryer)$)/;
/** what the site, an engineer or an authority decides: the quantity or the rate is an assumption, whatever is drawn */
const PROVISIONAL: Readonly<Partial<Record<PlanRateKey, string>>> = {
  'plan.wallRemoved': 'the engineer’s steel decides it',
  'plan.pier': 'soil and engineer decide it',
  'plan.slab': 'soil and engineer decide it',
  'plan.delivery': 'distance and access decide it',
  'plan.crane': 'one visit is assumed',
  'plan.engineer': 'a fee to be offered',
  'plan.permits': 'the building department decides it',
  'plan.electricService': 'the utility and the lot decide it',
  'plan.waterService': 'the utility and the lot decide it',
  'plan.sewerService': 'the utility and the lot decide it',
  'plan.survey': 'the surveyor offers it',
  'plan.soilReport': 'the soil engineer offers it',
  'plan.septic': 'the soil and the health department decide it',
  'plan.well': 'depth and water decide it',
};
const hours = (n: number) => `${Math.round(n).toLocaleString('en-US')} hours`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

/** one each because a home needs it, not because it is drawn */
const ASSUMED: ReadonlySet<string> = new Set(['plan.survey', 'plan.soilReport', 'plan.crane', 'plan.engineer', 'plan.permits', 'plan.electricService', 'plan.waterService', 'plan.sewerService']);
/** from the size of something else: the floor, or the corners of the containers */
const WORKED_OUT: ReadonlySet<string> = new Set(['finish.interior', 'plan.wiring', 'plan.pier', 'plan.slab']);
function basisOf(d: Design, r: Pick<CostRow, 'key' | 'unit'>): QuantityBasis {
  if (r.unit === 'sum') return 'entered';
  if (ASSUMED.has(r.key) || (r.key === 'plan.pier' && !d.foundation)) return 'assumed';
  if (WORKED_OUT.has(r.key)) return 'calculated';
  return r.unit === 'ea' ? 'counted' : 'measured';
}

/** the local cost index a person entered with the site conditions, and where it is from; null while the national averages stand */
export function regionOf(d: Design): { pct: number; from: string } | null {
  const c = d.conditions?.costIndexPct;
  return typeof c?.value === 'number' && c.value !== 100 ? { pct: c.value, from: c.reference ?? CONDITION_SOURCE_LABELS[c.source] } : null;
}

const ROOF_RATES: Readonly<Record<Exclude<RoofSystem, 'factory'>, PlanRateKey>> = { tpo: 'plan.roofMembrane', epdm: 'plan.roofMembrane', pvc: 'plan.roofPvc', 'standing-seam': 'plan.roofMetal', 'container-upgrade': 'plan.roofCoating', 'over-roof': 'plan.roofMetal' };
/** the share of an exposed container roof that no roof drawn on the plan covers: a drawn one has its own line */
function bareShare(d: Design, containerId: string, levelId: string, openMm2: number): number {
  const c = d.entities[containerId];
  if (c?.kind !== 'container' || !(openMm2 > 0)) return 0;
  const r = containerRect(c);
  const above = d.levels[d.levels.findIndex((l) => l.id === levelId) + 1]?.id;
  const over = Object.values(d.entities).flatMap((e) => (e.kind === 'container' && e.levelId === above ? [containerRect(e)] : e.kind === 'outdoor' && e.levelId === levelId && (e.type === 'roofFlat' || e.type === 'roofPitched') ? [entityRect(d, e)!] : [])).filter((o) => rectsIntersect(o, r));
  const cuts = (lo: number, hi: number, at: number[]) => [...new Set([lo, hi, ...at.filter((v) => v > lo && v < hi)])].sort((a, b) => a - b);
  const xs = cuts(r.minX, r.maxX, over.flatMap((o) => [o.minX, o.maxX]));
  const ys = cuts(r.minY, r.maxY, over.flatMap((o) => [o.minY, o.maxY]));
  let bare = 0;
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < ys.length; j++) {
      const p = { x: (xs[i]! + xs[i - 1]!) / 2, y: (ys[j]! + ys[j - 1]!) / 2 };
      if (!over.some((o) => containsPt(o, p))) bare += (xs[i]! - xs[i - 1]!) * (ys[j]! - ys[j - 1]!);
    }
  return Math.min(1, bare / openMm2);
}
/** Square feet of the chosen covering that lie on the containers themselves, and where they come from, and feet of gutter. */
export function roofQuantities(d: Design): { sf: number; gutterFt: number; parts: RoofAreaParts } {
  const none = { plan: 0, openings: 0, overhang: 0, slope: 0, total: 0 };
  const rs = roofingSurvey(d);
  if (!rs || !d.roofing) return { sf: 0, gutterFt: 0, parts: none };
  const { overhangIn, gutters } = d.roofing;
  // the original steel is there already: only a roof over a courtyard would be new
  const parts = rs.plans.filter((p) => !p.factory).reduce((t, p) => {
    const a = roofAreaParts(rs.facts.get(p.part.containerId)!, p.pitchIn12, overhangIn);
    const share = bareShare(d, p.part.containerId, p.part.levelId, p.part.planMm2);
    return { plan: t.plan + a.plan * share, openings: t.openings + a.openings * share, overhang: t.overhang + a.overhang * share, slope: t.slope + a.slope * share, total: t.total + a.total * share };
  }, none);
  return { sf: parts.total + rs.coveredYardSf, gutterFt: gutters?.enabled ? sum(rs.gutters.map((g) => gutterFeet(g, overhangIn))) : 0, parts };
}

type RawRow = Omit<CostRow, 'basis' | 'method'> & { method?: CostMethod };
export function planCost(d: Design): PlanCost {
  const { allowances } = computeTakeoff(d);
  // doors in interior walls have their own rates: the model's door rate is for an exterior door
  const inside = (t: string) => Object.values(d.entities).filter((e) => e.kind === 'opening' && e.type === t && e.hostId !== null && d.entities[e.hostId]?.kind === 'wall').length;
  const split: Record<string, number> = { 'opening.door': inside('door') };
  const raw: RawRow[] = allowances.lines.map((x) => ({ ...x, quantity: x.quantity - (split[x.key] ?? 0) })).filter((l) => l.quantity > 0).map((l): RawRow => {
    const m = l.source === 'market-average' ? MARKET_AVERAGES[l.key] : undefined;
    const at = (dollars: number) => Math.round(l.quantity * dollars * 100);
    const cents = Math.round(l.quantity * l.rateCents);
    return { key: l.key, group: GROUPS[l.category] ?? l.category, label: l.label, quantity: l.quantity, unit: l.unit, rateCents: l.rateCents, cents, lowCents: m ? at(m.low) : cents, highCents: m ? at(m.high) : cents, own: !m, source: allowanceSourceText({ source: l.source }) };
  });
  // the rest of the build: counted from the design, at the averages of cost-averages.ts or the owner's rate
  const es = Object.values(d.entities);
  const put = (key: PlanRateKey, quantity: number, label?: string, rate?: { low: number; mid: number; high: number }, more: Partial<RawRow> = {}) => {
    if (!(quantity > 0)) return;
    const m: PlanAverage = { ...PLAN_AVERAGES[key], ...rate };
    const own = d.allowances[key];
    const at = (dollars: number) => Math.round(quantity * dollars * 100);
    const cents = own ? Math.round(quantity * own.rateCents) : at(m.mid);
    raw.push({ key, group: PLAN_GROUPS[m.group], label: label ?? m.label, quantity, unit: m.unit, rateCents: own ? own.rateCents : Math.round(m.mid * 100), cents, lowCents: own ? cents : at(m.low), highCents: own ? cents : at(m.high), own: !!own, source: own ? allowanceSourceText(own) : `published average ${m.researched ?? PLAN_RESEARCHED}`, ...(!own && PROVISIONAL[key] ? { provisional: PROVISIONAL[key] } : {}), ...(!own && m.weak ? { weak: true } : {}), ...more });
  };
  const excluded: PlanCost['excluded'] = [];
  const no = (label: string, what: string) => excluded.push({ label, what });
  const kindOf = (...types: string[]) => es.filter((e): e is FurnitureEntity => e.kind === 'furniture' && types.includes(e.type));
  const device = (t: string) => es.filter((e) => e.kind === 'device' && e.type === t).length;
  const boxes = es.filter((e) => e.kind === 'container').length;
  const areaSf = sum(raw.filter((r) => r.key === 'finish.interior').map((r) => r.quantity));
  // French doors outdoors have a rate; those in interior walls do not
  const left = (c: QuantityLine['category']) => allowances.unpriced.filter((l) => l.category === c).map((l) => (l.key === 'opening.frenchDoor' ? { ...l, quantity: inside('frenchDoor') } : l)).filter((l) => l.quantity > 0);
  put('plan.doorFrench', sum(allowances.unpriced.filter((l) => l.key === 'opening.frenchDoor').map((l) => l.quantity)) - inside('frenchDoor'));

  // the interior: part by part from the material list, or one price for the floor; never both
  const costing = d.costing;
  const level = costing?.level ?? 'standard';
  const ownWork = ownTrades(costing);
  const ownFinish = d.allowances['finish.interior']?.source === 'user';
  const method: InteriorMethod = costing?.interior ?? (ownFinish ? 'blanket' : 'detailed');
  const wallsPriced = (k: string) => d.allowances[k]?.source === 'user';
  const counted = boxes ? interiorCount(d, new Set(['wall.interior', 'wall.partition'].filter(wallsPriced))) : null;
  const undone: string[] = [];
  const detail = (counted?.lines ?? []).map((l) => {
    const m: FinishAverage = FINISH_AVERAGES[l.key];
    const own = !!d.allowances[l.key];
    const self = !own && ownWork.has(m.trade);
    if (self && !m.bare) undone.push(l.label ?? m.label);
    const by = self && m.bare ? m.bare : m;
    return { l, m, self: self && !!m.bare, by: { low: by.low, mid: atLevel(by, level), high: by.high }, hired: atLevel(m, level) };
  });
  const byFloor = raw.filter((r) => r.key === 'finish.interior' || (/^wall\.(interior|partition)$/.test(r.key) && !wallsPriced(r.key)));
  const byFloorCents = sum(byFloor.map((r) => r.cents));
  const shell = (k: string) => k.startsWith('plan.out');
  const ownShell = !!d.allowances['plan.sumOutside']?.rateCents;
  {
    if (method === 'detailed') for (const x of byFloor) raw.splice(raw.indexOf(x), 1);
    for (const { l, m, self, by, hired } of detail.filter((x) => (shell(x.l.key) ? !ownShell : method === 'detailed')))
      put(l.key, l.quantity, `${l.label ?? m.label}${self ? ', material only' : ''}`, by, {
        trade: m.trade, objects: l.objects,
        ...(FINISH_LEVELS[level].at > 1 && !d.allowances[l.key] ? { upgradeCents: Math.round(l.quantity * by.mid * 100) - Math.round(l.quantity * (self ? m.bare! : m).mid * 100) } : {}),
        ...(self ? { self: true, hiredCents: Math.round(l.quantity * hired * 100), method: 'material' as const } : {}),
        ...(l.provisional && !d.allowances[l.key] ? { provisional: l.provisional } : {}),
      });
    if (counted?.open.length && method === 'detailed') no('Parts of the inside and the outside walls without a price', counted.open.map((x) => `${x.label} (${x.what})`).join(', '));
    if (detail.some((x) => x.self)) no('Tools and rentals for your own work', 'what you have and what you need to buy or rent is not known');
    if (undone.length) no('Work you do yourself, still at a contractor’s price', `${undone.join(', ')}: no price of the material alone is on record, so nothing is taken off`);
  }
  const partitionFinishCents = counted ? sum(detail.filter((x) => x.l.key === 'plan.finBoardWall' || x.l.key === 'plan.finPaintWall').map((x) => Math.round((x.l.quantity - x.l.onRooms) * x.by.mid * 100))) : null;
  const interiorCents = (rows: readonly RawRow[]) => sum(rows.filter((r) => r.key === 'finish.interior' || /^wall\./.test(r.key) || r.key.startsWith('plan.fin')).map((r) => r.cents));
  const interior: PlanCost['interior'] = {
    method, level, cents: interiorCents(raw),
    otherCents: !boxes ? null : method === 'detailed' ? byFloorCents : sum(detail.filter((x) => !shell(x.l.key)).map((x) => Math.round(x.l.quantity * x.by.mid * 100))),
  };
  put('plan.doorInside', inside('door'));
  put('plan.doorPocket', inside('pocketDoor'));
  put('plan.doorBifold', inside('bifoldDoor'));
  put('plan.doorBarn', inside('barnDoor'));

  const wired = left('electrical').length > 0;
  if (wired) {
    put('plan.wiring', areaSf);
    put('plan.panel', Math.max(1, device('panel')));
    put('plan.ceilingFan', device('ceilingFan'));
    put('plan.recessed', device('recessed'));
    put('plan.alarm', device('smokeAlarm'));
    const lights = device('light') + device('pendant') + device('wallLight') + device('lightOutdoor');
    if (lights) no('Light fixtures', `${count(lights, 'light')}. One of the wiring sources includes ordinary fixtures, the others do not`);
  } else if (boxes) no('Electrical work', 'no outlets, lights or panel are on the plans yet');

  const water = plumbingPlan(d);
  const fixtures = new Set(water.fixtures.map((f) => f.id));
  // the averages are for a bathroom or a kitchen, however far its pipes run; a rate by the foot on top would count pipe twice
  const pipeMm = (drain: boolean) => sum(water.pipe.filter((q) => (q.system === 'drain') === drain).map((q) => q.lengthMm));
  if (water.pipe.length) no('Extra for long pipe runs', `about ${Math.round(pipeMm(false) / 304.8)} ft of water pipe and ${Math.round(pipeMm(true) / 304.8)} ft of drain as drawn. The averages are by the room, not by length: ask the plumber to price these runs`);
  // by what stands in the room, never by its name: a “Powder room” costs what a half bathroom costs
  const half = Math.min(kindOf('toilet').length, designSnapshot(d).rooms.filter((r) => r.use === 'bathroom' && bathroomSort(r.furniture.map((e) => e.type)) === 'half').length);
  put('plan.roughBath', kindOf('toilet').length - half);
  put('plan.roughHalf', half);
  put('plan.roughKitchen', kindOf('sink').length);
  const small = kindOf('sinkLaundry', 'sinkUtility', 'sinkBar').length;
  put('plan.roughFixture', kindOf('washer').length + small);
  put('plan.toilet', kindOf('toilet').length);
  put('plan.vanity', kindOf('vanity', 'vanitySmall', 'vanityDouble').length);
  put('plan.laundrySink', small);
  put('plan.vanityWall', kindOf('vanityWall').length);
  put('plan.tubShower', kindOf('bathtubShower').length);
  put('plan.shower', kindOf('shower', 'showerMedium', 'showerWalkIn', 'showerLarge', 'showerExtraLarge').length);
  put('plan.bathtub', kindOf('bathtub', 'tubFreestanding').length);
  put('plan.kitchenSink', kindOf('sink').length);
  // the published averages are for electric heaters: a gas one is not priced with them
  const heat = d.energy?.water;
  const heaters = kindOf('waterHeater').length + device('tanklessHeater');
  // what the averages are not about has no price: a plain tank is not put in its place
  const kind = d.waterHeater;
  if (heaters && (kind === 'solar' || kind === 'other')) no(`Water heater: ${inText(WATER_HEATERS[kind].label)}`, 'get a quote: no rate is on record for this kind');
  else if (kind === 'heat-pump') put('plan.heaterHeatPump', heaters);
  else if (kind === 'electric-tankless') put('plan.heaterTankless', heaters);
  else if (kind === 'electric-tank') put('plan.heaterTank', heaters);
  else if (heat === 'gas') {
    if (heaters) no('Gas water heater', 'get a quote: the averages on record are for electric ones');
  } else {
    const as = heat ? '' : ' (electric or gas is not chosen: priced as electric)';
    put('plan.heaterTank', kindOf('waterHeater').length, `${PLAN_AVERAGES['plan.heaterTank'].label}${as}`);
    put('plan.heaterTankless', device('tanklessHeater'), `${PLAN_AVERAGES['plan.heaterTankless'].label}${as}`);
  }
  if ((heat === 'gas' && heaters) || (d.energy?.range === 'gas' && kindOf('stove').length) || (d.energy?.dryer === 'gas' && kindOf('dryer').length)) no('Gas pipe and connection', 'from the meter or tank to each appliance, with vents; not designed yet');
  if (fixtures.size && !kindOf('waterHeater').length && !device('tanklessHeater')) no('Water heater', 'none is on the plans');

  const heads = device('miniSplit');
  const outdoor = Math.min(heads, Math.max(1, device('heatPump')));
  put('plan.zoneFirst', outdoor);
  put('plan.zoneNext', heads - outdoor);
  put('plan.hood', device('rangeHood'));
  put('plan.bathFan', device('exhaustFan'));
  if (Object.values(d.entities).some((e) => e.kind === 'device' && isLowVoltage(e.type))) no('Network and security', 'priced apart, in the list of optional upgrades; what has no price there needs a quote');
  if (d.power?.mount || d.power?.panels || Object.values(d.entities).some((e) => e.kind === 'device' && isPowerDevice(e.type))) no('Solar, battery and backup power', 'priced apart, in the list of optional upgrades; what fixes them to the roof needs a quote');
  put('plan.freshAir', device('freshAir'));
  const central = kindOf('hvac').length;
  put('plan.centralUnit', central);
  if (central) {
    const mm = hvacPlan(d).totals.reduce((t, x) => t + (x.system === 'supply' || x.system === 'return' ? x.lengthMm : 0), 0);
    if (mm) put('plan.ducts', mm / 304.8);
    else no('Ducts', 'an air handler is drawn without grilles: lay out heating and cooling to have them measured');
  }
  if (!central && boxes && !heads) no('Heating and cooling', 'none is on the plans yet');

  // a sink drawn on a counter or island is part of its run
  const tops = kindOf('counter', 'counterMedium', 'counterSmall', 'island');
  const on = (f: FurnitureEntity) => tops.some((t) => {
    const w = FURNITURE_DEFS[t.type];
    const side = t.rot === 90 || t.rot === 270;
    return t.levelId === f.levelId && Math.abs(f.cx - t.cx) < (side ? w.depthMm : w.widthMm) / 2 && Math.abs(f.cy - t.cy) < (side ? w.widthMm : w.depthMm) / 2;
  });
  const base = [...tops, ...kindOf('sink').filter((f) => !on(f))];
  const surface = [...base, ...kindOf('dishwasher').filter((f) => !on(f))];
  put('plan.cabinets', sum([...base, ...kindOf('pantry')].map((f) => FURNITURE_DEFS[f.type].widthMm)) / 304.8);
  put('plan.countertop', sum(surface.map((f) => FURNITURE_DEFS[f.type].widthMm * FURNITURE_DEFS[f.type].depthMm)) / 92903.04);
  put('plan.fridge', kindOf('fridge').length);
  put('plan.range', kindOf('stove').length);
  put('plan.dishwasher', kindOf('dishwasher').length);
  put('plan.washer', kindOf('washer').length);
  put('plan.dryer', kindOf('dryer').length);

  // the rates are for an opening in a container wall: between two containers it goes through two of them
  const cut = { door: 0, window: 0, large: 0 };
  const containers = es.filter((e): e is ContainerEntity => e.kind === 'container');
  /** removed walls by their length in feet: a short one does not cost what a long one does */
  const gone = new Map<number, number[]>();
  for (const e of es) {
    if (e.kind === 'join') {
      const [a, b] = [d.entities[e.a], d.entities[e.b]];
      const c = a?.kind === 'container' && b?.kind === 'container' ? joinCut(a, b, e) : null;
      const long = c ? c.to - c.from : (e.removal?.widthMm ?? BEAM_CUT_MM);
      if (e.removal && e.removal.widthMm <= BEAM_CUT_MM) cut.large += 2;
      else gone.set(Math.round(long / 304.8), [...(gone.get(Math.round(long / 304.8)) ?? []), long]);
    }
    const host = e.kind === 'opening' && e.hostId !== null ? d.entities[e.hostId] : undefined;
    if (e.kind !== 'opening' || host?.kind !== 'container') continue;
    const through = openingNeighbour(e, host, containers);
    if (through && e.type === 'cutout' && e.widthMm > BEAM_CUT_MM) {
      const ft = Math.round(e.widthMm / 304.8);
      gone.set(ft, [...(gone.get(ft) ?? []), e.widthMm]);
    } else cut[e.widthMm >= LARGE_CUT_MM ? 'large' : OPENING_DEFS[e.type].kind === 'window' ? 'window' : 'door'] += through ? 2 : 1;
  }
  // the steel by cuts, hours and pounds, once the shop's figures are complete enough; the prices by the opening until then
  const work = boxes ? steelWork(d) : null;
  const byWork = costing?.steel === 'work' && !!work?.cutFt && !work.wants.length;
  if (costing?.steel === 'work' && work?.wants.length) no('Steel worked out from hours and pounds', `not used yet: enter ${work.wants.map((x) => inText(x)).join(', ')}. The published prices by the opening are in the total until then`);
  const shopFrom = costing?.shopFrom ? `figures entered here: ${costing.shopFrom}` : 'figures entered here';
  for (const l of work?.lines ?? [])
    if (byWork || l.key === 'steel.join')
      raw.push({ key: l.key, group: PLAN_GROUPS.steel, label: l.label, quantity: l.quantity, unit: l.unit, rateCents: l.rateCents, cents: l.cents, lowCents: l.cents, highCents: l.cents, own: true, source: shopFrom, method: 'work', ...(l.hours ? { hours: l.hours } : {}) });
  if (byWork && work!.open.length) no('Steel work without a figure', work!.open.join(', '));
  const steelFrom = raw.length;
  put('plan.cutDoor', cut.door);
  put('plan.cutWindow', cut.window);
  put('plan.cutLarge', cut.large);
  if (d.allowances['plan.wallRemoved']) put('plan.wallRemoved', sum([...gone.values()].map((x) => x.length)));
  else for (const [ft, xs] of [...gone].sort((p, q) => q[0] - p[0])) put('plan.wallRemoved', xs.length, `${PLAN_AVERAGES['plan.wallRemoved'].label}, ${ft} ft long`, wallRemovedRate(sum(xs) / xs.length));

  if (byWork) raw.splice(steelFrom, raw.length - steelFrom, ...raw.slice(steelFrom).filter((r) => !/^plan\.(cut|wallRemoved)/.test(r.key)));
  const areaSfGround = sum(es.filter((e): e is ContainerEntity => e.kind === 'container' && e.levelId === d.levels[0]?.id).map((e) => { const r = containerRect(e); return ((r.maxX - r.minX) * (r.maxY - r.minY)) / 92903.04; }));
  if (boxes) {
    const system = d.foundation?.system ?? 'piers';
    const f = foundationSurvey(d.foundation ? d : { ...d, foundation: { system: 'piers', shareCorners: true, containers: {}, floor: { treatment: 'retain' } } });
    if (system === 'piers') put('plan.pier', f?.supports ?? 0, d.foundation ? undefined : 'Concrete pier at each container corner (assumed)');
    else if (system === 'slab') put('plan.slab', f?.slabSf ?? 0);
    else no('Foundation', `${FOUNDATION_LABELS[system]}: no rate is on record`);
    const miles = d.conditions?.depotMi?.value;
    const placing = costing?.placing;
    const loads = placing?.loads ?? boxes;
    put('plan.delivery', loads, loads !== boxes ? `Delivery of ${count(boxes, 'container')} in ${count(loads, 'load')}${typeof miles === 'number' ? `, ${miles} mi` : ''}` : typeof miles === 'number' ? `Delivery of a container, ${miles} mi` : undefined, typeof miles === 'number' ? deliveryRate(miles) : undefined);
    if ((placing?.way ?? 'crane') === 'crane') put('plan.crane', placing?.visits ?? 1, placing?.visits ? `Crane, ${count(placing.visits, 'visit')}` : 'Crane, one visit (assumed)');
    else {
      const up = es.some((e) => e.kind === 'container' && e.levelId !== d.levels[0]?.id);
      no('Setting the containers without a crane', `${PLACING_WAYS[placing!.way!].toLowerCase()}: ask the hauler what that costs here and how much straight, firm ground it needs${up ? '. Containers on an upper floor still need a crane, and it is not counted' : ''}; no rate is on record`);
    }
    if (d.foundation?.moisture?.groundCover) put('plan.groundCover', areaSfGround);
    if (!d.allowances['plan.sumSite']?.rateCents) put('plan.soilReport', 1, 'Soil test and report (assumed)');
    put('plan.survey', 1, 'Survey of the lot (assumed)');
    put('plan.engineer', 1);
    put('plan.permits', 1);
    // what stands at the lot is the owner's entry; a connection to something else than the city's main or line has no rate
    const lot = (id: 'power' | 'waterSupply' | 'sewer') => d.conditions?.[id]?.value;
    const extend = (what: string) => no(`Bringing ${what} to the lot`, 'the connection in the total starts from a main or line near the lot; the utility says what the way there costs');
    const serve = (key: 'plan.electricService' | 'plan.waterService' | 'plan.sewerService', at: unknown, what: string) => {
      put(key, 1, at === undefined ? `${PLAN_AVERAGES[key].label} (assumed)` : at === 'None yet' ? `${PLAN_AVERAGES[key].label} (assumed: nothing is at the lot yet)` : undefined);
      if (at === 'None yet' || at === 'To be extended' || at === 'Public, to be extended') extend(what);
    };
    if (lot('power') === 'Off grid') no('Electricity without the grid', 'panels, batteries, generator and their equipment are not designed: get a quote; no connection to a line is in the total');
    else serve('plan.electricService', lot('power'), 'electricity');
    if (fixtures.size) {
      if (lot('waterSupply') === 'Well') put('plan.well', 1);
      else serve('plan.waterService', lot('waterSupply'), 'city water');
      if (lot('sewer') === 'Septic system') put('plan.septic', 1);
      else serve('plan.sewerService', lot('sewer'), 'the city sewer');
    }
  }

  const priced = new Set(['fridge', 'stove', 'dishwasher', 'washer', 'dryer', 'counter', 'counterMedium', 'counterSmall', 'island', 'pantry', 'hvac', 'waterHeater']);
  const things = es.filter((e) => e.kind === 'furniture' && !fixtures.has(e.id) && !priced.has(e.type)).length;
  if (things) no('Furniture', `${count(things, 'item')} on the plans`);
  const bought = d.containerSupply?.chosen && d.containerSupply.offers[d.containerSupply.chosen]?.buy;
  for (const c of ['containers', 'openings', 'walls', 'outdoor', 'finish'] as const) {
    const l = left(c).filter((x) => !(c === 'containers' && bought && Object.hasOwn(bought, x.key.split('.')[1] ?? ''))).filter((x) => !((x.key === 'opening.pocketDoor' || x.key === 'opening.bifoldDoor' || x.key === 'opening.barnDoor') && x.quantity <= inside(x.key.slice(8))));
    if (l.length) no(`${GROUPS[c]} without a rate`, l.map((x) => `${x.label} (${Math.round(x.quantity * 10) / 10} ${x.unit})`).join(', '));
  }
  // the owner's own sum for the outside has the roof in it: nothing is counted beside it
  const roofed = !!d.roofing && !d.allowances['plan.sumOutside'];
  if (roofed && d.roofing) {
    const { system, overRoofCovering } = d.roofing;
    const key = system === 'over-roof' && overRoofCovering === 'membrane' ? 'plan.roofMembrane' : system === 'factory' ? null : ROOF_RATES[system];
    const { sf, gutterFt } = roofQuantities(d);
    // a pitched roof on the plan is priced as the middle of shingles and metal until metal is chosen for it
    const drawn = key === 'plan.roofMetal' ? raw.findIndex((r) => r.key === 'outdoor.roofPitched' && !r.own) : -1;
    if (key) put(key, sf + (drawn < 0 ? 0 : raw.splice(drawn, 1)[0]!.quantity));
    else no('Original steel roofs, kept', `no new roof is charged for ${roofingSurvey(d)?.plans.length ?? 0} roofs: none is chosen. Looking them over, repair, and covering the seams between them have no rate on record`);
    put('plan.gutter', gutterFt);
    if (system === 'over-roof') no('Frame of the separate roof', 'posts, purlins and their connections come from the engineer; no rate is on record');
  }
  if (boxes) {
    const cs = es.filter((e): e is ContainerEntity => e.kind === 'container');
    // work that no source on record prices; the quantity is said where the drawing has one
    const seams = cs.flatMap((a, i) => cs.slice(i + 1).flatMap((b) => (a.levelId === b.levelId ? [sharedFace(containerRect(a), containerRect(b))] : []))).filter((f) => f !== null);
    const removed = [...gone.values()].reduce((n, x) => n + x.length, 0);
    const supply = d.containerSupply;
    const offer = supply?.chosen && supply.offers[supply.chosen];
    if (supply?.chosen && offer) {
      const kind = SUPPLY_KINDS[supply.chosen].toLowerCase();
      const source = offer.from ? `your own figure: ${offer.from}` : 'your own figure';
      const fixed = (key: string, label: string, each: number) => {
        const cents = boxes * each;
        return { key, group: PLAN_GROUPS[PLAN_AVERAGES['plan.delivery'].group], label, quantity: boxes, unit: 'ea', rateCents: each, cents, lowCents: cents, highCents: cents, own: true, source };
      };
      for (const size of new Set(cs.map((c) => c.spec))) {
        const each = offer.buy?.[size];
        if (each === undefined) continue;
        const key = `container.${size}`;
        const n = cs.filter((c) => c.spec === size).length;
        const row = { ...fixed(key, `${supplySizeLabel(size)}, ${kind}`, each), group: GROUPS.containers!, quantity: n, cents: n * each, lowCents: n * each, highCents: n * each };
        // containers of your own sizes have a row for each size there; the price entered is for all of them
        const mine = (r: { key: string }) => r.key === key || r.key.startsWith(`${key}.`);
        const at = raw.findIndex(mine);
        raw.splice(0, raw.length, ...raw.filter((r) => !mine(r)));
        raw.splice(Math.max(0, at), 0, row);
      }
      if (offer.transportCents !== undefined) {
        const at = raw.findIndex((r) => r.key === 'plan.delivery');
        const row = fixed('plan.delivery', 'Transport of the containers', offer.transportCents);
        if (at >= 0) raw[at] = { ...row, group: raw[at]!.group };
        else if (offer.transportCents) raw.push(row);
      }
      for (const k of PREP_ITEM_IDS) if (offer.prep?.[k]) raw.push({ ...fixed(`prep.${k}`, PREP_ITEMS[k], offer.prep[k]), group: GROUPS.containers! });
      const open = supplyTotals(supply, cs.map((c) => c.spec)).find((t) => t.kind === supply.chosen)!.unknown;
      const prices = open.filter((x) => x.startsWith('price of '));
      if (prices.length) no('Price of the kind of container chosen', `${kind}: the ${prices.join(', ')} is not entered. The estimate counts with the average of a one-trip container instead`);
      const work = open.filter((x) => !x.startsWith('price of ') && x !== 'transport');
      if (work.length) no('Making the containers ready', `not entered for ${kind}: ${work.join(', ')}`);
    } else no('Checking, cleaning and rust repair of the containers', `${count(boxes, 'container')}, with their factory floors: treat or replace them. It depends on the containers bought; no rate is on record`);
    if (removed && !raw.some((r) => r.key === 'steel.support')) no('Holding the steel up while it is cut', `${count(removed, 'removed wall')}: the engineer says what stands there meanwhile. The sources of the cutting prices do not name it`);
    if (seams.length && !raw.some((r) => r.key === 'steel.join')) no('Joining and sealing the containers to each other', `${count(seams.length, 'joint')}, about ${Math.round(sum(seams.map((f) => f.to - f.from)) / 304.8)} ft along the floor and the same along the roof: connections, sealant and flashing; no rate is on record`);
no('Site inspections', 'the building department says which there are and what they cost');
    no('Waste disposal', `a waste container of 20 yards is about ${about(PLAN_AVERAGES['plan.dumpster'].mid * 100)} each time; how many are needed is not known`);
    const yard = designSnapshot(d).total.courtyardMm2;
    if (yard > 1e6) {
      const waters = d.weatherproofing?.drainage?.courtyards ? courtyardWater(d) : [];
      const open = new Set<string>();
      const area = new Map<string, number>();
      for (const w of waters) {
        for (const x of w.surfaces) area.set(x.surface, (area.get(x.surface) ?? 0) + x.sf);
        if (!w.surfaces.length) open.add('surface');
        if (!w.plan.drains) open.add('drains');
        if (!w.plan.runMm) open.add('pipe to the outlet');
        if (w.plan.pump) open.add('pump');
        if (w.plan.overflow !== 'opening') open.add('overflow');
      }
      put('plan.yardConcrete', area.get('concrete') ?? 0);
      put('plan.yardPavers', area.get('pavers') ?? 0);
      put('plan.yardGravel', area.get('gravel') ?? 0);
      for (const k of ['planting', 'deck', 'pool'] as const) if (area.get(k)) open.add(k);
      put('plan.yardDrain', sum(waters.map((w) => w.plan.drains ?? 0)));
      put('plan.yardPipe', sum(waters.map((w) => (w.plan.runMm ?? 0) / 304.8)));
      const size = `about ${Math.round(yard / 92903.04)} sq ft with walls round it`;
      if (!waters.length) no('Drainage and surface of the courtyard', `${size}: rain has no way out until a drain is designed. Enter its surface and drains under Weatherproofing to price them`);
      else if (open.size) no('Drainage and surface of the courtyard', `${size}; not priced or not entered: ${[...open].join(', ')}`);
    }
  }
  if (boxes) {
    no('Power and water while it is built', `temporary power is about ${about(PLAN_AVERAGES['plan.tempPower'].mid * 100)}; water depends on the lot`);
    no('Toilet while it is built', `about ${about(PLAN_AVERAGES['plan.toiletRent'].mid * 100)} a month; how long the work takes is not known`);
    no('Fence while it is built', 'it depends on the lot and how long the work takes');
    no('Insurance during the work', 'the insurer says; it grows with the time the work takes');
    no('The cost of a loan', 'the lender says; it grows with the time the work takes');
  }
  no('Land', 'its price is not part of a building estimate');
  for (const k of boxes ? OWN_SUM_KEYS : []) {
    const { group, label, what } = OWN_SUMS[k];
    const own = d.allowances[k];
    const cents = Math.round(own?.rateCents ?? 0);
    if (!own && k === 'plan.sumOutside' && raw.some((r) => shell(r.key))) {
      // the walls are counted by themselves; a roof that nobody has chosen is still open
      if (!roofed) no('Roof covering and gutters', d.weatherproofing ? 'no covering is chosen, and seals at seams and openings have no rate on record: the original steel roofs can stay' : 'no covering is chosen: the original steel roofs can stay');
      continue;
    }
    if (!own) no(label, what);
    else if (!cents) no(label, 'entered by you as nothing to pay; nobody has confirmed that');
    else raw.push({ key: k, group: PLAN_GROUPS[group], label, quantity: 1, unit: 'sum', rateCents: cents, cents, lowCents: cents, highCents: cents, own: true, provisional: 'your own allowance', source: 'your own sum' });
  }
  // the same work in two prices: said, and settled by the owner
  const percents = Object.values(d.rates ?? {}).filter((r) => r.include && r.unit === 'percent' && r.percentBp !== undefined && (r.category === 'overhead' || r.category === 'markup' || r.category === 'sales-tax'));
  const samePercents = percents.filter((r) => percents.some((q) => q !== r && q.category === r.category && (q.percentOf ?? 'costs') === (r.percentOf ?? 'costs'))).map((r) => `${r.label ?? RATE_CATEGORIES[r.category].label}, ${r.percentBp! / 100}%`);
  const ground = (t: string) => es.filter((e) => e.kind === 'outdoor' && e.type === t).map((e) => ({ at: e.levelId, r: entityRect(d, e)! }));
  const patios = ground('patio');
  const shared = sum(ground('deck').flatMap((x) => patios.filter((p) => p.at === x.at).map((p) => Math.max(0, Math.min(x.r.maxX, p.r.maxX) - Math.max(x.r.minX, p.r.minX)) * Math.max(0, Math.min(x.r.maxY, p.r.maxY) - Math.max(x.r.minY, p.r.minY)))));
  const patioMm2 = sum(patios.map(({ r }) => (r.maxX - r.minX) * (r.maxY - r.minY)));
  const overlaps = overlapsOf(d, raw, { partitionFinishCents: partitionFinishCents, deckOverPatioShare: patioMm2 ? shared / patioMm2 : 0, samePercents });
  for (const o of overlaps) {
    const option = o.options.find((x) => x.id === o.chosen);
    for (const key of option?.drops ?? []) {
      const gone = raw.filter((r) => r.key === key);
      if (!gone.length) continue;
      raw.splice(0, raw.length, ...raw.filter((r) => r.key !== key));
      no(`${gone[0]!.label}: left out on your word`, `${about(sum(gone.map((r) => r.cents)))}. ${option!.label}`);
    }
  }
  if (Object.values(d.insulation?.raceways ?? {}).some((x) => x.length)) no('Raceways on the walls', 'no product or route is entered');
  // the finish rates are for board on ordinary framing: what keeps it off the steel is in none of them
  const undecided = (shellSurvey(d)?.attachments ?? []).filter((x) => x.state === 'unverified' && x.missing.length > 0).map((x) => x.layer.toLowerCase());
  if (undecided.length) no('What holds the layers without the container steel', `not designed, so it has no quantity and no price: ${[...new Set(undecided)].join(', ')}`);
  // prices the owner collected, in the place of published ones; an amount typed in for a line goes before them
  const home = typeof d.conditions?.location?.value === 'string' ? d.conditions.location.value : undefined;
  for (const [i, x] of raw.entries()) {
    if (x.own || !costing?.prices?.length) continue;
    const alone = !!x.self || BOUGHT.test(x.key);
    const n = pickPrice(costing.prices, { key: x.key, unit: x.unit, quantity: x.quantity, includes: x.self ? ['material'] : alone ? ['material', 'installed'] : ['installed'] }, home);
    if (!n) continue;
    const cents = priceAmount(n, x.quantity);
    const { upgradeCents: _up, weak: _weak, provisional, ...rest } = x;
    void _up; void _weak;
    raw[i] = { ...rest, rateCents: n.cents, cents, lowCents: cents, highCents: cents, own: true, ...(n.quote ? { quoted: true } : provisional ? { provisional } : {}), ...(x.self ? {} : { method: 'quote' as const }),
      source: `${n.quote ? 'quote' : 'price'} of ${n.supplier}, ${n.date}, ${PRICE_REACH[reachOf(n.place, home)]}${n.product ? `: ${n.product}` : ''}${n.taxBp === undefined ? '; tax not stated' : n.taxBp ? `; with ${n.taxBp / 100}% tax` : '; no tax'}${n.deliveryCents ? `; with ${about(n.deliveryCents)} delivery` : ''}` };
  }
  const scopes = withBids(costing);
  applyScopes(scopes, raw, excluded, (x): RawRow => ({
    key: x.key, group: x.group, label: x.label, quantity: 1, unit: 'sum', rateCents: x.cents, cents: x.cents, lowCents: x.cents, highCents: x.cents, own: true,
    source: x.note ? `${x.quote ? 'quote' : 'your own allowance'}: ${x.note}` : x.quote ? 'a quote you have' : 'your own allowance', ...(x.quote ? { quoted: true } : { provisional: 'your own allowance' }),
  }));
  // what building costs where this home stands, against the country: on published averages only, never on the owner's own figures
  const region = regionOf(d);
  const material = typeof d.conditions?.materialPct?.value === 'number' ? d.conditions.materialPct.value : null;
  const local = (r: (typeof raw)[number]) => {
    const pct = (material !== null && (r.self || BOUGHT.test(r.key)) ? material : region?.pct) ?? 100;
    if (pct === 100 || r.own) return r;
    const at = (n: number) => Math.round((n * pct) / 100);
    return { ...r, rateCents: at(r.rateCents), cents: at(r.cents), lowCents: at(r.lowCents), highCents: at(r.highCents), ...(r.upgradeCents ? { upgradeCents: at(r.upgradeCents) } : {}), ...(r.hiredCents ? { hiredCents: Math.round((r.hiredCents * (region?.pct ?? 100)) / 100) } : {}) };
  };
  const rows = raw.map((r): CostRow => ({ ...local(r), basis: basisOf(d, r), method: r.method ?? (r.own ? 'quote' : r.provisional ? 'allowance' : r.key === 'finish.interior' ? 'floor' : BOUGHT.test(r.key) ? 'bought' : 'installed') }));
  const totalCents = sum(rows.map((r) => r.cents));
  // the owner's own percentages (Rates); those on materials alone cannot be applied, for these rates do not part materials from work
  const mine = Object.values(d.rates ?? {}).filter((r) => r.include && r.unit === 'percent' && r.percentBp !== undefined);
  const added = (['overhead', 'markup', 'contingency'] as const).flatMap((c) => mine.filter((r) => r.category === c && (r.percentOf ?? 'costs') === 'costs').map((r) => ({ label: r.label ?? RATE_CATEGORIES[c].label, percent: r.percentBp! / 100, cents: Math.round((totalCents * r.percentBp!) / 10000), category: c })));
  if (!added.some((x) => x.category !== 'contingency')) no('Contractor’s overhead and profit', 'not added to any figure here; enter a percentage under Quantities → Rates');
  if (!added.some((x) => x.category === 'contingency')) no('A reserve for surprises', 'decide it with your contractor or lender, and enter it under Quantities → Rates');

  const groups = [...new Set(rows.map((r) => r.group))].map((label) => {
    const mine = rows.filter((r) => r.group === label);
    return { label, cents: sum(mine.map((r) => r.cents)), lowCents: sum(mine.map((r) => r.lowCents)), highCents: sum(mine.map((r) => r.highCents)) };
  });
  const { total, rooms } = designSnapshot(d);
  const provisionalCents = sum(rows.filter((r) => r.provisional).map((r) => r.cents));
  return { region, interior, steel: byWork ? 'work' : 'opening', overlaps, rows, groups, countedCents: totalCents - provisionalCents, provisionalCents, added, scopes, way: costing?.way ?? 'contracted', bedrooms: rooms.filter((r) => r.use === 'bedroom').length, containers: boxes, areaSf, grossSf: total.grossMm2 / 92903.04, finishedSf: total.finishedMm2 / 92903.04, thermalSf: total.thermalMm2 / 92903.04, servedSf: servedFloor(d).total.direct / 92903.04, habitableSf: total.habitableMm2 / 92903.04, totalCents, lowCents: sum(rows.map((r) => r.lowCents)), highCents: sum(rows.map((r) => r.highCents)), excluded };
}

/** Every kind of work of a build, in its usual order: the rows that are only that, or the sum it is part of. */
const WORK: readonly { label: string; rows?: RegExp; partOf?: readonly [row: RegExp, sum: string]; own?: string; without?: string; once?: true }[] = [
  { label: 'Containers', rows: /^container\./ },
  { label: 'Making the containers ready', rows: /^prep\./, once: true },
  { label: 'Delivery', rows: /^plan\.delivery$/ },
  { label: 'Crane and placement', rows: /^plan\.crane$/ },
  { label: 'Site preparation', rows: /^plan\.sumSite$/, own: 'Soil test and site work' },
  { label: 'Foundation', rows: /^plan\.(pier|slab|groundCover)$/, without: 'no rate for the system chosen, or no container' },
  { label: 'Cutting the steel, with frames around openings', rows: /^(plan\.(cut\w+|wallRemoved)|steel\.(?!join|coat|inspect)\w+)$/ },
  { label: 'Extra steel and reinforcement', rows: /^plan\.sumSteel$/, own: 'Extra steel from the engineer' },
  { label: 'Joining the containers', rows: /^steel\.join$/, once: true },
  { label: 'Inspection of the welds', rows: /^steel\.inspect$/, once: true },
  { label: 'Welding', partOf: [/^plan\.(cut\w+|wallRemoved)$/, 'cutting the steel, which its sources call “cut and framed”'], without: 'welds between containers and to the foundation, for which no rate is on record' },
  { label: 'Corrosion protection', rows: /^steel\.coat$/, without: 'paint on cut edges, welds and the underside has no rate on record' },
  { label: 'Roof covering and gutters', rows: /^plan\.(roof\w+|gutter)$/, without: 'no covering is chosen, it is in your own sum for the outside, or it is a roof drawn on the plan, listed with the decks' },
  { label: 'Outside walls: paint, barrier, siding', rows: /^plan\.(sumOutside|out\w+)$/, own: 'Outside paint or cladding, roof covering and gutters' },
  { label: 'Rain drainage', rows: /^plan\.sumDrainage$/, own: 'Rain drainage around the home' },
  { label: 'Insulation', rows: /^plan\.fin(BoardFoam|BoardMore|Batt\w+|Foam)$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Interior walls, with their framing', rows: /^(wall\.|plan\.finPartition)/ },
  { label: 'Lining of the outside walls and ceilings', rows: /^plan\.fin(Lining\w*|CeilingFrame)$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Drywall and ceilings', rows: /^plan\.finBoard(Wall|Ceiling)$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Flooring', rows: /^plan\.finFloor\w+$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Painting inside', rows: /^plan\.finPaint\w+$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Tile', rows: /^plan\.fin(Shower\w+|Backsplash)$/ },
  { label: 'Base and casing', rows: /^plan\.fin(Base|Casing\w+)$/, partOf: [/^finish\.interior$/, 'the interior finish'] },
  { label: 'Interior finish, as one sum', rows: /^finish\.interior$/, once: true },
  { label: 'Doors', rows: /^(opening\.(?!.*[wW]in).+|plan\.door\w+)$/ },
  { label: 'Windows', rows: /^opening\..*[wW]in/ },
  { label: 'Electrical', rows: /^plan\.(wiring|panel|ceilingFan|recessed|alarm)$/ },
  { label: 'Plumbing pipes and hot water', rows: /^plan\.(rough\w+|heater\w+)$/ },
  { label: 'Bathroom fixtures', rows: /^plan\.(toilet|vanity|vanityWall|shower|bathtub|tubShower|laundrySink)$/ },
  { label: 'Heating and cooling', rows: /^plan\.zone\w+$/ },
  { label: 'Ventilation', rows: /^plan\.(hood|bathFan|freshAir)$/ },
  { label: 'Appliances', rows: /^plan\.(fridge|range|dishwasher|washer|dryer)$/ },
  { label: 'Cabinets', rows: /^plan\.cabinets$/ },
  { label: 'Countertops and kitchen sink', rows: /^plan\.(countertop|kitchenSink)$/ },
  { label: 'Decks, stairs and roofs over them', rows: /^outdoor\./ },
  { label: 'Utility connections, well and septic system', rows: /^plan\.(\w+Service|well|septic)$/ },
  { label: 'Survey and soil report', rows: /^plan\.(survey|soilReport)$/ },
  { label: 'Engineering', rows: /^plan\.engineer$/ },
  { label: 'Permits', rows: /^plan\.permits$/ },
  { label: 'Impact fees and long utility runs', rows: /^plan\.sumFees$/, own: 'Impact fees and long utility runs' },
  { label: 'Taxes', rows: /^plan\.sumTax$/, own: 'Sales tax' },
];
export interface WorkCost {
  label: string;
  /** null: no sum of its own */
  cents: number | null;
  where: string;
}
/** Where each kind of work is in the estimate; the sums come to the total, and what is missing is said. */
export function costByWork(c: PlanCost): WorkCost[] {
  const taken = new Set<CostRow>();
  // made ready: only listed once the owner has entered something for it
  const list = WORK.filter((w) => !w.once || c.rows.some((r) => w.rows!.test(r.key))).map((w): WorkCost => {
    const rows = w.rows ? c.rows.filter((r) => w.rows!.test(r.key)) : [];
    for (const r of rows) taken.add(r);
    if (rows.length) return { label: w.label, cents: sum(rows.map((r) => r.cents)), where: rows.every((r) => r.own) ? 'your own figure' : rows.every((r) => r.provisional) ? `provisional: ${rows[0]!.provisional}` : rows.some((r) => r.provisional) ? `counted from the drawing, but ${about(sum(rows.filter((r) => r.provisional).map((r) => r.cents)))} is provisional: ${rows.find((r) => r.provisional)!.provisional}` : 'counted from the drawing, at published averages' };
    if (w.partOf && c.rows.some((r) => w.partOf![0].test(r.key))) return { label: w.label, cents: null, where: `part of ${w.partOf[1]}: the published price does not part it${w.without ? `. Not in the total: ${w.without}` : ''}` };
    if (w.own) return { label: w.label, cents: null, where: `not in the total: enter your own sum under “${w.own}”` };
    return { label: w.label, cents: null, where: w.without ? `not in the total: ${w.without}` : 'nothing of it is drawn, or no rate is on record' };
  });
  for (const r of c.rows.filter((x) => x.key.startsWith('scope.'))) { taken.add(r); list.push({ label: r.label, cents: r.cents, where: r.source }); }
  const rest = c.rows.filter((r) => !taken.has(r));
  if (rest.length) list.push({ label: 'Other', cents: sum(rest.map((r) => r.cents)), where: rest.map((r) => r.label).join(', ') });
  list.push({ label: 'Labor and equipment', cents: null, where: 'part of every installed price above: the published prices do not part them from materials' });
  for (const [label, re] of [['Contractor’s overhead and profit', /overhead|markup|profit/i], ['Contingency', /contingency|reserve/i]] as const) {
    const mine = c.added.filter((a) => re.test(a.label));
    list.push({ label, cents: null, where: mine.length ? mine.map((a) => `${a.label}, ${a.percent}%: ${about(a.cents)} on top of the total`).join('; ') : 'not in the total: enter a percentage under Quantities → Rates' });
  }
  return list;
}

/** What the money is for. The published prices of work have materials and labor in one figure, so these two are not parted. */
const SORTS: readonly { label: string; rows: RegExp; what: string }[] = [
  { label: 'Things bought, without fitting them', rows: /^(container\.|plan\.(fridge|range|dishwasher|washer|dryer)$)/, what: 'materials only' },
  { label: 'Delivery and crane', rows: /^(plan|scope)\.(delivery|crane)$/, what: 'transport and equipment' },
  { label: 'Foundation and site work', rows: /^plan\.(pier|slab|groundCover|well|septic|sumSite|sumDrainage|yard\w+)$|^scope\.(clearing|demolition|grading|access|foundation|well|septic|drainage|driveway|landscaping|courtyard)$/, what: 'materials and labor in one price' },
  { label: 'Utility connections', rows: /^(plan\.\w+Service|scope\.utilities)$/, what: 'charges and work in one price' },
  { label: 'Survey, soil report, engineer, permits and impact fees', rows: /^plan\.(survey|soilReport|engineer|permits|sumFees)$|^scope\.(survey|soil|environment|architect|engineering|energyCalc|permits|impact|insurance|inspections)$/, what: 'fees' },
  { label: 'Sales tax', rows: /^(plan\.sumTax|scope\.tax)$/, what: 'your own sum' },
];
export interface CostSort {
  label: string;
  what: string;
  /** null: not known, never nothing */
  lowCents: number | null;
  cents: number | null;
  highCents: number | null;
}
/** The total by what the money is for; the known sums come to the total, and what is not known has no figure. */
export function costBySort(c: PlanCost): CostSort[] {
  const of = (rows: readonly CostRow[]) => ({ lowCents: sum(rows.map((r) => r.lowCents)), cents: sum(rows.map((r) => r.cents)), highCents: sum(rows.map((r) => r.highCents)) });
  const none = { lowCents: null, cents: null, highCents: null };
  const work = c.rows.filter((r) => !SORTS.some((s) => s.rows.test(r.key)));
  return [
    ...(work.length ? [{ label: 'Building work', what: 'materials and labor in one price: the published prices do not part them', ...of(work) }] : []),
    ...SORTS.map((s): CostSort => {
      const rows = c.rows.filter((r) => s.rows.test(r.key));
      return rows.length ? { label: s.label, what: s.what, ...of(rows) } : { label: s.label, what: 'not known: not in the total', ...none };
    }),
    ...(unpricedWork(c).length ? [{ label: 'Work and costs without a price', what: `${count(unpricedWork(c).length, 'kind')}, listed below: not in the total`, ...none }] : []),
  ];
}

/** what is not in the total and belongs to the building: land and furniture do not */
export const unpricedWork = (c: PlanCost) => c.excluded.filter((x) => !['Land', 'Furniture', 'The cost of a loan'].includes(x.label) && !NO_GAP.test(x.label));

/** “$123,190”: an estimate is not shown to the cent */
export const about = (cents: number) => `$${(Math.round(cents / 1000) * 10).toLocaleString('en-US')}`;
const col = (key: string, label: string, width: number, kind: Column['kind'] = 'text', empty?: string): Column => ({ key, label, kind, width, ...(empty ? { empty } : {}) });

/** How far the total can be relied on, in shares that can be checked; no grade is given. */
export function costConfidence(c: PlanCost): string {
  const share = (n: number) => `${Math.round((n / Math.max(1, c.totalCents)) * 100)}%`;
  const own = sum(c.rows.filter((r) => r.own).map((r) => r.cents));
  const weak = sum(c.rows.filter((r) => r.weak).map((r) => r.cents));
  return `How sure it is: ${share(c.countedCents)} of the total is counted from the drawing, and ${share(c.provisionalCents)} is provisional until the site, the engineer or an authority decides it. ${own ? `${share(own)} is at rates entered in this project. ` : 'None of it is at a price quoted for this home. '}${weak ? `${share(weak)} rests on sources that are few or disagree widely. ` : ''}The range runs from ${Math.round((c.lowCents / Math.max(1, c.totalCents)) * 100)}% to ${Math.round((c.highCents / Math.max(1, c.totalCents)) * 100)}% of the estimate.`;
}

/** the items whose published prices lie farthest apart, in money; what the owner entered has no range */
export const mostOpen = (c: PlanCost, most = 10): CostRow[] => c.rows.filter((r) => r.highCents > r.lowCents).sort((a, b) => b.highCents - b.lowCents - (a.highCents - a.lowCents) || a.label.localeCompare(b.label)).slice(0, most);

export function costSections(c: PlanCost, e: ProjectEstimate | null, heading: string, labor: Labor | null = null, more: { rooms?: RoomCosts; job?: JobMoney } = {}): Section[] {
  const out: Section[] = [];
  const entered = e && e.totals.totalCents !== 0 ? e : null;
  const edited = c.rows.some((r) => r.own);
  out.push({
    heading,
    pageBreak: true,
    paragraphs: c.rows.length
      ? [
          `Total estimated cost: ${about(c.totalCents)}. Range if every item were at its typical low or high: ${about(c.lowCents)} to ${about(c.highCents)}. That all are low or high at once is not likely: it shows how far the prices lie apart, not where the cost will end.${c.finishedSf > 0 ? ` That is about ${about(c.totalCents / c.grossSf)} per square foot of gross floor area (${Math.round(c.grossSf).toLocaleString('en-US')} sq ft), or ${about(c.totalCents / c.finishedSf)} per square foot of finished floor (${Math.round(c.finishedSf).toLocaleString('en-US')} sq ft).${([[c.thermalSf, 'floor inside the insulated shell'], [c.servedSf, 'floor with heating and cooling in the room'], [c.habitableSf, 'floor in rooms to live in']] as const).filter(([sf]) => sf > 0).map(([sf, of]) => ` Per square foot of ${of} (${Math.round(sf).toLocaleString('en-US')} sq ft) it is ${about(c.totalCents / sf)}.`).join('')}` : ''}`,
          ...(unpricedWork(c).length ? [`This total is incomplete. ${count(unpricedWork(c).length, 'kind')} of work or cost that this home has or may need ${unpricedWork(c).length === 1 ? 'is' : 'are'} not in it, because nothing on record prices ${unpricedWork(c).length === 1 ? 'it' : 'them'}. The finished home will cost more.`] : []),
          costConfidence(c),
          `${c.interior.method === 'detailed' ? 'The interior and the insulation are counted part by part from the material list.' : 'Insulation is part of the interior finish.'} Waste is only in it where a source’s installed price has it: nothing is added for it.`,
          'It does not cover everything: what is not in it is listed below. The foundation, crane visit and utility connections are assumptions until the site and the engineer decide them.',
          `${edited ? 'Some rates were entered in this project. The others are published averages. ' : ''}These are NOT quotes or supplier prices. Averages are for ${MARKET_REGION}, from cost guides and dealer price lists: the middle of what they call typical. ${c.region ? `They are taken at ${c.region.pct}% here, the local cost index entered for this project (${c.region.from}); one figure for all kinds of work. ` : ''}Local prices differ, and small jobs often cost more per square foot. Get quotes before relying on a total.`,
        ]
      : ['Nothing in this design has a rate yet, so there is no total.'],
    ...(c.rows.length
      ? {
          table: {
            columns: [col('g', 'Part', 34), col('l', 'Typical low', 14, 'money'), col('t', 'Estimate', 14, 'money'), col('h', 'Typical high', 14, 'money'), col('p', 'Share', 8)],
            rows: c.groups.map((g): Cell[] => [g.label, g.lowCents, g.cents, g.highCents, !c.totalCents ? '—' : g.cents > 0 && g.cents / c.totalCents < 0.005 ? 'under 1%' : `${Math.round((g.cents / c.totalCents) * 100)}%`]),
            total: ['Total estimated cost', c.lowCents, c.totalCents, c.highCents, ''],
          },
        }
      : {}),
  });
  if (c.rows.length)
    out.push({
      heading: 'What the money is for',
      level: 2,
      paragraphs: [`The same total by the kind of cost, with a low, an expected and a high figure. A dash is a cost that is not known, not one of nothing.${c.added.length ? '' : ' The contractor’s overhead and profit and a reserve are not in any of these.'} What the finished home will cost is not known until the ones with a dash are.`],
      table: {
        columns: [col('k', 'Kind of cost', 34), col('w', 'What the figure has in it', 52), col('l', 'Low', 14, 'money', '—'), col('t', 'Expected', 14, 'money', '—'), col('h', 'High', 14, 'money', '—')],
        rows: costBySort(c).map((x): Cell[] => [x.label, x.what, x.lowCents, x.cents, x.highCents]),
        total: [unpricedWork(c).length ? 'Total of what has a price' : 'Total estimated cost', '', c.lowCents, c.totalCents, c.highCents],
      },
    });
  if (c.rows.length)
    out.push({
      heading: 'Counted, provisional and added',
      level: 2,
      paragraphs: ['Provisional sums stand for work that is not designed or decided yet. Percentages are those entered under Quantities → Rates; the totals elsewhere are without them.'],
      table: {
        columns: [col('k', 'Kind', 34), col('w', 'What it covers', 70), col('a', 'Amount', 16, 'money')],
        rows: [
          ['Counted from the drawing', [...new Set(c.rows.filter((r) => !r.provisional).map((r) => r.group))].join(', '), c.countedCents],
          ...c.rows.filter((r) => r.provisional).map((r): Cell[] => ['Provisional', `${r.label}: ${r.provisional}`, r.cents]),
          ...c.added.map((x): Cell[] => ['Added', `${x.label}, ${x.percent}% as entered`, x.cents]),
        ],
        total: [c.added.length ? 'Total with what was added' : 'Total estimated cost', '', c.totalCents + sum(c.added.map((x) => x.cents))],
      },
    });
  if (c.rows.length)
    out.push({
      heading: 'Each kind of work',
      level: 2,
      paragraphs: ['The same total by kind of work: what has a sum of its own, what is inside another sum, and what is missing.'],
      table: {
        columns: [col('k', 'Work', 34), col('a', 'Amount', 14, 'money', '—'), col('w', 'Where it is', 70)],
        rows: costByWork(c).map((w): Cell[] => [w.label, w.cents, w.where]),
        total: ['Total estimated cost', c.totalCents, ''],
      },
    });
  if (c.interior.cents > 0)
    out.push({
      heading: 'How the interior is counted',
      level: 2,
      paragraphs: [
        `${INTERIOR_METHODS[c.interior.method]}, at the level “${FINISH_LEVELS[c.interior.level].label}” of the published prices: ${about(c.interior.cents)}${c.areaSf ? `, or $${(c.interior.cents / 100 / c.areaSf).toFixed(2)} for each square foot of container floor` : ''}.${c.interior.otherCents === null ? '' : ` Counted the other way it would be ${about(c.interior.otherCents)}. That is for comparison only and not in the total.`}`,
        ...(c.rows.some((r) => r.self) ? [`Done by the owner, with only the material paid: ${c.rows.filter((r) => r.self).map((r) => r.label.replace(/, material only$/, '')).join(', ')}. With contractors these would cost ${about(sum(c.rows.filter((r) => r.self).map((r) => r.hiredCents! - r.cents)))} more. The owner’s hours are not in any sum.`] : []),
        ...(BUILD_WAYS[c.way].note ? [BUILD_WAYS[c.way].note] : []),
      ],
    });
  if (c.overlaps.length)
    out.push({
      heading: 'The same work in two prices',
      level: 2,
      paragraphs: ['Some published prices do not say exactly what is in them. Where two may have the same work, both are in the total until the owner settles it. Ask for it when you get quotes.'],
      table: {
        columns: [col('w', 'Work', 26), col('y', 'Why', 62), col('a', 'At most twice', 14, 'money', 'not known'), col('s', 'Settled', 34)],
        rows: c.overlaps.map((o): Cell[] => [o.title, o.why, o.cents, o.options.find((x) => x.id === o.chosen)?.label ?? 'not yet']),
      },
    });
  if (c.rows.length) {
    const t = costTotals(c);
    const lines = scopeLines(c);
    const money: [string, string, number | null][] = [
      ['Quotes you have', 'entered as quotes for this home', t.quotesCents], ['At your own rates', 'entered in this project, without a quote', t.ownCents], ['Counted from the drawing', 'at published prices', t.countedCents],
      ['Provisional', 'until the site, the engineer, an authority or an offer decides it', t.provisionalCents], ['Material for work you do yourself', 'without your hours', t.ownerSuppliedCents], ['Above the typical price', `by the level of finish: ${FINISH_LEVELS[c.interior.level].label}`, t.upgradesCents],
      ['Contractor’s overhead', '', t.overheadCents], ['Contractor’s profit', '', t.profitCents], ['Sales tax', '', t.taxCents], ['Reserve for surprises', '', t.reserveCents],
    ];
    out.push({
      heading: 'Projected totals',
      level: 2,
      paragraphs: [
        t.complete ? 'Every part of the building has a price.' : `Incomplete: ${count(t.open, 'part')} of the project ${t.open === 1 ? 'has' : 'have'} no price, or none for all of it. The list of parts below says which.`,
        ...(t.landCents === null || t.financingCents === null ? [`${[t.landCents === null ? 'Land' : '', t.financingCents === null ? 'financing' : ''].filter(Boolean).join(' and ')} ${t.landCents === null && t.financingCents === null ? 'are' : 'is'} not in the last sum: no figure is entered.`.replace(/^f/, 'F')] : []),
      ],
      table: {
        columns: [col('k', 'Part of the total', 34), col('w', 'What it is', 60), col('a', 'Amount', 16, 'money', 'not known')],
        rows: [...money.filter(([, , n]) => n !== 0).map((x): Cell[] => x), ['Projected construction total', t.complete ? '' : 'of what has a price', t.constructionCents], ['Land', '', t.landCents], ['Financing', '', t.financingCents]],
        total: ['Projected all-in cost', t.complete && t.landCents !== null && t.financingCents !== null ? '' : 'of what has a price', t.allInCents],
      },
    });
    out.push({ heading: 'What it comes to', level: 2, paragraphs: ['The total estimated cost divided by each of these. Another source may divide by another floor area: compare only the same.'], table: { columns: [col('k', 'For each', 60), col('n', 'Divided by', 20), col('a', 'Amount', 16, 'money')], rows: costPer(c).map((x): Cell[] => [x.unit ? `square foot of ${x.label}` : x.label, `${Math.round(x.of).toLocaleString('en-US')}${x.unit ? ` ${x.unit}` : ''}`, x.cents]) } });
    const s = costStages(c);
    out.push({
      heading: 'Cost to reach each stage',
      level: 2,
      paragraphs: [`In the usual order. An amount here is only what has a price. Paid over the whole job and in no stage: ${s.whole.cents ? about(s.whole.cents) : 'nothing with a price'}${s.whole.open.length ? `; without a price: ${s.whole.open.map(inText).join(', ')}` : ''}. Wiring and pipes are counted whole at their stage, though part of them comes at the end.`],
      table: { columns: [col('k', 'Stage', 34), col('a', 'For this stage', 16, 'money'), col('u', 'Up to here', 16, 'money'), col('o', 'Still without a price', 62)], rows: s.stages.map((x): Cell[] => [x.label, x.cents, x.upToCents, x.open.map(inText).join(', ') || 'nothing']) },
    });
    const trust = new Map(scopeTrust(c).map((x) => [x.id, x]));
    const WORD = { quoted: 'quoted', firm: 'firm', fair: 'fair', weak: 'weak' } as const;
    out.push({
      heading: 'Every part of the project',
      level: 2,
      paragraphs: [`${count(openScopes(lines).length, 'part')} of ${lines.length} ${openScopes(lines).length === 1 ? 'is' : 'are'} open. How sure an amount is: “weak” when half or more of it is provisional or on few or differing sources, or the published prices lie further apart than the amount; “firm” when all of it is counted, less than a tenth is either, and the prices lie close; “fair” between them.`],
      table: {
        columns: [col('k', 'Part', 32), col('s', 'State', 22), col('a', 'Amount', 14, 'money', '—'), col('t', 'How sure', 10), col('w', 'Why, and what is missing', 66)],
        rows: lines.filter((x) => x.id !== 'other' || x.state !== 'none').map((x): Cell[] => [x.label, SCOPE_STATES[x.state], x.cents, trust.has(x.id) ? WORD[trust.get(x.id)!.word] : '—', `${x.why}${x.cents !== null && x.gaps.length ? `. Without a price: ${x.gaps.map(inText).join(', ')}` : ''}`]),
      },
    });
  }
  if (more.rooms?.rooms.length)
    out.push({
      heading: 'Cost by room',
      level: 2,
      paragraphs: ['What stands in a room or opens from it, and its share of the finishes, inside walls and wiring by its floor. A smaller room saves only a part of its figure. Shell, steel, foundation, machines, connections and papers belong to the whole home.'],
      table: {
        columns: [col('r', 'Room', 34), col('o', 'In the room', 16, 'money'), col('s', 'Finishes and wiring, by floor', 20, 'money'), col('t', 'Together', 16, 'money')],
        rows: [...more.rooms.rooms.map((x): Cell[] => [x.name, x.ownCents, x.sharedCents, x.cents]), ['The whole home, in no room', null, null, more.rooms.restCents]],
        total: ['All with a price', null, null, more.rooms.totalCents],
      },
    });
  if (more.job && (more.job.originalCents !== null || more.job.committedCents || more.job.paidCents)) {
    const j = more.job;
    out.push({
      heading: 'Ordered and paid',
      level: 2,
      paragraphs: [`Entered by the owner. ${j.originalCents === null ? '' : `First estimate kept: ${formatMoney(j.originalCents)}. `}Estimate of today: ${formatMoney(j.nowCents)}. Ordered or billed: ${formatMoney(j.committedCents)}. Paid: ${formatMoney(j.paidCents)}. Will have cost, of what has a figure: ${formatMoney(j.forecastCents)}.${j.open.length ? ` ${count(j.open.length, 'part')} without a full price ${j.open.length === 1 ? 'comes' : 'come'} on top.` : ''}`],
      table: {
        columns: [col('p', 'Part', 32), col('f', 'First estimate', 15, 'money', '—'), col('n', 'Today', 15, 'money', '—'), col('o', 'Ordered or billed', 15, 'money'), col('b', 'Paid', 15, 'money'), col('e', 'Will have cost', 15, 'money', 'not known')],
        rows: j.lines.filter((x) => x.committedCents || x.paidCents || x.done).map((x): Cell[] => [`${x.label}${x.done ? ', finished' : ''}`, x.originalCents, x.nowCents, x.committedCents, x.paidCents, x.forecastCents ?? (x.within ? 'in another sum' : null)]),
      },
    });
  }
  if (labor && labor.hours > 0)
    out.push({
      heading: 'Hours of work',
      level: 2,
      paragraphs: [
        `About ${hours(labor.hours)}, between ${hours(labor.lowHours)} and ${hours(labor.highHours)} by the sources, for the work that has published or entered hours. Its cost is what the workers cost their employer, for comparison only: it is part of the installed prices above and is not added. Overhead, profit, tools and travel are not in it. Most hours are from a handbook of 1996: a trade that does nothing else is faster.`,
        ...(labor.ownHours ? [`Of these the owner does about ${hours(labor.ownHours)}${labor.ownValueCents === null ? '' : `, worth ${about(labor.ownValueCents)} at the value entered: with them the home costs ${about(c.totalCents + labor.ownValueCents)}, of which ${about(c.totalCents)} is paid`}.${labor.ownUnknown.length ? ` No hours are known for: ${labor.ownUnknown.join(', ')}.` : ''}`] : []),
        `No hours are on record for: ${labor.unknown.join(', ')}.`,
      ],
      table: {
        columns: [col('t', 'Trade', 34), col('h', 'Hours', 12, 'number'), col('w', 'Wage an hour', 16, 'money'), col('f', 'With burden', 16, 'money'), col('c', 'Cost of the hours', 18, 'money'), col('s', 'From', 40)],
        rows: labor.trades.map((x): Cell[] => [x.label, Math.round(x.hours), x.wageCents, x.hourCents, x.cents, x.own ? 'entered in this project' : 'US median wage, May 2025, and 44.2% on top']),
      },
    });
  const open = mostOpen(c);
  if (open.length)
    out.push({
      heading: 'What can move the total most',
      level: 2,
      paragraphs: [
        'The ten items with the widest range between the typical low and high price: what the total would be with only that one at its low or high price. Get quotes for these first. Work without a price is not among them.',
        'Prices often rise together, for example those of steel or of labor in one place. So several of these can go the same way at once; how likely that is, is not known.',
      ],
      table: {
        columns: [col('i', 'Item', 44), col('n', 'Estimate', 14, 'money'), col('l', 'Total with its low price', 18, 'money'), col('h', 'Total with its high price', 18, 'money'), col('w', 'Range', 14, 'money')],
        rows: open.map((r): Cell[] => [r.label, r.cents, c.totalCents - r.cents + r.lowCents, c.totalCents - r.cents + r.highCents, r.highCents - r.lowCents]),
      },
    });
  out.push({ heading: 'Not in the total', level: 2, paragraphs: [`Get quotes for these${c.excluded.length > unpricedWork(c).length ? `. ${c.excluded.filter((x) => !unpricedWork(c).includes(x)).map((x) => x.label).join(' and ')} ${c.excluded.length - unpricedWork(c).length === 1 ? 'is' : 'are'} listed too, but left out on purpose: the other ${unpricedWork(c).length} are the work and costs without a price counted elsewhere in this set` : ''}.`], table: { columns: [col('i', 'Cost', 34), col('w', 'In this design', 70)], rows: c.excluded.map((x) => [x.label, x.what]) } });
  if (c.rows.length) {
    out.push({
      heading: 'Cost by item',
      level: 2,
      table: {
        columns: [col('g', 'Part', 22), col('i', 'Item', 30), col('q', 'Quantity', 10, 'quantity'), col('u', 'Unit', 6), col('r', 'Rate', 12, 'money'), col('a', 'Amount', 13, 'money'), col('b', 'Quantity is', 16), col('s', 'Rate from', 24)],
        rows: c.rows.map((r): Cell[] => [r.group, r.label, Math.round(r.quantity * 10) / 10, r.unit, r.rateCents, r.cents, QUANTITY_BASES[r.basis], r.source]),
        total: ['Total', '', null, '', null, c.totalCents, '', ''],
      },
    });
    const known = c.rows.filter((r) => !r.own);
    if (known.length)
      out.push({
        heading: 'What each rate includes, and its sources',
        level: 2,
        table: { columns: [col('i', 'Item', 22), col('w', 'Includes', 44), col('s', 'Sources', 44)], rows: known.filter((r, i) => known.findIndex((q) => q.key === r.key) === i).map((r): Cell[] => [known.some((q) => q !== r && q.key === r.key) ? PLAN_AVERAGES[r.key as PlanRateKey].label : r.label, `${rateOf(r.key)!.includes}${rateOf(r.key)!.weak ? ` ${rateOf(r.key)!.weak}` : ''}`, rateOf(r.key)!.sources.map((s) => `${s.title.replace(/:.*/, '')} (${s.date})`).join('; ')]) },
      });
  }
  if (entered) {
    const amount = (v: number): Cell => (v === 0 ? null : v);
    out.push({
      heading: 'From the prices entered in this project',
      level: 2,
      paragraphs: [
        `Approved products, labor and equipment rates, and contractors’ prices: ${about(entered.totals.totalCents)}${entered.complete ? '' : `, with ${entered.unpriced.length} of ${entered.toPrice} items still without a price and not in it`}.`,
        'This is a second way of counting the same home. Do not add it to the estimate above.',
      ],
      table: {
        columns: [col('c', 'Category', 30), col('m', 'Materials', 12, 'money', '—'), col('l', 'Labor', 12, 'money', '—'), col('k', 'Contractors', 12, 'money', '—'), col('o', 'Equipment and other', 12, 'money', '—'), col('t', 'Total', 13, 'money', 'No price'), col('u', 'Without a price', 8, 'number')],
        rows: entered.categories.filter((x) => x.totalCents !== 0 || x.unpriced > 0).map((x): Cell[] => [COST_CATEGORIES[x.id], amount(x.materialCents), amount(x.labourCents), amount(x.contractCents), amount(x.equipmentCents + x.otherCents), x.totalCents === 0 && x.unpriced ? null : x.totalCents, x.unpriced]),
        total: ['Total', amount(entered.totals.materialCents), amount(entered.totals.labourCents), amount(entered.totals.contractCents), amount(entered.totals.equipmentCents + entered.totals.otherCents), entered.totals.totalCents, entered.unpriced.length],
      },
    });
  }
  return out;
}
