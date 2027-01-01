/**
 * How the estimate is made, as the owner chose it (cost directive of 2027-01-01): which method counts a part of the
 * work, at which level of finish, who does it, and what was decided about prices that may have the same work in them.
 * Prices are not here: published averages are in the reports package, the owner's own rates in `allowances`.
 */
import * as z from 'zod/mini';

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
  contracted: { label: 'Everything by contractors', self: [] },
  partial: { label: 'Part of it yourself: painting, flooring, base and casing', self: ['painting', 'flooring', 'trim'] },
  mostly: { label: 'Most of the inside yourself', self: ['framing', 'insulation', 'drywall', 'painting', 'flooring', 'tile', 'trim'] },
  custom: { label: 'Chosen trade by trade', self: [] },
} as const satisfies Record<string, { label: string; self: readonly WorkTrade[] }>;
export type BuildWay = keyof typeof BUILD_WAYS;

export interface Costing {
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
}

const keysOf = <T extends object>(x: T) => z.enum(Object.keys(x) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]]);
const figure = z.number().check(z.minimum(0), z.maximum(100_000_000));
export const SETTLED_KEY = /^[a-z][a-z0-9.-]{1,60}$/;
export const costingSchema = z.object({
  interior: z.optional(keysOf(INTERIOR_METHODS)),
  level: z.optional(keysOf(FINISH_LEVELS)),
  steel: z.optional(keysOf(STEEL_METHODS)),
  shop: z.optional(z.partialRecord(keysOf(SHOP_FIELDS), figure)),
  shopFrom: z.optional(z.string().check(z.minLength(1), z.maxLength(200))),
  way: z.optional(keysOf(BUILD_WAYS)),
  self: z.optional(z.array(keysOf(WORK_TRADES)).check(z.maxLength(20))),
  ownHourCents: z.optional(z.int().check(z.minimum(0), z.maximum(10_000_000))),
  settled: z.optional(z.record(z.string().check(z.regex(SETTLED_KEY)), z.string().check(z.regex(SETTLED_KEY)))),
});

/** the trades the owner does, whatever way was chosen */
export const ownTrades = (c: Costing | undefined): ReadonlySet<WorkTrade> => new Set(c?.way === 'custom' ? (c.self ?? []) : BUILD_WAYS[c?.way ?? 'contracted'].self);
/** a price at the chosen level: from its low end to its typical price to its high end */
export function atLevel(m: { low: number; mid: number; high: number }, level: FinishLevel | undefined): number {
  const at = FINISH_LEVELS[level ?? 'standard'].at;
  return at <= 1 ? m.low + (m.mid - m.low) * at : m.mid + (m.high - m.mid) * (at - 1);
}
