/**
 * Labour and equipment rate library (construction estimating directive §12, milestone 4).
 *
 * The project's own rates: labour, equipment, deliveries, fees, owner work and percentages
 * (sales tax, overhead, markup, contingency). A rate prices takeoff items (their quantities after
 * waste) or a quantity entered by hand. Nothing is filled in: a rate without an amount is
 * "not priced" and makes the total incomplete, never $0, and hour lines without a rate are listed
 * as unpriced hours.
 *
 * Hours: a takeoff hour item is crew-hours (`crew.*`), labour-hours (`labor.*`) or equipment
 * hours (`equipment.*`). A labour rate says which it is per: a rate per crew-hour never prices
 * labour-hours (that would charge each person a crew rate), and the reverse.
 *
 * Double charging: a rate covered by an included contractor line is not counted; a labour or
 * equipment rate on items of a trade an included contractor covers is flagged (never removed
 * automatically); a line that replaces another (an allowance replaced by a quote) means the
 * replaced one is not counted.
 */
import * as z from 'zod/mini';
import { CONTRACTOR_TRADES, type ContractorPrice } from './contractors.js';

export const RATE_UNITS = ['sf', 'lf', 'bf', 'lb', 'ea', 'opening', 'joint', 'hr', 'day', 'assembly', 'lump', 'percent'] as const;
export type RateUnit = (typeof RATE_UNITS)[number];
export const RATE_UNIT_LABELS: Readonly<Record<RateUnit, string>> = {
  sf: 'per square foot',
  lf: 'per linear foot',
  bf: 'per board foot',
  lb: 'per pound',
  ea: 'per item',
  opening: 'per opening',
  joint: 'per weld joint',
  hr: 'per hour',
  day: 'per day',
  assembly: 'per complete assembly',
  lump: 'fixed price (lump sum)',
  percent: 'percentage',
};
/** the takeoff unit a rate unit prices; lump and percent take no takeoff items */
export const RATE_TAKEOFF_UNIT: Readonly<Record<RateUnit, string | null>> = {
  sf: 'sf',
  lf: 'lf',
  bf: 'bf',
  lb: 'lb',
  ea: 'ea',
  opening: 'ea',
  joint: 'ea',
  hr: 'hr',
  day: 'hr',
  assembly: 'ea',
  lump: null,
  percent: null,
};

/** what the cost counts as in the totals */
export type RateGroup = 'materials' | 'labour' | 'equipment' | 'other' | 'owner-materials' | 'adjustment';
export const RATE_GROUP_LABELS: Readonly<Record<RateGroup, string>> = {
  materials: 'Materials at your own unit prices',
  labour: 'Labor',
  equipment: 'Equipment',
  other: 'Deliveries, fees and other costs',
  'owner-materials': 'Owner-supplied materials (deducted)',
  adjustment: 'Tax, overhead, markup and contingency',
};

export const RATE_CATEGORIES = {
  container: { label: 'Container purchase', group: 'materials' },
  material: { label: 'Material (your unit price)', group: 'materials' },
  labour: { label: 'Labor', group: 'labour' },
  'owner-labour': { label: 'Owner labor (DIY)', group: 'labour' },
  equipment: { label: 'Equipment hire', group: 'equipment' },
  'welding-equipment': { label: 'Welding equipment', group: 'equipment' },
  lift: { label: 'Lifts', group: 'equipment' },
  crane: { label: 'Crane rental', group: 'equipment' },
  'site-preparation': { label: 'Site preparation', group: 'other' },
  hvac: { label: 'HVAC and humidity control', group: 'other' },
  mobilization: { label: 'Mobilization', group: 'other' },
  'equipment-delivery': { label: 'Equipment delivery', group: 'other' },
  'material-delivery': { label: 'Material delivery', group: 'other' },
  'contractor-minimum': { label: 'Contractor minimum charge', group: 'other' },
  subcontract: { label: 'Contractor fixed-price quote', group: 'other' },
  engineering: { label: 'Engineering fees', group: 'other' },
  inspection: { label: 'Inspections', group: 'other' },
  permit: { label: 'Permit allowance', group: 'other' },
  disposal: { label: 'Waste disposal', group: 'other' },
  'scrap-credit': { label: 'Scrap credit (subtracted)', group: 'other' },
  other: { label: 'Other cost', group: 'other' },
  'owner-materials': { label: 'Owner-supplied materials', group: 'owner-materials' },
  'sales-tax': { label: 'Sales tax', group: 'adjustment' },
  overhead: { label: 'Contractor overhead', group: 'adjustment' },
  markup: { label: 'Contractor markup', group: 'adjustment' },
  contingency: { label: 'Contingency', group: 'adjustment' },
} as const satisfies Record<string, { label: string; group: RateGroup }>;
export type RateCategory = keyof typeof RATE_CATEGORIES;
export const RATE_CATEGORY_IDS = Object.keys(RATE_CATEGORIES) as RateCategory[];

