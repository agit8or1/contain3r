/**
 * How the estimate is made, as the owner chose it (cost directive of 2027-01-01): which method counts a part of the
 * work, at which level of finish, who does it, and what was decided about prices that may have the same work in them.
 * Prices are not here: published averages are in the reports package, the owner's own rates in `allowances`.
 */
import * as z from 'zod/mini';
import { UPGRADES, type UpgradeChoice, type UpgradeId } from './upgrades.js';
import { JOB_LIMITS, jobSchemas, type Bid, type KeptEstimate, type MoneyEntry } from './job-money.js';
import { PRICE_KEY, PRICE_NOTE_LIMIT, priceNoteSchema, type PriceNote } from './price-notes.js';

/** one of the two counts the interior; never both */
export const INTERIOR_METHODS = {
  detailed: 'Counted part by part from the material list',
  blanket: 'One price for each square foot of floor',
} as const;
export type InteriorMethod = keyof typeof INTERIOR_METHODS;

/**
 * Where in the published range of each finish price the estimate stands: 0 is its low end, 1 its typical price, 2 its
 * high end. The materials themselves are chosen in the design; these levels say nothing about a product.
 */
export const FINISH_LEVELS = {
  utility: { label: 'Basic', at: 0 },
  economy: { label: 'Economy', at: 0.5 },
  standard: { label: 'Standard', at: 1 },
  'mid-grade': { label: 'Mid-grade', at: 1.35 },
  premium: { label: 'Premium', at: 1.7 },
  luxury: { label: 'High end of the published prices', at: 2 },
} as const;
export type FinishLevel = keyof typeof FINISH_LEVELS;

export const STEEL_METHODS = {
  opening: 'Published prices for each opening and removed wall',
  work: 'Worked out from cuts, hours and steel, at the rates entered here',
} as const;
export type SteelMethod = keyof typeof STEEL_METHODS;

/** what a fabrication shop or the owner enters; every one may be left out, and what is left out is never nothing */
export const SHOP_FIELDS = {
  laborCents: { label: 'Labor, each hour', unit: '$ an hour', money: true },
  minimumCents: { label: 'Least charge for the job', unit: '$', money: true },
  mobilizationCents: { label: 'Coming to the lot with the equipment', unit: '$', money: true },
  cutFeetPerHour: { label: 'Cutting', unit: 'ft an hour' },
  edgeFeetPerHour: { label: 'Grinding and preparing edges', unit: 'ft an hour' },
  panelHours: { label: 'Taking out and moving each panel', unit: 'hours' },
  supportCents: { label: 'Temporary support, each place', unit: '$', money: true },
  consumableCents: { label: 'Gas, discs and wire, each foot of cut', unit: '$ a foot', money: true },
  steelCents: { label: 'Steel, each pound', unit: '$ a pound', money: true },
  framePounds: { label: 'Frame round an opening, as the engineer says', unit: 'pounds a foot' },
  beamPounds: { label: 'Beam over a removed wall, as the engineer says', unit: 'pounds a foot' },
  postPounds: { label: 'Posts of a removed wall, as the engineer says', unit: 'pounds a foot' },
  fitHours: { label: 'Fitting and welding frames, beams and posts', unit: 'hours for 100 pounds' },
  coatCents: { label: 'Primer and paint on cut edges and new steel, each foot', unit: '$ a foot', money: true },
  joinFeetCents: { label: 'Joining containers to each other, each foot of joint', unit: '$ a foot', money: true },
  inspectionCents: { label: 'Inspection of the welds', unit: '$', money: true },
  disposalCents: { label: 'Taking the cut steel away', unit: '$', money: true },
  scrapCents: { label: 'Paid to you for the scrap, each pound', unit: '$ a pound', money: true },
} as const;
export type ShopField = keyof typeof SHOP_FIELDS;
export const SHOP_FIELD_IDS = Object.keys(SHOP_FIELDS) as ShopField[];

export const WORK_TRADES = {
  framing: 'Framing and lining',
  insulation: 'Insulation',
  drywall: 'Drywall',
  painting: 'Painting inside',
  flooring: 'Flooring',
  tile: 'Tile',
  trim: 'Base and casing',
  exterior: 'Outside walls',
} as const;
export type WorkTrade = keyof typeof WORK_TRADES;
export const WORK_TRADE_IDS = Object.keys(WORK_TRADES) as WorkTrade[];

