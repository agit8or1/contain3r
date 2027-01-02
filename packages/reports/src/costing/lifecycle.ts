/**
 * What the home costs over the years (cost directive, section 53): what is built, what it uses, its upkeep and what wears
 * out. Service lives are those of one published chart, prices those of the estimate; growth of prices and the discount
 * rate are only what the owner enters. What has no figure is named and not counted, so every sum is a least value.
 */
import type { Design, MarketSource } from '@contain3r/model/v4';
import { energyYear } from '@contain3r/engine';
import { planCost, type PlanCost } from '../costs.js';

export const LIFE_SOURCE: MarketSource = { title: 'InterNACHI, life expectancy chart for homes', url: 'https://www.nachi.org/life-expectancy.htm', date: '2025-01-08' };
/** years from the chart, from and to */
export const LIVES: Readonly<Record<string, { low: number; high: number; as: string }>> = {
  'plan.zoneFirst': { low: 10, high: 15, as: 'heat pump' },
  'plan.zoneNext': { low: 10, high: 15, as: 'heat pump' },
  'plan.centralUnit': { low: 10, high: 15, as: 'heat pump' },
  'plan.heaterTank': { low: 6, high: 12, as: 'water heater, conventional' },
  'plan.heaterTankless': { low: 10, high: 10, as: 'water heater, on demand' },
  'plan.fridge': { low: 9, high: 13, as: 'refrigerator' },
  'plan.range': { low: 13, high: 17, as: 'electric or gas range' },
  'plan.dishwasher': { low: 9, high: 9, as: 'dishwasher' },
  'plan.washer': { low: 5, high: 15, as: 'washing machine' },
  'plan.dryer': { low: 13, high: 13, as: 'dryer' },
  'plan.hood': { low: 14, high: 14, as: 'range hood' },
  'plan.alarm': { low: 10, high: 10, as: 'smoke detector, less than 10' },
  'plan.outPaint': { low: 7, high: 10, as: 'paint, exterior' },
  'plan.finPaintWall': { low: 10, high: 15, as: 'paint, interior' },
  'plan.finPaintCeiling': { low: 10, high: 15, as: 'paint, interior' },
  'plan.finFloorCarpet': { low: 8, high: 10, as: 'carpet' },
  'plan.finFloorLaminate': { low: 15, high: 25, as: 'laminate floor' },
  'plan.finFloorVinyl': { low: 25, high: 25, as: 'vinyl floor' },
  'plan.finFloorSheet': { low: 25, high: 25, as: 'vinyl floor' },
  'plan.roofMembrane': { low: 7, high: 25, as: 'TPO and EPDM roof' },
  'plan.roofMetal': { low: 40, high: 80, as: 'metal roof' },
};
/** yearly work with a published price, dollars */
const YEARLY: readonly { id: string; label: string; low: number; mid: number; high: number; source: MarketSource; when: (c: PlanCost) => number }[] = [
  { id: 'hvac', label: 'Service of heating and cooling, each outdoor unit', low: 150, mid: 275, high: 350, source: { title: 'Fixr', url: 'https://www.fixr.com/costs/hvac-maintenance', date: '2026-01-30' }, when: (c) => c.rows.filter((r) => r.key === 'plan.zoneFirst' || r.key === 'plan.centralUnit').reduce((t, r) => t + r.quantity, 0) },
  { id: 'pests', label: 'Pest prevention, a yearly plan', low: 471, mid: 669, high: 867, source: { title: 'Fixr', url: 'https://www.fixr.com/costs/pest-control', date: '2025-01-31' }, when: () => 1 },
];
export const LIFE_HORIZONS = [5, 10, 20, 30] as const;
/** never counted: no figure could be read, or only the owner knows it */
export const LIFE_OPEN = ['sealant at joints and openings', 'rust found at the yearly look at edges, welds and underside', 'cleaning of drains', 'filters', 'water and sewer charges, unless entered', 'insurance and taxes'] as const;