/** directive §13 price classes; "missing price" is a line without an amount */
export const PRICE_CLASSES = ['verified', 'quote', 'catalog', 'estimate', 'allowance', 'historical'] as const;
export type PriceClass = (typeof PRICE_CLASSES)[number];
export const PRICE_CLASS_LABELS: Readonly<Record<PriceClass, string>> = {
  verified: 'Verified supplier price',
  quote: 'Current written quote',
  catalog: 'Catalog observation',
  estimate: 'Your estimate',
  allowance: 'Preliminary allowance',
  historical: 'Historical price',
};

export const PERCENT_BASES = ['materials', 'labour', 'equipment', 'costs'] as const;
export type PercentBase = (typeof PERCENT_BASES)[number];
export const PERCENT_BASE_LABELS: Readonly<Record<PercentBase, string>> = {
  materials: 'materials',
  labour: 'labour',
  equipment: 'equipment',
  costs: 'all costs before percentages',
};

export type HourBasis = 'crew-hour' | 'labour-hour';
/** the kind of a takeoff hour item, from its key */
export type HourKind = 'crew' | 'labour' | 'equipment' | 'other';
export function hourKind(itemKey: string): HourKind {
  if (itemKey.startsWith('crew.')) return 'crew';
  if (itemKey.startsWith('labor.')) return 'labour';
  if (itemKey.startsWith('equipment.')) return 'equipment';
  return 'other';
}

export interface RateLine {
  id: string;
  category: RateCategory;
  label?: string;
  unit: RateUnit;
  /** cents per unit (or the lump sum); absent = not priced (never zero) */
  rateCents?: number;
  /** for unit 'percent': hundredths of a percent (825 = 8.25 %) */
  percentBp?: number;
  percentOf?: PercentBase;
  /** for an hourly labour rate: per crew-hour or per labour-hour */
  hourBasis?: HourBasis;
  /** takeoff item keys whose quantities (after waste) this rate prices */
  items?: string[];
  /** a quantity entered by hand (used when no items are chosen; a lump sum is 1) */
  quantity?: number;
  /** for a day rate over hour items: working hours in a hire day (entered, no default) */
  hoursPerDay?: number;
  /** the least this line costs (a contractor's or hire company's minimum charge) */
  minimumCents?: number;
  priceClass: PriceClass;
  source?: string;
  /** date of the price, YYYY-MM-DD */
  date?: string;
  location?: string;
  /** the owner does this work: hours kept, no cash cost (a rate, if entered, values it) */
  diy: boolean;
  include: boolean;
  /** an included contractor line whose price already includes this cost */
  coveredBy?: string;
  /** the rate line this one replaces (e.g. a quote replacing an allowance) */
  replaces?: string;
  notes?: string;
}

export const RATE_LIMITS = { maxLines: 500, maxCents: 100_000_000_00, maxItems: 200, maxQuantity: 1e9, maxBp: 100_000 } as const;

const ymd = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/));
const text = (max: number) => z.string().check(z.maxLength(max));
const id = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,40}$/));
const cents = z.int().check(z.minimum(0), z.maximum(RATE_LIMITS.maxCents));
export const rateLineSchema = z.object({
  id,
  category: z.enum(RATE_CATEGORY_IDS as [RateCategory, ...RateCategory[]]),
  label: z.optional(text(200)),
  unit: z.enum(RATE_UNITS),
  rateCents: z.optional(cents),
  percentBp: z.optional(z.int().check(z.minimum(0), z.maximum(RATE_LIMITS.maxBp))),
  percentOf: z.optional(z.enum(PERCENT_BASES)),
  hourBasis: z.optional(z.enum(['crew-hour', 'labour-hour'])),
  items: z.optional(z.array(z.string().check(z.minLength(1), z.maxLength(120))).check(z.maxLength(RATE_LIMITS.maxItems))),
  quantity: z.optional(z.number().check(z.minimum(0), z.maximum(RATE_LIMITS.maxQuantity))),
  hoursPerDay: z.optional(z.number().check(z.gt(0), z.maximum(24))),
  minimumCents: z.optional(cents),
  priceClass: z.enum(PRICE_CLASSES),
  source: z.optional(text(300)),
  date: z.optional(ymd),
  location: z.optional(text(120)),
  diy: z.boolean(),
  include: z.boolean(),
  coveredBy: z.optional(id),
  replaces: z.optional(id),
  notes: z.optional(text(1000)),
});

/** Why a line is or is not counted. */
export type RateStatus =
  | 'priced'
  | 'diy'
  | 'not-priced'
  | 'no-quantity'
  | 'unit-mismatch'
  | 'hour-basis'
  | 'needs-hours-per-day'
  | 'base-incomplete'
  | 'covered'
  | 'replaced'
  | 'product-priced'
  | 'excluded';