/** ways to have the home built: the trades the owner does, where the program knows what the material alone costs */
export const BUILD_WAYS = {
  contracted: { label: 'Everything by contractors', self: [], note: '' },
  managed: { label: 'A general contractor runs it all', self: [], note: 'The general contractor puts overhead and profit on top of the trades: enter their percentage under Quantities → Rates. Until then it is missing from the total.' },
  'owner-managed': { label: 'You hire and run each trade', self: [], note: 'There is no general contractor to pay, and the work of one is yours: permits, order of the trades, insurance, inspections. Ask whether an owner may do this where you build.' },
  partial: { label: 'Part of it yourself: painting, flooring, base and casing', self: ['painting', 'flooring', 'trim'], note: '' },
  mostly: { label: 'Most of the inside yourself', self: ['framing', 'insulation', 'drywall', 'painting', 'flooring', 'tile', 'trim'], note: '' },
  materials: { label: 'Materials only, for the trades with a price of the material', self: WORK_TRADE_IDS, note: 'For the inside and the outside walls only what the material costs is counted. Steel, electricity, pipes, heating and foundation stay at installed prices: no price of their material alone is on record.' },
  supplier: { label: 'A supplier delivers it finished', self: [], note: 'No published price stands for this. Enter the supplier’s quote under “Every part”, and say there which other parts are in it.' },
  custom: { label: 'Chosen trade by trade', self: [], note: '' },
} as const satisfies Record<string, { label: string; self: readonly WorkTrade[]; note: string }>;
export type BuildWay = keyof typeof BUILD_WAYS;

/** every part of a building project that costs money, in about the order it is paid (section 13) */
export const COST_SCOPES = {
  land: 'Land',
  survey: 'Survey',
  soil: 'Soil report',
  environment: 'Environmental assessment',
  architect: 'Architectural services',
  engineering: 'Engineering',
  energyCalc: 'Energy calculations',
  permits: 'Permit fees',
  impact: 'Impact fees',
  insurance: 'Insurance during the work',
  financing: 'Financing',
  clearing: 'Clearing',
  demolition: 'Demolition',
  grading: 'Grading, excavation and fill',
  access: 'Construction access',
  tempUtilities: 'Temporary power and water',
  toilet: 'Toilet during the work',
  fence: 'Fence during the work',
  foundation: 'Foundation',
  containers: 'Containers',
  readying: 'Making the containers ready',
  delivery: 'Delivery',
  crane: 'Crane',
  fabrication: 'Cutting and framing the steel',
  reinforcement: 'Extra steel from the engineer',
  connections: 'Joining the containers',
  steelTests: 'Inspection of the welds',
  waterproofing: 'Waterproofing of seams and openings',
  corrosion: 'Corrosion protection',
  roofing: 'Roof covering and gutters',
  exterior: 'Outside walls',
  openings: 'Outside doors and windows',
  insulation: 'Insulation',
  framing: 'Framing and lining inside',
  electrical: 'Electrical',
  lights: 'Light fixtures',
  lowVoltage: 'Network and security',
  solar: 'Solar, battery and backup power',
  plumbing: 'Plumbing pipes and hot water',
  gas: 'Gas pipe',
  hvac: 'Heating and cooling',
  ventilation: 'Ventilation',
  drywall: 'Drywall',
  interior: 'Floors, paint, tile, base and casing',
  interiorDoors: 'Interior doors',
  cabinets: 'Cabinets and countertops',
  fixtures: 'Bathroom and kitchen fixtures',
  appliances: 'Appliances',
  furniture: 'Furniture',
  decks: 'Decks, stairs and roofs over them',
  utilities: 'Utility connections',
  well: 'Well',
  septic: 'Septic system',
  drainage: 'Drainage around the home',
  courtyard: 'Courtyard',
  driveway: 'Driveway',
  landscaping: 'Landscaping',
  inspections: 'Site inspections and testing',
  waste: 'Waste disposal',
  commissioning: 'Starting up and adjusting the systems',
  cleanup: 'Final cleanup',
  overhead: 'Contractor’s overhead',
  profit: 'Contractor’s profit',
  tax: 'Sales tax',
  reserve: 'Reserve for surprises',
  other: 'Other work',
} as const;
export type CostScope = keyof typeof COST_SCOPES;
export const COST_SCOPE_IDS = Object.keys(COST_SCOPES) as CostScope[];
/** these are percentages (Quantities → Rates) or a collection of leftovers: nobody decides them one by one */
export const FIXED_SCOPES: ReadonlySet<CostScope> = new Set(['overhead', 'profit', 'reserve', 'other']);