export interface LifeItem { key: string; label: string; years: number; cents: number; as: string; own: boolean; /** how often within the longest horizon */ times: number }
export interface Lifecycle {
  initialCents: number;
  yearly: { id: string; label: string; cents: number; own: boolean; source: MarketSource | null }[];
  energyCents: number | null;
  /** parts of the energy that are open */
  energyOpen: string[];
  items: LifeItem[];
  /** yearly work, and each part's price over its years: what to lay aside */
  reserveCents: number;
  totals: { years: number; cents: number; /** in the value of today at the discount rate; null without one */ presentCents: number | null }[];
  rates: { inflation: number; energy: number; discount: number | null };
  open: string[];
}
export function lifecycle(d: Design, c: PlanCost = planCost(d)): Lifecycle {
  const l = d.costing?.life ?? {};
  const energy = energyYear(d);
  const energyCents = energy.dollars === null ? null : energy.dollars * 100;
  const own = l.yearly ?? {};
  const yearly: Lifecycle['yearly'] = [];
  for (const y of YEARLY) {
    const n = y.when(c);
    if (own[y.id as keyof typeof own] !== undefined) yearly.push({ id: y.id, label: y.label, cents: own[y.id as keyof typeof own]!, own: true, source: null });
    else if (n) yearly.push({ id: y.id, label: y.label, cents: y.mid * n * 100, own: false, source: y.source });
  }
  if (own.water !== undefined) yearly.push({ id: 'water', label: 'Water and sewer', cents: own.water, own: true, source: null });
  if (own.other !== undefined) yearly.push({ id: 'other', label: 'Other upkeep', cents: own.other, own: true, source: null });
  const longest = LIFE_HORIZONS.at(-1)!;
  const by = new Map<string, LifeItem>();
  for (const r of c.rows) {
    const life = LIVES[r.key];
    const years = l.lives?.[r.key] ?? (life ? (life.low + life.high) / 2 : null);
    if (!years || !r.cents) continue;
    const was = by.get(r.key);
    if (was) was.cents += r.cents;
    else by.set(r.key, { key: r.key, label: r.label, years, cents: r.cents, as: life?.as ?? 'as entered', own: l.lives?.[r.key] !== undefined, times: Math.floor(longest / years) });
  }
  const items = [...by.values()].sort((a, b) => b.cents / b.years - a.cents / a.years || (a.key < b.key ? -1 : 1));
  const inflation = (l.inflationPct ?? 0) / 100;
  const power = (l.energyPct ?? l.inflationPct ?? 0) / 100;
  const discount = l.discountPct === undefined ? null : l.discountPct / 100;
  const each = yearly.reduce((t, y) => t + y.cents, 0);
  const totals = LIFE_HORIZONS.map((years) => {
    let cents = c.totalCents;
    let present = c.totalCents;
    const pay = (amount: number, at: number) => { cents += amount; present += amount / (1 + (discount ?? 0)) ** at; };
    for (let t = 1; t <= years; t++) pay(each * (1 + inflation) ** t + (energyCents ?? 0) * (1 + power) ** t, t);
    for (const i of items) for (let t = i.years; t <= years + 1e-9; t += i.years) pay(i.cents * (1 + inflation) ** t, t);
    return { years, cents: Math.round(cents), presentCents: discount === null ? null : Math.round(present) };
  });
  return {
    initialCents: c.totalCents, yearly, energyCents, energyOpen: energy.open, items,
    reserveCents: Math.round(each + items.reduce((t, i) => t + i.cents / i.years, 0)),
    totals, rates: { inflation: inflation * 100, energy: power * 100, discount: discount === null ? null : discount * 100 },
    open: [...LIFE_OPEN.filter((x) => own.water === undefined || !x.startsWith('water')), ...(energyCents === null ? ['electricity: no price or no use is entered'] : energy.open.map((x) => `electricity for ${x.toLowerCase()}`))],
  };
}