export const RATE_STATUS_LABELS: Readonly<Record<RateStatus, string>> = {
  priced: 'counted',
  diy: 'your own work: no cash cost',
  'not-priced': 'not priced: enter the rate',
  'no-quantity': 'no quantity: choose takeoff items or enter a quantity',
  'unit-mismatch': 'unit does not match the chosen items',
  'hour-basis': 'per crew-hour or per labor-hour does not match the chosen hours',
  'needs-hours-per-day': 'enter the working hours in a hire day',
  'base-incomplete': 'what the percentage is of is not fully priced',
  covered: 'already in a contractor’s price: not counted',
  replaced: 'replaced by another line: not counted',
  'product-priced': 'an approved product or another line already prices these items: not counted',
  excluded: 'left out of the total',
};

/** A takeoff item as the rate summary needs it (from TakeoffV2.items). */
export interface RateItemInput {
  itemKey: string;
  label: string;
  unit: string;
  withWaste: number;
  trade: string;
  /** the item's lines include gaps (its quantity is then incomplete) */
  gaps: number;
}

export interface RateLineResult {
  id: string;
  label: string;
  category: RateCategory;
  group: RateGroup;
  unit: RateUnit;
  status: RateStatus;
  /** quantity priced (days after hours ÷ hours per day, rounded up), null when unknown */
  quantity: number | null;
  /** cash cost in cents (negative for a scrap credit or owner-supplied deduction); null when not counted or unknown */
  costCents: number | null;
  /** a DIY line's value at its rate (not cash) */
  ownerValueCents: number | null;
  minimumApplied: boolean;
  /** how the cost was worked out, in words */
  formula: string;
  /** items priced and their quantities */
  from: { itemKey: string; label: string; quantity: number }[];
  /** an item of this line has gaps in its quantity */
  quantityIncomplete: boolean;
  /** the cost shared among its items by quantity (sums to costCents; empty without items) */
  shares: { itemKey: string; cents: number }[];
  /** included contractors whose trade covers these items (labour/equipment possibly charged twice) */
  possibleDoubleCharge: string[];
  priceClass: PriceClass;
}

export interface InstalledTotal {
  key: string;
  label: string;
  materialCents: number | null;
  labourCents: number;
  equipmentCents: number;
  otherCents: number;
  installedCents: number | null;
}

export interface RateSummary {
  lines: RateLineResult[];
  labourCents: number;
  equipmentCents: number;
  otherCents: number;
  ownerSuppliedCents: number;
  adjustmentCents: number;
  /** included contractor lines (from contractorSummary's rule: priced and included) */
  contractorCents: number;
  /** materials priced by the project's own unit prices (part of materialsCents) */
  materialRateCents: number;
  /** approved products and own unit prices, less owner-supplied ones; null when neither exists */
  materialsCents: number | null;
  /** everything counted; incomplete when `complete` is false */
  totalCents: number | null;
  complete: boolean;
  /** included lines not counted for a reason the owner must fix */
  unpriced: number;
  /** hour items no included rate prices */
  unpricedHours: { itemKey: string; label: string; hours: number; kind: HourKind }[];
  hours: { crew: number; labour: number; equipment: number; owner: number };
  ownerValueCents: number;
  doubleCharge: number;
  /** cost by price class, for "estimated versus verified" */
  byClass: Partial<Record<PriceClass, number>>;
  /** installed totals: materials + labour + equipment + other, per takeoff item and per trade */
  byItem: InstalledTotal[];
  byTrade: InstalledTotal[];
}

const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n: number) => String(Math.round(n * 1000) / 1000);
export function rateLabel(r: RateLine): string {
  return r.label?.trim() || RATE_CATEGORIES[r.category].label;
}

/**
 * Price the rate lines. `approved` are the approved products' priced totals per takeoff item
 * (from the last products check, null when there is none); `contractors` the design's contractor
 * lines. Pure: the same inputs always give the same totals.
 */