/** what the owner can say about one; `sum` and `quote` take the place of whatever the estimate has for it */
export const SCOPE_SAYS = {
  quote: 'A quote I have',
  sum: 'My own allowance',
  owned: 'I have it already',
  excluded: 'Leave it out of this project',
  none: 'This home does not need it',
} as const;
export type ScopeSay = keyof typeof SCOPE_SAYS;
export const LABOR_TRADES = {
  general: 'General labor', carpenter: 'Carpenter', finish: 'Finish carpenter', welder: 'Welder', fabricator: 'Structural fabricator', electrician: 'Electrician', plumber: 'Plumber', hvac: 'Heating and cooling technician',
  painter: 'Painter', hanger: 'Drywall installer', finisher: 'Drywall finisher', floor: 'Flooring installer', tile: 'Tile setter', roofer: 'Roofer', concrete: 'Concrete crew', insulation: 'Insulation installer', operator: 'Equipment operator', manager: 'Construction manager',
} as const;
export type LaborTrade = keyof typeof LABOR_TRADES;
export interface LaborRate {
  /** for an hour */
  cents: number;
  /** burden, insurance and the contractor's share are in it: nothing is put on top */
  full?: true;
}
export interface ScopeChoice {
  say: ScopeSay;
  /** with `quote` and `sum` */
  cents?: number;
  /** who quoted it and when, or why */
  note?: string;
}

/** what the budget of the project (`budget.totalCents`) is for */
export interface BudgetTerms {
  scope?: 'construction' | 'all-in';
  /** percent of the budget held back for surprises */
  reservePct?: number;
  /** money at hand, cents */
  cashCents?: number;
  /** wished for, YYYY-MM-DD: nothing is worked out from it */
  finishBy?: string;
}

/** how the containers come off the truck and onto the foundation */
export const PLACING_WAYS = { crane: 'Set by a crane', tilt: 'Slid off a tilt-bed truck', side: 'Set down by a side-loader', forklift: 'Carried by a large forklift' } as const;
export type PlacingWay = keyof typeof PLACING_WAYS;
export interface Placing {
  way?: PlacingWay;
  /** visits of the crane, or of the machine in its place */
  visits?: number;
  /** loads the hauler charges for; without it one for every container */
  loads?: number;
}
/** upkeep and wear over the years; nothing here is filled in by the program */
export interface LifeChoices {
  inflationPct?: number;
  energyPct?: number;
  discountPct?: number;
  /** years a line of the estimate lasts, by its key */
  lives?: Record<string, number>;
  /** cents a year */
  yearly?: { hvac?: number; pests?: number; water?: number; other?: number };
}
export interface Costing {
  life?: LifeChoices;
  /** wanted besides what the home needs; priced apart */
  upgrades?: Partial<Record<UpgradeId, UpgradeChoice>>;
  placing?: Placing;
  interior?: InteriorMethod;
  level?: FinishLevel;
  steel?: SteelMethod;
  shop?: Partial<Record<ShopField, number>>;
  /** where the shop's figures are from, and when */
  shopFrom?: string;
  way?: BuildWay;
  /** with `way: custom` */
  self?: WorkTrade[];
  /** value the owner puts on an hour of their own, cents; never part of what has to be paid */
  ownHourCents?: number;
  /** what was decided about prices that may have the same work in them, by the name of the overlap */
  settled?: Record<string, string>;
  scopes?: Partial<Record<CostScope, ScopeChoice>>;
  /** prices collected for the lines of the estimate */
  prices?: PriceNote[];
  /** days after which a price is called old */
  freshDays?: number;
  wages?: Partial<Record<LaborTrade, LaborRate>>;
  /** hours for one unit of a line of the estimate, in the place of the published ones */
  paces?: Record<string, number>;
  budget?: BudgetTerms;
  /** quotes for parts of the project; the chosen ones are in the estimate */
  bids?: Bid[];
  /** orders, invoices and payments */
  ledger?: MoneyEntry[];
  /** estimates kept as they were, the first one the original */
  kept?: KeptEstimate[];
  /** parts that are finished and paid, with the day */
  done?: Partial<Record<CostScope, string>>;
}