export function rateSummary(
  rates: Readonly<Record<string, RateLine>> | undefined,
  items: readonly RateItemInput[],
  opts: {
    approved?: readonly { itemKey: string; extendedCents: number | null }[] | null;
    contractors?: Readonly<Record<string, ContractorPrice>>;
  } = {},
): RateSummary {
  const list = Object.values(rates ?? {}).sort(
    (a, b) => RATE_CATEGORY_IDS.indexOf(a.category) - RATE_CATEGORY_IDS.indexOf(b.category) || a.id.localeCompare(b.id),
  );
  const byKey = new Map(items.map((i) => [i.itemKey, i]));
  const contractors = Object.values(opts.contractors ?? {});
  const includedContractors = contractors.filter((c) => c.include);
  const contractorCents = includedContractors.reduce((s, c) => s + (c.amountCents ?? 0), 0);
  const contractorsComplete = includedContractors.every((c) => typeof c.amountCents === 'number');
  const approved = opts.approved ?? null;
  const approvedOf = new Map((approved ?? []).map((a) => [a.itemKey, a.extendedCents]));
  const replaced = new Set(list.filter((r) => r.include && r.replaces).map((r) => r.replaces!));

  const out: RateSummary = {
    lines: [],
    labourCents: 0,
    equipmentCents: 0,
    otherCents: 0,
    ownerSuppliedCents: 0,
    adjustmentCents: 0,
    contractorCents,
    materialRateCents: 0,
    materialsCents: null,
    totalCents: null,
    complete: false,
    unpriced: 0,
    unpricedHours: [],
    hours: { crew: 0, labour: 0, equipment: 0, owner: 0 },
    ownerValueCents: 0,
    doubleCharge: 0,
    byClass: {},
    byItem: [],
    byTrade: [],
  };
  // per-item rate costs, for installed totals
  const perItem = new Map<string, { material: number; labour: number; equipment: number; other: number }>();
  const itemMaterial = new Map<string, number>();
  const pricedHours = new Set<string>();
  const ownerSupplied = new Set<string>();
  let incomplete = false;

  const percentLines: RateLine[] = [];
  for (const r of list) {
    const cat = RATE_CATEGORIES[r.category];
    const base: RateLineResult = {
      id: r.id,
      label: rateLabel(r),
      category: r.category,
      group: cat.group,
      unit: r.unit,
      status: 'priced',
      quantity: null,
      costCents: null,
      ownerValueCents: null,
      minimumApplied: false,
      formula: '',
      from: [],
      quantityIncomplete: false,
      shares: [],
      possibleDoubleCharge: [],
      priceClass: r.priceClass,
    };
    if (r.unit === 'percent') {
      percentLines.push(r);
      continue;
    }
    let from = (r.items ?? []).flatMap((k) => {
      const it = byKey.get(k);
      return it ? [{ itemKey: k, label: it.label, quantity: it.withWaste, unit: it.unit, trade: it.trade, gaps: it.gaps }] : [];
    });
    base.from = from.map(({ itemKey, label, quantity }) => ({ itemKey, label, quantity }));
    base.quantityIncomplete = from.some((f) => f.gaps > 0);
    const finish = (status: RateStatus) => {
      base.status = status;
      out.lines.push(base);
    };
    if (!r.include) {
      finish('excluded');
      continue;
    }
    if (replaced.has(r.id)) {
      finish('replaced');
      continue;
    }
    if (r.coveredBy && includedContractors.some((c) => c.id === r.coveredBy)) {
      finish('covered');
      continue;
    }
    if (cat.group === 'owner-materials' && from.length) {
      // owner-supplied items: their approved product prices come off the materials
      // an item named by two owner-supplied lines comes off once
      const priceOf = (k: string) => approvedOf.get(k) ?? itemMaterial.get(k);
      const known = from.filter((f) => typeof priceOf(f.itemKey) === 'number' && !ownerSupplied.has(f.itemKey));
      const cost = known.reduce((s, f) => s + (priceOf(f.itemKey) as number), 0);
      base.quantity = from.length;
      base.costCents = -cost;
      base.formula = `${known.length} of ${from.length} item${from.length === 1 ? '' : 's'} with a material price: ${usd(cost)} taken off the materials`;
      out.ownerSuppliedCents += cost;
      for (const f of known) ownerSupplied.add(f.itemKey);
      out.byClass[r.priceClass] = (out.byClass[r.priceClass] ?? 0) - cost;
      finish('priced');
      continue;
    }
    if (cat.group === 'materials' && from.length) {
      // an item is priced once: by its approved product, else by the first unit price that names it
      const open = from.filter((f) => typeof approvedOf.get(f.itemKey) !== 'number' && !itemMaterial.has(f.itemKey));
      if (!open.length) {
        finish('product-priced');
        continue;
      }
      from = open;
      base.from = open.map(({ itemKey, label, quantity }) => ({ itemKey, label, quantity }));
      base.quantityIncomplete = open.some((f) => f.gaps > 0);
    }
    const tUnit = RATE_TAKEOFF_UNIT[r.unit];
    // quantity
    let qty: number;
    let qtyWords: string;
    if (from.length) {
      if (tUnit === null || from.some((f) => f.unit !== tUnit)) {
        out.unpriced++;
        finish('unit-mismatch');
        continue;
      }
      if (r.unit === 'hr' || r.unit === 'day') {
        const kinds = new Set(from.map((f) => hourKind(f.itemKey)));
        const isLabour = cat.group === 'labour';
        const ok = isLabour
          ? r.hourBasis !== undefined && [...kinds].every((k) => k === (r.hourBasis === 'crew-hour' ? 'crew' : 'labour'))
          : [...kinds].every((k) => k === 'equipment' || k === 'crew');
        if (!ok) {
          out.unpriced++;
          finish('hour-basis');
          continue;
        }
      }
      const sum = from.reduce((s, f) => s + f.quantity, 0);
      if (r.unit === 'day') {
        if (!r.hoursPerDay) {
          out.unpriced++;
          finish('needs-hours-per-day');
          continue;
        }
        qty = Math.ceil(sum / r.hoursPerDay - 1e-9);
        qtyWords = `${num(sum)} hr ÷ ${num(r.hoursPerDay)} hr a day = ${qty} day${qty === 1 ? '' : 's'} (whole days)`;
      } else {
        qty = sum;
        qtyWords = `${num(sum)} ${r.unit === 'hr' ? 'hr' : tUnit}`;
      }
    } else if (r.unit === 'lump') {
      qty = 1;
      qtyWords = 'fixed price';
    } else if (typeof r.quantity === 'number') {
      qty = r.quantity;
      qtyWords = `${num(qty)} ${r.unit} (entered)`;
    } else {
      // no items (or the chosen ones are no longer in the takeoff) and no quantity
      out.unpriced++;
      finish('no-quantity');
      continue;
    }
    base.quantity = qty;
    if (base.quantityIncomplete) incomplete = true;
    // hours
    if (r.unit === 'hr' || r.unit === 'day') for (const f of from) pricedHours.add(f.itemKey);
    if (r.diy) {
      for (const f of from) if (f.unit === 'hr') out.hours.owner += f.quantity;
      // hours typed by hand belong to no item of the takeoff
      if (!from.length && r.unit === 'hr') out.hours.owner += qty;
      if (!from.length && r.unit === 'day' && r.hoursPerDay) out.hours.owner += qty * r.hoursPerDay;
      base.ownerValueCents = typeof r.rateCents === 'number' ? Math.round(qty * r.rateCents) : null;
      if (base.ownerValueCents !== null) out.ownerValueCents += base.ownerValueCents;
      base.costCents = 0;
      base.formula = `${qtyWords}: your own work, no cash cost${base.ownerValueCents !== null ? ` (worth ${usd(base.ownerValueCents)} at ${usd(r.rateCents!)}/${r.unit})` : ''}`;
      finish('diy');
      continue;
    }
    if (typeof r.rateCents !== 'number') {
      out.unpriced++;
      base.formula = `${qtyWords} × rate not entered`;
      finish('not-priced');
      continue;
    }
    let cost = Math.round(qty * r.rateCents);
    base.formula = r.unit === 'lump' ? `fixed price ${usd(r.rateCents)}` : `${qtyWords} × ${usd(r.rateCents)}/${r.unit === 'hr' && r.hourBasis ? r.hourBasis.replace('labour', 'labor') : r.unit} = ${usd(cost)}`;
    if (typeof r.minimumCents === 'number' && cost < r.minimumCents) {
      base.formula += `, raised to the minimum charge ${usd(r.minimumCents)}`;
      cost = r.minimumCents;
      base.minimumApplied = true;
    }
    const sign = r.category === 'scrap-credit' || cat.group === 'owner-materials' ? -1 : 1;
    // a lump-sum owner-supplied value comes off the materials too
    if (sign < 0) base.formula += ' (subtracted)';
    base.costCents = sign * cost;
    // possible double charge: labour or equipment on items a contractor's trade covers
    if (cat.group === 'labour' || cat.group === 'equipment') {
      const trades = new Set(from.map((f) => f.trade));
      base.possibleDoubleCharge = includedContractors
        .filter((c) => (c.id !== r.coveredBy) && (CONTRACTOR_TRADES[c.trade].takeoff as readonly string[]).some((t) => trades.has(t)))
        .map((c) => c.id);
      if (base.possibleDoubleCharge.length) out.doubleCharge++;
    }
    if (cat.group === 'materials') out.materialRateCents += base.costCents;
    else if (cat.group === 'labour') out.labourCents += base.costCents;
    else if (cat.group === 'equipment') out.equipmentCents += base.costCents;
    else if (cat.group === 'owner-materials') out.ownerSuppliedCents += cost;
    else out.otherCents += base.costCents;
    out.byClass[r.priceClass] = (out.byClass[r.priceClass] ?? 0) + base.costCents;
    // share among the items by quantity, for installed totals
    if (cat.group !== 'owner-materials' && from.length) {
      const total = from.reduce((s, f) => s + f.quantity, 0);
      let left = base.costCents;
      from.forEach((f, i) => {
        const part = i === from.length - 1 ? left : total > 0 ? Math.round((base.costCents! * f.quantity) / total) : 0;
        left -= part;
        base.shares.push({ itemKey: f.itemKey, cents: part });
        if (cat.group === 'materials') itemMaterial.set(f.itemKey, part);
        const e = perItem.get(f.itemKey) ?? { material: 0, labour: 0, equipment: 0, other: 0 };
        e[cat.group === 'materials' ? 'material' : cat.group === 'labour' ? 'labour' : cat.group === 'equipment' ? 'equipment' : 'other'] += part;
        perItem.set(f.itemKey, e);
      });
    }
    finish('priced');
  }

  // materials: approved products less owner-supplied ones
  const materialsKnown = approved !== null || out.materialRateCents > 0;
  const approvedTotal = (approved ?? []).reduce((s, a) => s + (a.extendedCents ?? 0), 0);
  out.materialsCents = materialsKnown ? approvedTotal + out.materialRateCents - out.ownerSuppliedCents : null;

  // percentages, each on its base before any percentage (no compounding)
  const costs = (out.materialsCents ?? 0) + out.labourCents + out.equipmentCents + out.otherCents + contractorCents;
  const baseOf: Record<PercentBase, number> = { materials: out.materialsCents ?? 0, labour: out.labourCents, equipment: out.equipmentCents, costs };
  const unpricedBeforePercent = out.unpriced > 0 || !contractorsComplete;
  for (const r of percentLines) {
    const cat = RATE_CATEGORIES[r.category];
    const line: RateLineResult = {
      id: r.id,
      label: rateLabel(r),
      category: r.category,
      group: cat.group,
      unit: 'percent',
      status: 'priced',
      quantity: null,
      costCents: null,
      ownerValueCents: null,
      minimumApplied: false,
      formula: '',
      from: [],
      quantityIncomplete: false,
      shares: [],
      possibleDoubleCharge: [],
      priceClass: r.priceClass,
    };
    const of = r.percentOf ?? 'costs';
    if (!r.include) line.status = 'excluded';
    else if (replaced.has(r.id)) line.status = 'replaced';
    else if (r.coveredBy && includedContractors.some((c) => c.id === r.coveredBy)) line.status = 'covered';
    else if (typeof r.percentBp !== 'number') {
      line.status = 'not-priced';
      line.formula = `percentage of ${PERCENT_BASE_LABELS[of]} not entered`;
      out.unpriced++;
    } else {
      const baseCents = baseOf[of];
      line.quantity = baseCents / 100;
      line.costCents = Math.round((baseCents * r.percentBp) / 10_000);
      line.formula = `${(r.percentBp / 100).toFixed(2)} % of ${PERCENT_BASE_LABELS[of]} ${usd(baseCents)} = ${usd(line.costCents)}`;
      const baseIncomplete = (of === 'materials' || of === 'costs') && !materialsKnown;
      if (baseIncomplete || (of === 'costs' && unpricedBeforePercent)) {
        line.formula += ' (its base is incomplete, so this is too)';
        incomplete = true;
      }
      out.adjustmentCents += line.costCents;
      out.byClass[r.priceClass] = (out.byClass[r.priceClass] ?? 0) + line.costCents;
    }
    out.lines.push(line);
  }

  // hours in the takeoff, and those no rate prices
  for (const it of items) {
    if (it.unit !== 'hr') continue;
    const k = hourKind(it.itemKey);
    if (k === 'crew') out.hours.crew += it.withWaste;
    else if (k === 'labour') out.hours.labour += it.withWaste;
    else if (k === 'equipment') out.hours.equipment += it.withWaste;
    // a labour-hours item is priced by a labour-hour rate OR its crew-hours by a crew-hour rate:
    // only the kind no rate prices is listed, and crew-hours are listed only when their
    // labour-hours are not priced either
    if (pricedHours.has(it.itemKey)) continue;
    const twin = k === 'crew' ? `labor.${it.itemKey.slice(5)}` : k === 'labour' ? `crew.${it.itemKey.slice(6)}` : null;
    if (twin && pricedHours.has(twin)) continue;
    if (twin && k === 'crew' && byKey.has(twin)) continue; // listed once, as its labor-hours
    out.unpricedHours.push({ itemKey: it.itemKey, label: it.label, hours: it.withWaste, kind: k });
  }
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  out.hours = { crew: r3(out.hours.crew), labour: r3(out.hours.labour), equipment: r3(out.hours.equipment), owner: r3(out.hours.owner) };

  // installed totals per item and per trade
  const tradeAcc = new Map<string, InstalledTotal>();
  for (const it of items) {
    const rc = perItem.get(it.itemKey) ?? { material: 0, labour: 0, equipment: 0, other: 0 };
    const m = ownerSupplied.has(it.itemKey) ? 0 : approvedOf.has(it.itemKey) ? (approvedOf.get(it.itemKey) ?? itemMaterial.get(it.itemKey) ?? null) : (itemMaterial.get(it.itemKey) ?? null);
    if (m === null && !perItem.has(it.itemKey)) continue;
    const row: InstalledTotal = {
      key: it.itemKey,
      label: it.label,
      materialCents: m,
      labourCents: rc.labour,
      equipmentCents: rc.equipment,
      otherCents: rc.other,
      installedCents: (m ?? 0) + rc.labour + rc.equipment + rc.other,
    };
    out.byItem.push(row);
    const t = tradeAcc.get(it.trade) ?? { key: it.trade, label: it.trade, materialCents: 0, labourCents: 0, equipmentCents: 0, otherCents: 0, installedCents: 0 };
    t.materialCents = (t.materialCents ?? 0) + (m ?? 0);
    t.labourCents += rc.labour;
    t.equipmentCents += rc.equipment;
    t.otherCents += rc.other;
    t.installedCents = (t.installedCents ?? 0) + row.installedCents!;
    tradeAcc.set(it.trade, t);
  }
  out.byTrade = [...tradeAcc.values()].sort((a, b) => a.key.localeCompare(b.key));

  out.totalCents = (out.materialsCents ?? 0) + out.labourCents + out.equipmentCents + out.otherCents + contractorCents + out.adjustmentCents;
  out.complete = materialsKnown && !incomplete && out.unpriced === 0 && out.unpricedHours.length === 0 && contractorsComplete;
  return out;
}

// ----- rate-entry template (CSV) -----

export const RATE_CSV_COLUMNS = [
  'id',
  'category',
  'label',
  'unit',
  'rate_dollars',
  'percent',
  'percent_of',
  'hour_basis',
  'items',
  'quantity',
  'hours_per_day',
  'minimum_dollars',
  'price_class',
  'source',
  'date',
  'location',
  'diy',
  'include',
  'covered_by',
  'replaces',
  'notes',
] as const;

const csvCell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@\t\r]/.test(v) ? `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"` : v);
const dollars = (c: number | undefined) => (c === undefined ? '' : (c / 100).toFixed(2));

/** The library as CSV (one row per line, items separated by ";"). */
export function ratesToCsv(rates: Readonly<Record<string, RateLine>> | undefined): string {
  const rows = [RATE_CSV_COLUMNS.join(',')];
  for (const r of Object.values(rates ?? {}).sort((a, b) => RATE_CATEGORY_IDS.indexOf(a.category) - RATE_CATEGORY_IDS.indexOf(b.category) || a.id.localeCompare(b.id))) {
    const cells: Record<(typeof RATE_CSV_COLUMNS)[number], string> = {
      id: r.id,
      category: r.category,
      label: r.label ?? '',
      unit: r.unit,
      rate_dollars: dollars(r.rateCents),
      percent: r.percentBp === undefined ? '' : (r.percentBp / 100).toFixed(2),
      percent_of: r.percentOf ?? '',
      hour_basis: r.hourBasis ?? '',
      items: (r.items ?? []).join(';'),
      quantity: r.quantity === undefined ? '' : String(r.quantity),
      hours_per_day: r.hoursPerDay === undefined ? '' : String(r.hoursPerDay),
      minimum_dollars: dollars(r.minimumCents),
      price_class: r.priceClass,
      source: r.source ?? '',
      date: r.date ?? '',
      location: r.location ?? '',
      diy: r.diy ? 'yes' : 'no',
      include: r.include ? 'yes' : 'no',
      covered_by: r.coveredBy ?? '',
      replaces: r.replaces ?? '',
      notes: r.notes ?? '',
    };
    rows.push(RATE_CSV_COLUMNS.map((c) => csvCell(cells[c])).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

/**
 * The downloadable rate-entry template: the columns and one row per hour or quantity item of the
 * current takeoff that a rate could price (and, when `buyable` says so, per material to buy), with
 * the rate left EMPTY (no rate is suggested), plus
 * one empty row per fee and percentage category.
 */
export function rateTemplateCsv(items: readonly Pick<RateItemInput, 'itemKey' | 'label' | 'unit'>[], buyable: (itemKey: string) => boolean = () => false): string {
  const lines: Record<string, RateLine> = {};
  let n = 0;
  const add = (r: Omit<RateLine, 'id' | 'priceClass' | 'diy' | 'include'>) => {
    const id = `t${String(++n).padStart(3, '0')}`;
    lines[id] = { id, priceClass: 'estimate', diy: false, include: true, ...r };
  };
  const unitOf: Partial<Record<string, RateUnit>> = { sf: 'sf', lf: 'lf', bf: 'bf', lb: 'lb', ea: 'ea' };
  for (const it of items) {
    if (it.unit !== 'hr') {
      const unit = unitOf[it.unit];
      if (unit && buyable(it.itemKey) && n < RATE_LIMITS.maxLines - 100) add({ category: it.itemKey.startsWith('container.') ? 'container' : 'material', unit, items: [it.itemKey], label: it.label.slice(0, 200) });
      continue;
    }
    const k = hourKind(it.itemKey);
    if (k === 'labour') add({ category: 'labour', unit: 'hr', hourBasis: 'labour-hour', items: [it.itemKey], label: it.label });
    else if (k === 'equipment') add({ category: 'equipment', unit: 'hr', items: [it.itemKey], label: it.label });
  }
  for (const c of ['site-preparation', 'hvac', 'mobilization', 'equipment-delivery', 'crane', 'material-delivery', 'engineering', 'inspection', 'permit', 'disposal'] as const) add({ category: c, unit: 'lump' });
  for (const c of ['sales-tax', 'overhead', 'markup', 'contingency'] as const) add({ category: c, unit: 'percent', percentOf: c === 'sales-tax' ? 'materials' : 'costs' });
  return ratesToCsv(lines);
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export interface RateCsvResult {
  lines: RateLine[];
  errors: { row: number; message: string }[];
}

/**
 * Read a rate CSV (the template's columns, any order; unknown columns are ignored). Each row is
 * checked like an edit; a bad row is reported and skipped. Rows without an id get one
 * (`csv-<row>`). A cell starting with the ' a spreadsheet guard adds is read without it.
 */
export function ratesFromCsv(text: string): RateCsvResult {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  const out: RateCsvResult = { lines: [], errors: [] };
  if (!rows.length) return { lines: [], errors: [{ row: 1, message: 'the file is empty' }] };
  const head = rows[0]!.map((h) => h.trim().toLowerCase());
  for (const need of ['category', 'unit'] as const) if (!head.includes(need)) out.errors.push({ row: 1, message: `missing column "${need}"` });
  if (out.errors.length) return out;
  const money = (v: string): number | undefined | false => {
    const t = v.replace(/[$,\s]/g, '');
    if (!t) return undefined;
    if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return false;
    return Math.round(Number(t) * 100);
  };
  const numOrUndef = (v: string): number | undefined | false => {
    const t = v.trim();
    if (!t) return undefined;
    const x = Number(t);
    return Number.isFinite(x) ? x : false;
  };
  const yes = (v: string, dflt: boolean) => (v.trim() ? /^(y|yes|true|1)$/i.test(v.trim()) : dflt);
  rows.slice(1, 1 + RATE_LIMITS.maxLines).forEach((cells, i) => {
    const rowNo = i + 2;
    const get = (c: string) => {
      const j = head.indexOf(c);
      const v = j < 0 ? '' : (cells[j] ?? '').trim();
      return v.startsWith("'") && /^'[=+\-@\t]/.test(v) ? v.slice(1) : v;
    };
    const rate = money(get('rate_dollars'));
    const min = money(get('minimum_dollars'));
    const pct = numOrUndef(get('percent'));
    const qty = numOrUndef(get('quantity'));
    const hpd = numOrUndef(get('hours_per_day'));
    if (rate === false || min === false) return out.errors.push({ row: rowNo, message: 'a dollar amount is not a number (for example 85 or 1,250.00)' });
    if (pct === false || qty === false || hpd === false) return out.errors.push({ row: rowNo, message: 'percent, quantity or hours per day is not a number' });
    const line: Record<string, unknown> = {
      id: get('id') || `csv-${rowNo}`,
      category: get('category'),
      unit: get('unit'),
      priceClass: get('price_class') || 'estimate',
      diy: yes(get('diy'), false),
      include: yes(get('include'), true),
    };
    const opt: [string, unknown][] = [
      ['label', get('label') || undefined],
      ['rateCents', rate],
      ['percentBp', pct === undefined ? undefined : Math.round(pct * 100)],
      ['percentOf', get('percent_of') || undefined],
      ['hourBasis', get('hour_basis') || undefined],
      ['items', get('items') ? get('items').split(';').map((s) => s.trim()).filter(Boolean) : undefined],
      ['quantity', qty],
      ['hoursPerDay', hpd],
      ['minimumCents', min],
      ['source', get('source') || undefined],
      ['date', get('date') || undefined],
      ['location', get('location') || undefined],
      ['coveredBy', get('covered_by') || undefined],
      ['replaces', get('replaces') || undefined],
      ['notes', get('notes') || undefined],
    ];
    for (const [k, v] of opt) if (v !== undefined) line[k] = v;
    const p = rateLineSchema.safeParse(line);
    if (!p.success) return out.errors.push({ row: rowNo, message: p.error.issues.map((x) => `${x.path.join('.') || 'row'}: ${x.message}`).join('; ') });
    const problem = rateLineProblem(p.data as RateLine);
    if (problem) return out.errors.push({ row: rowNo, message: problem });
    out.lines.push(p.data as RateLine);
  });
  if (rows.length - 1 > RATE_LIMITS.maxLines) out.errors.push({ row: RATE_LIMITS.maxLines + 2, message: `at most ${RATE_LIMITS.maxLines} rate lines: the rest were not read` });
  return out;
}

/** Consistency checks beyond the schema (shared by the edit command and the CSV import). */
export function rateLineProblem(r: RateLine): string | null {
  if (r.unit === 'percent' && r.rateCents !== undefined) return 'a percentage line takes a percent, not a dollar rate';
  if (r.unit !== 'percent' && r.percentBp !== undefined) return 'only a percentage line takes a percent';
  if (RATE_CATEGORIES[r.category].group === 'adjustment' && r.unit !== 'percent' && r.unit !== 'lump') return 'tax, overhead, markup and contingency are a percentage or a fixed amount';
  if (r.unit === 'lump' && r.items?.length) return 'a fixed price does not take takeoff items';
  if (r.unit === 'percent' && r.items?.length) return 'a percentage does not take takeoff items';
  if (r.replaces && r.replaces === r.id) return 'a line cannot replace itself';
  if (RATE_CATEGORIES[r.category].group === 'materials' && (r.unit === 'percent' || r.unit === 'hr' || r.unit === 'day')) return 'a material price is per quantity or a fixed amount, not per hour or a percentage';
  if (r.diy && RATE_CATEGORIES[r.category].group !== 'labour') return 'only labor can be your own work (DIY)';
  if (r.category === 'owner-labour' && !r.diy) return 'owner labor is your own work (DIY)';
  return null;
}