const keysOf = <T extends object>(x: T) => z.enum(Object.keys(x) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]]);
const figure = z.number().check(z.minimum(0), z.maximum(100_000_000));
export const SETTLED_KEY = /^[a-z][a-z0-9.-]{1,60}$/;
const scopeSchema = z.object({
  say: keysOf(SCOPE_SAYS),
  cents: z.optional(z.int().check(z.minimum(1), z.maximum(100_000_000_000))),
  note: z.optional(z.string().check(z.minLength(1), z.maxLength(200))),
}).check(z.refine((x) => (x.say === 'quote' || x.say === 'sum') === (x.cents !== undefined)));
const job = jobSchemas(keysOf(COST_SCOPES));
const alone = <T extends { id: string }>(x: readonly T[]) => new Set(x.map((y) => y.id)).size === x.length;
/** two chosen quotes never pay for the same part */
const apart = (x: readonly Bid[]) => { const s = x.filter((b) => b.chosen).flatMap((b) => b.scopes); return new Set(s).size === s.length; };
const percent = z.optional(z.number().check(z.minimum(0), z.maximum(20)));
const amount = z.optional(z.int().check(z.minimum(0), z.maximum(100_000_000)));
export const costingSchema = z.object({
  life: z.optional(z.object({
    inflationPct: percent, energyPct: percent, discountPct: percent,
    lives: z.optional(z.record(z.string().check(z.regex(PRICE_KEY)), z.number().check(z.minimum(1), z.maximum(200)))),
    yearly: z.optional(z.object({ hvac: amount, pests: amount, water: amount, other: amount })),
  })),
  upgrades: z.optional(z.partialRecord(keysOf(UPGRADES), z.object({ count: z.optional(z.number().check(z.minimum(0), z.maximum(1_000_000))), cents: z.optional(z.int().check(z.minimum(0), z.maximum(100_000_000))) }))),
  placing: z.optional(z.object({ way: z.optional(keysOf(PLACING_WAYS)), visits: z.optional(z.int().check(z.minimum(1), z.maximum(100))), loads: z.optional(z.int().check(z.minimum(1), z.maximum(500))) })),
  interior: z.optional(keysOf(INTERIOR_METHODS)),
  level: z.optional(keysOf(FINISH_LEVELS)),
  steel: z.optional(keysOf(STEEL_METHODS)),
  shop: z.optional(z.partialRecord(keysOf(SHOP_FIELDS), figure)),
  shopFrom: z.optional(z.string().check(z.minLength(1), z.maxLength(200))),
  way: z.optional(keysOf(BUILD_WAYS)),
  self: z.optional(z.array(keysOf(WORK_TRADES)).check(z.maxLength(20))),
  ownHourCents: z.optional(z.int().check(z.minimum(0), z.maximum(10_000_000))),
  settled: z.optional(z.record(z.string().check(z.regex(SETTLED_KEY)), z.string().check(z.regex(SETTLED_KEY)))),
  scopes: z.optional(z.partialRecord(keysOf(COST_SCOPES), scopeSchema)),
  prices: z.optional(z.array(priceNoteSchema).check(z.maxLength(PRICE_NOTE_LIMIT))),
  freshDays: z.optional(z.int().check(z.minimum(1), z.maximum(3650))),
  wages: z.optional(z.partialRecord(keysOf(LABOR_TRADES), z.object({ cents: z.int().check(z.minimum(1), z.maximum(1_000_000)), full: z.optional(z.literal(true)) }))),
  budget: z.optional(z.object({
    scope: z.optional(z.enum(['construction', 'all-in'])),
    reservePct: z.optional(z.number().check(z.minimum(0), z.maximum(50))),
    cashCents: z.optional(z.int().check(z.minimum(0), z.maximum(100_000_000_000))),
    finishBy: z.optional(z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/))),
  })),
  bids: z.optional(z.array(job.bid).check(z.maxLength(JOB_LIMITS.bids), z.refine((x) => alone(x) && apart(x as Bid[])))),
  ledger: z.optional(z.array(job.entry).check(z.maxLength(JOB_LIMITS.entries), z.refine(alone))),
  kept: z.optional(z.array(job.kept).check(z.maxLength(JOB_LIMITS.kept), z.refine(alone))),
  done: z.optional(z.partialRecord(keysOf(COST_SCOPES), job.day)),
  paces: z.optional(z.record(z.string().check(z.regex(PRICE_KEY)), z.number().check(z.gt(0), z.lte(10_000)))),
});

/** the trades the owner does, whatever way was chosen */
export const ownTrades = (c: Costing | undefined): ReadonlySet<WorkTrade> => new Set(c?.way === 'custom' ? (c.self ?? []) : BUILD_WAYS[c?.way ?? 'contracted'].self);
/** a price at the chosen level: from its low end to its typical price to its high end */
export function atLevel(m: { low: number; mid: number; high: number }, level: FinishLevel | undefined): number {
  const at = FINISH_LEVELS[level ?? 'standard'].at;
  return at <= 1 ? m.low + (m.mid - m.low) * at : m.mid + (m.high - m.mid) * (at - 1);
}
